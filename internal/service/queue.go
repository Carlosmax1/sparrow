package service

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"strings"
	"sync"
	"time"

	"sparrow/internal/database"
	"sparrow/internal/paths"
)

type queueSettings struct {
	DownloadDir   string
	Simultaneous  int
	Notifications bool
	AutoOpen      bool
}

type queueJob struct {
	cancel context.CancelFunc
	reason string
	done   chan struct{}
}

type queueManager struct {
	store    *database.Store
	paths    paths.Paths
	notifier *Notifier
	emit     func(database.Download)
	config   func() (queueSettings, error)

	mu           sync.Mutex
	active       map[int64]*queueJob
	shuttingDown bool
}

func newQueueManager(store *database.Store, appPaths paths.Paths, notifier *Notifier, emit func(database.Download), config func() (queueSettings, error)) *queueManager {
	return &queueManager{
		store:    store,
		paths:    appPaths,
		notifier: notifier,
		emit:     emit,
		config:   config,
		active:   make(map[int64]*queueJob),
	}
}

func (m *queueManager) Recover() error {
	if err := m.store.PauseInterrupted(); err != nil {
		return err
	}
	m.Pump()
	return nil
}

func (m *queueManager) Pump() {
	m.mu.Lock()
	if m.shuttingDown {
		m.mu.Unlock()
		return
	}

	config, err := m.config()
	if err != nil {
		m.mu.Unlock()
		log.Printf("não foi possível carregar configurações da fila: %v", err)
		return
	}

	concurrency := config.Simultaneous
	if concurrency < 1 {
		concurrency = 1
	}
	if concurrency > 3 {
		concurrency = 3
	}

	for len(m.active) < concurrency {
		download, err := m.store.NextQueuedDownload()
		if errors.Is(err, sql.ErrNoRows) {
			break
		}
		if err != nil {
			log.Printf("não foi possível buscar a próxima fila: %v", err)
			break
		}
		if _, exists := m.active[download.ID]; exists {
			log.Printf("download %d já está ativo; interrompendo seleção da fila", download.ID)
			break
		}

		ctx, cancel := context.WithCancel(context.Background())
		job := &queueJob{
			cancel: cancel,
			done:   make(chan struct{}),
		}

		if err := m.store.UpdateDownloadProgress(download.ID, "downloading", download.Progress, ""); err != nil {
			cancel()
			close(job.done)
			log.Printf("não foi possível iniciar o download %d: %v", download.ID, err)
			break
		}

		m.active[download.ID] = job
		download.Status = "downloading"
		// Emit the starting state before the worker can emit anything else,
		// otherwise a fast failure could reach the frontend first.
		m.emitDownload(download.ID)
		go m.run(ctx, download, job, config)
	}
	m.mu.Unlock()
}

func (m *queueManager) run(ctx context.Context, download database.Download, job *queueJob, config queueSettings) {
	filePath, runErr := runDownload(ctx, m.paths, download, config.DownloadDir, m.progressReporter(download.ID))

	m.mu.Lock()
	reason := job.reason
	delete(m.active, download.ID)
	m.mu.Unlock()

	defer func() {
		m.mu.Lock()
		close(job.done)
		m.mu.Unlock()
	}()

	completed := runErr == nil
	switch reason {
	case "remove":
		// The row will be deleted by Remove; don't emit stale state.
	case "pause", "shutdown":
		if completed {
			m.markCompleted(download, filePath)
			m.announceSuccess(download, filePath)
		} else {
			m.markPaused(download.ID)
		}
	default:
		if completed {
			m.markCompleted(download, filePath)
			m.announceSuccess(download, filePath)
		} else {
			message := "Falha ao baixar o vídeo."
			if runErr != nil {
				message = runErr.Error()
			}
			m.markFailed(download, message)
			m.announceFailure(download, message)
		}
	}

	m.Pump()
}

func (m *queueManager) progressReporter(id int64) progressReporter {
	var mu sync.Mutex
	var lastWrite time.Time
	processingSent := false

	return func(percent float64, speed string, processing bool) {
		mu.Lock()
		defer mu.Unlock()

		if processing {
			if processingSent {
				return
			}
			processingSent = true
			if err := m.store.UpdateDownloadProgress(id, "processing", 99, ""); err != nil {
				log.Printf("não foi possível atualizar a conversão do download %d: %v", id, err)
				return
			}
			m.emitDownload(id)
			return
		}

		now := time.Now()
		if now.Sub(lastWrite) < 750*time.Millisecond && percent < 99 {
			return
		}
		lastWrite = now

		if percent < 0 {
			percent = 0
		}
		if percent > 99 {
			percent = 99
		}

		if err := m.store.UpdateDownloadProgress(id, "downloading", percent, speed); err != nil {
			log.Printf("não foi possível atualizar o progresso do download %d: %v", id, err)
			return
		}
		m.emitDownload(id)
	}
}

