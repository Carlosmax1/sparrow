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

type PlaylistEntry struct {
	ID              string `json:"id"`
	URL             string `json:"url"`
	Title           string `json:"title"`
	Channel         string `json:"channel"`
	Thumbnail       string `json:"thumbnail"`
	DurationSeconds int64  `json:"durationSeconds"`
}

type PlaylistInfo struct {
	URL       string          `json:"url"`
	Title     string          `json:"title"`
	Channel   string          `json:"channel"`
	Thumbnail string          `json:"thumbnail"`
	Entries   []PlaylistEntry `json:"entries"`
}

type thumbnailInfo struct {
	URL   string `json:"url"`
	Width int    `json:"width"`
}

type ytDlpInfo struct {
	Type       string          `json:"_type"`
	ID         string          `json:"id"`
	Title      string          `json:"title"`
	Uploader   string          `json:"uploader"`
	Channel    string          `json:"channel"`
	Duration   float64         `json:"duration"`
	Thumbnail  string          `json:"thumbnail"`
	ViewCount  int64           `json:"view_count"`
	Webpage    string          `json:"webpage_url"`
	Thumbnails []thumbnailInfo `json:"thumbnails"`
	Entries    []ytDlpEntry    `json:"entries"`
}

type ytDlpEntry struct {
	Type       string          `json:"_type"`
	ID         string          `json:"id"`
	URL        string          `json:"url"`
	Webpage    string          `json:"webpage_url"`
	Title      string          `json:"title"`
	Uploader   string          `json:"uploader"`
	Channel    string          `json:"channel"`
	Duration   float64         `json:"duration"`
	Thumbnail  string          `json:"thumbnail"`
	Thumbnails []thumbnailInfo `json:"thumbnails"`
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

	channel := firstNonEmpty(info.Channel, info.Uploader)
	thumbnail := bestThumbnail(info.Thumbnail, info.Thumbnails)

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

func analyzePlaylist(appPaths paths.Paths, rawURL string) (PlaylistInfo, error) {
	rawURL = strings.TrimSpace(rawURL)
	if err := validateURL(rawURL); err != nil {
		return PlaylistInfo{}, err
	}
	if err := validateExecutable(appPaths.YtDlpPath); err != nil {
		return PlaylistInfo{}, fmt.Errorf("yt-dlp: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 120*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, appPaths.YtDlpPath,
		"--ignore-config",
		"--yes-playlist",
		"--flat-playlist",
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
		return PlaylistInfo{}, fmt.Errorf("tempo esgotado ao analisar a playlist")
	}
	if err != nil {
		return PlaylistInfo{}, fmt.Errorf("%s", friendlyPlaylistError(stderr.String(), err))
	}

	var info ytDlpInfo
	if err := json.Unmarshal(stdout.Bytes(), &info); err != nil {
		return PlaylistInfo{}, fmt.Errorf("resposta inválida do yt-dlp: %w", err)
	}

	return buildPlaylistInfo(info, rawURL)
}

func buildPlaylistInfo(info ytDlpInfo, rawURL string) (PlaylistInfo, error) {
	playlist := PlaylistInfo{
		URL:       firstNonEmpty(info.Webpage, rawURL),
		Title:     strings.TrimSpace(info.Title),
		Channel:   firstNonEmpty(info.Channel, info.Uploader),
		Thumbnail: bestThumbnail(info.Thumbnail, info.Thumbnails),
		Entries:   make([]PlaylistEntry, 0, len(info.Entries)),
	}
	if playlist.Title == "" {
		playlist.Title = "Playlist"
	}

	// Se a URL parecia playlist, mas o yt-dlp resolveu como vídeo único,
	// tratamos o resultado como uma playlist de um item.
	if info.Type != "playlist" && len(info.Entries) == 0 {
		entryURL := firstNonEmpty(info.Webpage, rawURL)
		if entryURL == "" || strings.TrimSpace(info.Title) == "" {
			return PlaylistInfo{}, fmt.Errorf("nenhum vídeo encontrado na playlist")
		}
		playlist.Entries = append(playlist.Entries, PlaylistEntry{
			ID:              strings.TrimSpace(info.ID),
			URL:             entryURL,
			Title:           strings.TrimSpace(info.Title),
			Channel:         firstNonEmpty(info.Channel, info.Uploader),
			Thumbnail:       bestThumbnail(info.Thumbnail, info.Thumbnails),
			DurationSeconds: durationSeconds(info.Duration),
		})
		return playlist, nil
	}

	sourceIsYouTube := isYouTubeURL(rawURL)
	for _, item := range info.Entries {
		entryURL := firstNonEmpty(item.Webpage, item.URL)
		if entryURL == "" && sourceIsYouTube && strings.TrimSpace(item.ID) != "" {
			entryURL = "https://www.youtube.com/watch?v=" + strings.TrimSpace(item.ID)
		}
		if entryURL == "" {
			continue
		}

		title := strings.TrimSpace(item.Title)
		if title == "" || isUnavailablePlaylistTitle(title) {
			continue
		}

		playlist.Entries = append(playlist.Entries, PlaylistEntry{
			ID:              strings.TrimSpace(item.ID),
			URL:             entryURL,
			Title:           title,
			Channel:         firstNonEmpty(item.Channel, item.Uploader, playlist.Channel),
			Thumbnail:       bestThumbnail(item.Thumbnail, item.Thumbnails),
			DurationSeconds: durationSeconds(item.Duration),
		})
	}

	if len(playlist.Entries) == 0 {
		return PlaylistInfo{}, fmt.Errorf("nenhum vídeo disponível encontrado na playlist")
	}

	return playlist, nil
}

func durationSeconds(value float64) int64 {
	if value <= 0 {
		return 0
	}
	return int64(value)
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if trimmed := strings.TrimSpace(value); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

func bestThumbnail(thumbnail string, thumbnails []thumbnailInfo) string {
	if trimmed := strings.TrimSpace(thumbnail); trimmed != "" {
		return trimmed
	}

	bestWidth := -1
	bestURL := ""
	for _, candidate := range thumbnails {
		if candidate.URL == "" {
			continue
		}
		if candidate.Width >= bestWidth {
			bestWidth = candidate.Width
			bestURL = candidate.URL
		}
	}
	return bestURL
}

func isUnavailablePlaylistTitle(title string) bool {
	switch strings.ToLower(strings.TrimSpace(title)) {
	case "[private video]", "[deleted video]", "[unavailable video]", "[members-only video]":
		return true
	default:
		return false
	}
}

func isYouTubeURL(rawURL string) bool {
	parsed, err := url.Parse(rawURL)
	if err != nil {
		return false
	}
	host := strings.ToLower(strings.TrimPrefix(parsed.Hostname(), "www."))
	return host == "youtube.com" || host == "m.youtube.com" || host == "music.youtube.com" || host == "youtu.be"
}
