package service

import (
	"bufio"
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"sparrow/internal/database"
	"sparrow/internal/paths"
)

const (
	progressPrefix    = "SPARROW_DL|"
	postProcessPrefix = "SPARROW_PP|"
)

type progressReporter func(percent float64, speed string, processing bool)

type tailLines struct {
	lines []string
	max   int
}

func (t *tailLines) add(line string) {
	line = strings.TrimSpace(strings.TrimRight(line, "\r"))
	if line == "" {
		return
	}
	if t.max <= 0 {
		t.max = 60
	}
	t.lines = append(t.lines, line)
	if len(t.lines) > t.max {
		t.lines = t.lines[len(t.lines)-t.max:]
	}
}

func (t *tailLines) String() string {
	return strings.Join(t.lines, "\n")
}

func runDownload(ctx context.Context, appPaths paths.Paths, download database.Download, downloadDir string, onUpdate progressReporter) (string, error) {
	if err := validateDownloadTools(appPaths); err != nil {
		return "", err
	}

	downloadDir = strings.TrimSpace(downloadDir)
	if downloadDir == "" {
		return "", fmt.Errorf("pasta de destino não configurada")
	}
	if err := os.MkdirAll(downloadDir, 0o755); err != nil {
		return "", fmt.Errorf("não foi possível criar a pasta de destino: %w", err)
	}

	finalPathFile, err := os.CreateTemp("", "sparrow-final-path-*")
	if err != nil {
		return "", fmt.Errorf("não foi possível preparar o arquivo temporário: %w", err)
	}
	finalPathFileName := finalPathFile.Name()
	_ = finalPathFile.Close()
	defer os.Remove(finalPathFileName)

	args, err := buildDownloadArgs(appPaths, download, downloadDir, finalPathFileName)
	if err != nil {
		return "", err
	}

	cmd := exec.CommandContext(ctx, appPaths.YtDlpPath, args...)
	configureProcess(cmd)
	cmd.WaitDelay = 5 * time.Second

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return "", fmt.Errorf("não foi possível capturar a saída do yt-dlp: %w", err)
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		return "", fmt.Errorf("não foi possível capturar os erros do yt-dlp: %w", err)
	}

	if err := cmd.Start(); err != nil {
		return "", fmt.Errorf("não foi possível iniciar o yt-dlp: %w", err)
	}

	var updateMu sync.Mutex
	report := func(percent float64, speed string, processing bool) {
		updateMu.Lock()
		defer updateMu.Unlock()
		onUpdate(percent, speed, processing)
	}

	var stderrTail tailLines
	var wg sync.WaitGroup
	wg.Add(2)

	go func() {
		defer wg.Done()
		scanner := newLineScanner(stdout)
		for scanner.Scan() {
			line := scanner.Text()
			if percent, speed, ok := parseProgressLine(line); ok {
				report(percent, speed, false)
				continue
			}
			if strings.HasPrefix(line, postProcessPrefix) || isPostProcessLine(line) {
				report(99, "", true)
			}
		}
	}()

	go func() {
		defer wg.Done()
		scanner := newLineScanner(stderr)
		for scanner.Scan() {
			line := scanner.Text()
			stderrTail.add(line)
			if isPostProcessLine(line) {
				report(99, "", true)
			}
		}
	}()

	waitErr := cmd.Wait()
	wg.Wait()

	if waitErr != nil {
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		return "", fmt.Errorf("%s", friendlyDownloadError(stderrTail.String(), waitErr))
	}

	finalPath := readFinalPath(finalPathFileName)
	if finalPath == "" {
		return "", fmt.Errorf("o download terminou, mas não foi possível identificar o arquivo final")
	}

	if !filepath.IsAbs(finalPath) {
		if absolute, err := filepath.Abs(finalPath); err == nil {
			finalPath = absolute
		}
	}

	if _, err := os.Stat(finalPath); err != nil {
		return "", fmt.Errorf("o arquivo final não foi encontrado em %s", finalPath)
	}

	return finalPath, nil
}

func buildDownloadArgs(appPaths paths.Paths, download database.Download, downloadDir, finalPathFile string) ([]string, error) {
	format, ok := formatByID(download.Format)
	if !ok {
		return nil, fmt.Errorf("formato %q não suportado", download.Format)
	}
	quality, err := normalizeQuality(format, download.Quality)
	if err != nil {
		return nil, err
	}

	formatArgs, err := buildFormatArgs(format, quality)
	if err != nil {
		return nil, err
	}

	args := []string{
		"--ignore-config",
		"--no-playlist",
		"--newline",
		"--color", "never",
		"--ffmpeg-location", filepath.Dir(appPaths.FfmpegPath),
		"--retries", "5",
		"--fragment-retries", "5",
		"--socket-timeout", "30",
		"--concurrent-fragments", "4",
		"--trim-filenames", "180",
		"--embed-metadata",
		"--progress-delta", "0.5",
		"--progress-template", "download:" + progressPrefix + "%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
		"--progress-template", "postprocess:" + postProcessPrefix + "%(progress.status)s|%(progress.postprocessor)s",
		"--print-to-file", "after_move:%(filepath)s", finalPathFile,
		"--paths", downloadDir,
		"--output", "%(title)s [%(id)s].%(ext)s",
	}

	args = append(args, formatArgs...)
	args = append(args, download.URL)
	return args, nil
}

func newLineScanner(reader interface{ Read([]byte) (int, error) }) *bufio.Scanner {
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 64*1024), 2*1024*1024)
	return scanner
}

func parseProgressLine(line string) (float64, string, bool) {
	if !strings.HasPrefix(line, progressPrefix) {
		return 0, "", false
	}

	parts := strings.Split(strings.TrimPrefix(line, progressPrefix), "|")
	if len(parts) == 0 {
		return 0, "", false
	}

	percentText := strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(parts[0]), "%"))
	percent, err := strconv.ParseFloat(percentText, 64)
	if err != nil {
		return 0, "", false
	}

	speed := ""
	if len(parts) > 1 {
		speed = strings.TrimSpace(parts[1])
		if speed == "NA" || speed == "N/A" {
			speed = ""
		}
	}

	return percent, speed, true
}

func isPostProcessLine(line string) bool {
	for _, marker := range []string{
		"[ExtractAudio]",
		"[Merger]",
		"[VideoConvertor]",
		"[VideoRemuxer]",
		"[FixupM4a]",
		"[FixupM3u8]",
		"[EmbedMetadata]",
		"[Metadata]",
	} {
		if strings.Contains(line, marker) {
			return true
		}
	}
	return false
}

func readFinalPath(path string) string {
	content, err := os.ReadFile(path)
	if err != nil {
		return ""
	}

	lines := strings.Split(string(content), "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(strings.TrimRight(lines[i], "\r"))
		if line == "" || line == "NA" || line == "N/A" {
			continue
		}
		return line
	}
	return ""
}
