package service

import (
	"context"
	"fmt"
	"os"
	"strconv"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"

	"sparrow/internal/database"
	"sparrow/internal/paths"
)

type AppService struct {
	store    *database.Store
	paths    paths.Paths
	notifier *Notifier
	queue    *queueManager
}

type Settings struct {
	DownloadDir   string `json:"downloadDir"`
	Simultaneous  int    `json:"simultaneous"`
	Notifications bool   `json:"notifications"`
	AutoOpen      bool   `json:"autoOpen"`
}

type Paths struct {
	DataDir     string `json:"dataDir"`
	DBPath      string `json:"dbPath"`
	DownloadDir string `json:"downloadDir"`
	BinDir      string `json:"binDir"`
	YtDlpPath   string `json:"ytDlpPath"`
	FfmpegPath  string `json:"ffmpegPath"`
	FfprobePath string `json:"ffprobePath"`
}

type DownloadRequest struct {
	URL             string `json:"url"`
	Title           string `json:"title"`
	Channel         string `json:"channel"`
	Thumbnail       string `json:"thumbnail"`
	DurationSeconds int64  `json:"durationSeconds"`
	Format          string `json:"format"`
	Quality         string `json:"quality"`
}

func New(store *database.Store, appPaths paths.Paths, notifier *Notifier) (*AppService, error) {
	service := &AppService{
		store:    store,
		paths:    appPaths,
		notifier: notifier,
	}

	if err := service.ensureDefaults(); err != nil {
		return nil, err
	}

	service.queue = newQueueManager(store, appPaths, notifier, service.emit, service.queueConfig)
	return service, nil
}

func (s *AppService) ServiceStartup(ctx context.Context, options application.ServiceOptions) error {
	return s.queue.Recover()
}

func (s *AppService) ServiceShutdown() error {
	s.queue.Shutdown()
	return nil
}

func (s *AppService) GetSettings() (Settings, error) {
	values, err := s.store.GetSettings()
	if err != nil {
		return Settings{}, err
	}

	simultaneous, err := strconv.Atoi(values["simultaneous"])
	if err != nil || simultaneous < 1 || simultaneous > 3 {
		simultaneous = 2
	}

	downloadDir := values["download_dir"]
	if downloadDir == "" {
		downloadDir = s.paths.DownloadDir
	}

	return Settings{
		DownloadDir:   downloadDir,
		Simultaneous:  simultaneous,
		Notifications: database.ParseBool(values["notifications"]),
		AutoOpen:      database.ParseBool(values["auto_open"]),
	}, nil
}

func (s *AppService) SaveSettings(settings Settings) error {
	if settings.DownloadDir == "" {
		settings.DownloadDir = s.paths.DownloadDir
	}
	if settings.Simultaneous < 1 || settings.Simultaneous > 3 {
		settings.Simultaneous = 2
	}

	if err := os.MkdirAll(settings.DownloadDir, 0o755); err != nil {
		return fmt.Errorf("não foi possível criar a pasta de destino: %w", err)
	}

	if err := s.store.SaveSettings(map[string]string{
		"download_dir":  settings.DownloadDir,
		"simultaneous":  strconv.Itoa(settings.Simultaneous),
		"notifications": database.FormatBool(settings.Notifications),
		"auto_open":     database.FormatBool(settings.AutoOpen),
	}); err != nil {
		return err
	}

	s.queue.Pump()
	return nil
}

func (s *AppService) ListDownloads() ([]database.Download, error) {
	return s.store.ListDownloads()
}

func (s *AppService) AnalyzeURL(rawURL string) (MediaInfo, error) {
	return analyzeURL(s.paths, rawURL)
}

func (s *AppService) AnalyzePlaylist(rawURL string) (PlaylistInfo, error) {
	return analyzePlaylist(s.paths, rawURL)
}

func (s *AppService) GetFormats() []FormatOption {
	return FormatOptions()
}

