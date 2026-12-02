package service

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"os/exec"
	"strings"
	"time"

	"sparrow/internal/paths"
)

type MediaInfo struct {
	URL             string `json:"url"`
	Title           string `json:"title"`
	Channel         string `json:"channel"`
	Thumbnail       string `json:"thumbnail"`
	DurationSeconds int64  `json:"durationSeconds"`
	ViewCount       int64  `json:"viewCount"`
}

type ytDlpInfo struct {
	Type       string  `json:"_type"`
	Title      string  `json:"title"`
	Uploader   string  `json:"uploader"`
	Channel    string  `json:"channel"`
	Duration   float64 `json:"duration"`
	Thumbnail  string  `json:"thumbnail"`
	ViewCount  int64   `json:"view_count"`
	Webpage    string  `json:"webpage_url"`
	Thumbnails []struct {
		URL   string `json:"url"`
		Width int    `json:"width"`
	} `json:"thumbnails"`
}

func analyzeURL(appPaths paths.Paths, rawURL string) (MediaInfo, error) {
	rawURL = strings.TrimSpace(rawURL)
	if err := validateURL(rawURL); err != nil {
		return MediaInfo{}, err
	}
	if err := validateExecutable(appPaths.YtDlpPath); err != nil {
		return MediaInfo{}, fmt.Errorf("yt-dlp: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, appPaths.YtDlpPath,
		"--ignore-config",
		"--no-playlist",
		"--no-color",
		"--no-warnings",
		"--socket-timeout", "30",
		"-J",
		rawURL,
	)

	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	err := cmd.Run()
	if ctx.Err() == context.DeadlineExceeded {
		return MediaInfo{}, fmt.Errorf("tempo esgotado ao analisar o vídeo")
	}
	if err != nil {
		return MediaInfo{}, fmt.Errorf("%s", friendlyAnalyzeError(stderr.String(), err))
	}

	var info ytDlpInfo
	if err := json.Unmarshal(stdout.Bytes(), &info); err != nil {
		return MediaInfo{}, fmt.Errorf("resposta inválida do yt-dlp: %w", err)
	}

	if info.Type == "playlist" {
		return MediaInfo{}, fmt.Errorf("envie a URL de um vídeo único; playlists não são suportadas")
	}
	if strings.TrimSpace(info.Title) == "" {
		return MediaInfo{}, fmt.Errorf("não foi possível obter o título do vídeo")
	}

	thumbnail := strings.TrimSpace(info.Thumbnail)
	if thumbnail == "" {
		bestWidth := -1
		for _, candidate := range info.Thumbnails {
			if candidate.URL == "" {
				continue
			}
			if candidate.Width >= bestWidth {
				bestWidth = candidate.Width
				thumbnail = candidate.URL
			}
		}
	}

	channel := strings.TrimSpace(info.Channel)
	if channel == "" {
		channel = strings.TrimSpace(info.Uploader)
	}

	webpage := strings.TrimSpace(info.Webpage)
	if webpage == "" {
		webpage = rawURL
	}
	if parsed, err := url.Parse(webpage); err != nil || parsed.Host == "" {
		webpage = rawURL
	}

	duration := int64(info.Duration)
	if duration < 0 {
		duration = 0
	}

	return MediaInfo{
		URL:             webpage,
		Title:           strings.TrimSpace(info.Title),
		Channel:         channel,
		Thumbnail:       thumbnail,
		DurationSeconds: duration,
		ViewCount:       info.ViewCount,
	}, nil
}