func (m *queueManager) markCompleted(download database.Download, filePath string) {
	if err := m.store.CompleteDownload(download.ID, filePath); err != nil {
		log.Printf("não foi possível concluir o download %d: %v", download.ID, err)
		return
	}
	m.emitDownload(download.ID)
}

func (m *queueManager) markPaused(id int64) {
	if err := m.store.PauseDownload(id); err != nil {
		log.Printf("não foi possível pausar o download %d: %v", id, err)
		return
	}
	m.emitDownload(id)
}

func (m *queueManager) markFailed(download database.Download, message string) {
	if err := m.store.FailDownload(download.ID, message); err != nil {
		log.Printf("não foi possível marcar o download %d como erro: %v", download.ID, err)
		return
	}
	m.emitDownload(download.ID)
}

func (m *queueManager) emitDownload(id int64) {
	if m.emit == nil {
		return
	}
	download, err := m.store.GetDownload(id)
	if err != nil {
		log.Printf("não foi possível recarregar o download %d: %v", id, err)
		return
	}
	m.emit(download)
}

func (m *queueManager) announceSuccess(download database.Download, filePath string) {
	config, err := m.config()
	if err != nil {
		log.Printf("não foi possível carregar preferências para notificação: %v", err)
		return
	}

	if config.Notifications && m.notifier != nil {
		downloadName := download.Title
		if strings.TrimSpace(downloadName) == "" {
			downloadName = download.URL
		}
		go m.notifier.notify(
			fmt.Sprintf("sparrow-download-%d", download.ID),
			"Download concluído",
			fmt.Sprintf("%s\n%s · %s", downloadName, strings.ToUpper(download.Format), qualityLabel(download.Format, download.Quality)),
		)
	}

	if config.AutoOpen {
		go func() {
			if err := openFolder(filePath); err != nil {
				log.Printf("não foi possível abrir a pasta do download: %v", err)
			}
		}()
	}
}

func (m *queueManager) announceFailure(download database.Download, message string) {
	config, err := m.config()
	if err != nil || !config.Notifications || m.notifier == nil {
		return
	}

	downloadName := download.Title
	if strings.TrimSpace(downloadName) == "" {
		downloadName = download.URL
	}

	go m.notifier.notify(
		fmt.Sprintf("sparrow-download-%d", download.ID),
		"Falha no download",
		truncateText(downloadName+"\n"+message, 400),
	)
}

func (m *queueManager) Pause(id int64) error {
	m.mu.Lock()
	if job, ok := m.active[id]; ok {
		job.reason = "pause"
		job.cancel()
		m.mu.Unlock()

		select {
		case <-job.done:
		case <-time.After(10 * time.Second):
			log.Printf("tempo esgotado aguardando a pausa do download %d", id)
		}
		return nil
	}

	download, err := m.store.GetDownload(id)
	if err != nil {
		m.mu.Unlock()
		return err
	}

	switch download.Status {
	case "queued", "downloading", "processing":
		if err := m.store.PauseDownload(id); err != nil {
			m.mu.Unlock()
			return err
		}
		m.mu.Unlock()
		m.emitDownload(id)
		return nil
	case "paused":
		m.mu.Unlock()
		return nil
	default:
		m.mu.Unlock()
		return fmt.Errorf("este download não pode ser pausado")
	}
}

func (m *queueManager) Resume(id int64) error {
	download, err := m.store.GetDownload(id)
	if err != nil {
		return err
	}
	if download.Status != "paused" {
		return fmt.Errorf("este download não está pausado")
	}

	if err := m.store.ResetDownload(id, download.Progress); err != nil {
		return err
	}
	m.emitDownload(id)
	m.Pump()
	return nil
}

func (m *queueManager) Retry(id int64) error {
	download, err := m.store.GetDownload(id)
	if err != nil {
		return err
	}
	if download.Status != "error" {
		return fmt.Errorf("este download não está com erro")
	}

	if err := m.store.ResetDownload(id, 0); err != nil {
		return err
	}
	m.emitDownload(id)
	m.Pump()
	return nil
}

func (m *queueManager) Remove(id int64) error {
	m.mu.Lock()
	job, active := m.active[id]
	if !active {
		err := m.store.DeleteDownload(id)
		m.mu.Unlock()
		return err
	}

	job.reason = "remove"
	job.cancel()
	m.mu.Unlock()

	select {
	case <-job.done:
	case <-time.After(10 * time.Second):
		log.Printf("tempo esgotado aguardando o encerramento do download %d", id)
	}

	return m.store.DeleteDownload(id)
}

func (m *queueManager) Shutdown() {
	m.mu.Lock()
	m.shuttingDown = true
	jobs := make([]*queueJob, 0, len(m.active))
	for _, job := range m.active {
		job.reason = "shutdown"
		job.cancel()
		jobs = append(jobs, job)
	}
	m.mu.Unlock()

	for _, job := range jobs {
		select {
		case <-job.done:
		case <-time.After(5 * time.Second):
		}
	}
}