func (s *AppService) QueueDownload(input DownloadRequest) (database.Download, error) {
	rawURL := strings.TrimSpace(input.URL)
	if err := validateURL(rawURL); err != nil {
		return database.Download{}, err
	}

	format, ok := formatByID(strings.TrimSpace(input.Format))
	if !ok {
		return database.Download{}, fmt.Errorf("formato %q não suportado", input.Format)
	}

	quality, err := normalizeQuality(format, strings.TrimSpace(input.Quality))
	if err != nil {
		return database.Download{}, err
	}

	if err := validateDownloadTools(s.paths); err != nil {
		return database.Download{}, err
	}

	settings, err := s.GetSettings()
	if err != nil {
		return database.Download{}, err
	}
	if err := os.MkdirAll(settings.DownloadDir, 0o755); err != nil {
		return database.Download{}, fmt.Errorf("não foi possível criar a pasta de destino: %w", err)
	}

	title := strings.TrimSpace(input.Title)
	if title == "" {
		title = rawURL
	}

	download, err := s.store.CreateDownload(database.CreateDownloadInput{
		URL:             rawURL,
		Title:           title,
		Channel:         strings.TrimSpace(input.Channel),
		Thumbnail:       strings.TrimSpace(input.Thumbnail),
		DurationSeconds: input.DurationSeconds,
		Format:          format.ID,
		Quality:         quality,
		Status:          "queued",
	})
	if err != nil {
		return database.Download{}, err
	}

	s.queue.Pump()
	return download, nil
}

func (s *AppService) PauseDownload(id int64) error {
	return s.queue.Pause(id)
}

func (s *AppService) ResumeDownload(id int64) error {
	return s.queue.Resume(id)
}

func (s *AppService) RetryDownload(id int64) error {
	return s.queue.Retry(id)
}

func (s *AppService) DeleteDownload(id int64) error {
	return s.queue.Remove(id)
}

func (s *AppService) ClearCompletedDownloads() error {
	return s.store.ClearCompletedDownloads()
}

func (s *AppService) OpenDownloadFolder(id int64) error {
	download, err := s.store.GetDownload(id)
	if err != nil {
		return err
	}

	target := strings.TrimSpace(download.FilePath)
	if target != "" {
		return openFolder(target)
	}

	settings, err := s.GetSettings()
	if err != nil {
		return err
	}
	return openFolder(settings.DownloadDir)
}

func (s *AppService) SelectDownloadFolder() (string, error) {
	settings, err := s.GetSettings()
	if err != nil {
		return "", err
	}

	return application.Get().Dialog.OpenFile().
		SetTitle("Escolha a pasta de destino").
		SetMessage("Os vídeos baixados serão salvos nesta pasta.").
		SetButtonText("Selecionar pasta").
		SetDirectory(settings.DownloadDir).
		CanChooseFiles(false).
		CanChooseDirectories(true).
		CanCreateDirectories(true).
		PromptForSingleSelection()
}

func (s *AppService) GetPaths() Paths {
	return Paths{
		DataDir:     s.paths.DataDir,
		DBPath:      s.paths.DBPath,
		DownloadDir: s.paths.DownloadDir,
		BinDir:      s.paths.BinDir,
		YtDlpPath:   s.paths.YtDlpPath,
		FfmpegPath:  s.paths.FfmpegPath,
		FfprobePath: s.paths.FfprobePath,
	}
}

func (s *AppService) queueConfig() (queueSettings, error) {
	settings, err := s.GetSettings()
	if err != nil {
		return queueSettings{}, err
	}
	return queueSettings{
		DownloadDir:   settings.DownloadDir,
		Simultaneous:  settings.Simultaneous,
		Notifications: settings.Notifications,
		AutoOpen:      settings.AutoOpen,
	}, nil
}

func (s *AppService) emit(download database.Download) {
	if app := application.Get(); app != nil {
		app.Event.Emit("download:updated", download)
	}
}

func (s *AppService) ensureDefaults() error {
	values, err := s.store.GetSettings()
	if err != nil {
		return err
	}

	defaults := map[string]string{
		"download_dir":  s.paths.DownloadDir,
		"simultaneous":  "2",
		"notifications": "1",
		"auto_open":     "0",
	}

	pending := make(map[string]string)
	for key, value := range defaults {
		if _, exists := values[key]; !exists || values[key] == "" {
			pending[key] = value
		}
	}

	if len(pending) == 0 {
		return nil
	}

	return s.store.SaveSettings(pending)
}
