package service

import (
	"fmt"
	"strconv"
	"strings"
)

type QualityOption struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

type FormatOption struct {
	ID             string          `json:"id"`
	Label          string          `json:"label"`
	Kind           string          `json:"kind"`
	Extension      string          `json:"extension"`
	Description    string          `json:"description"`
	Common         bool            `json:"common"`
	Lossless       bool            `json:"lossless"`
	DefaultQuality string          `json:"defaultQuality"`
	Qualities      []QualityOption `json:"qualities"`
}

func videoQualities() []QualityOption {
	return []QualityOption{
		{Value: "best", Label: "Melhor disponível"},
		{Value: "2160p", Label: "2160p"},
		{Value: "1440p", Label: "1440p"},
		{Value: "1080p", Label: "1080p"},
		{Value: "720p", Label: "720p"},
		{Value: "480p", Label: "480p"},
		{Value: "360p", Label: "360p"},
	}
}

func bitrateQualities(values ...string) []QualityOption {
	options := make([]QualityOption, 0, len(values))
	for _, value := range values {
		options = append(options, QualityOption{Value: value, Label: value})
	}
	return options
}

func FormatOptions() []FormatOption {
	return []FormatOption{
		{
			ID:             "mp4",
			Label:          "MP4",
			Kind:           "video",
			Extension:      "mp4",
			Description:    "Vídeo + áudio",
			Common:         true,
			DefaultQuality: "1080p",
			Qualities:      videoQualities(),
		},
		{
			ID:             "mp3",
			Label:          "MP3",
			Kind:           "audio",
			Extension:      "mp3",
			Description:    "Áudio universal",
			Common:         true,
			DefaultQuality: "320 kbps",
			Qualities:      bitrateQualities("320 kbps", "256 kbps", "192 kbps", "128 kbps"),
		},
		{
			ID:             "m4a",
			Label:          "M4A",
			Kind:           "audio",
			Extension:      "m4a",
			Description:    "Áudio otimizado",
			Common:         true,
			DefaultQuality: "320 kbps",
			Qualities:      bitrateQualities("320 kbps", "256 kbps", "192 kbps", "128 kbps"),
		},
		{
			ID:             "flac",
			Label:          "FLAC",
			Kind:           "audio",
			Extension:      "flac",
			Description:    "Áudio sem perdas",
			Common:         true,
			Lossless:       true,
			DefaultQuality: "lossless",
		},
		{
			ID:             "mkv",
			Label:          "MKV",
			Kind:           "video",
			Extension:      "mkv",
			Description:    "Vídeo multicodec",
			DefaultQuality: "1080p",
			Qualities:      videoQualities(),
		},
		{
			ID:             "webm",
			Label:          "WEBM",
			Kind:           "video",
			Extension:      "webm",
			Description:    "Vídeo web (VP9/AV1)",
			DefaultQuality: "1080p",
			Qualities:      videoQualities(),
		},
		{
			ID:             "wav",
			Label:          "WAV",
			Kind:           "audio",
			Extension:      "wav",
			Description:    "Áudio PCM sem compressão",
			Lossless:       true,
			DefaultQuality: "lossless",
		},
		{
			ID:             "opus",
			Label:          "OPUS",
			Kind:           "audio",
			Extension:      "opus",
			Description:    "Áudio eficiente",
			DefaultQuality: "192 kbps",
			Qualities:      bitrateQualities("192 kbps", "160 kbps", "128 kbps", "96 kbps"),
		},
		{
			ID:             "ogg",
			Label:          "OGG",
			Kind:           "audio",
			Extension:      "ogg",
			Description:    "Áudio Vorbis",
			DefaultQuality: "6",
			Qualities: []QualityOption{
				{Value: "6", Label: "Alta"},
				{Value: "4", Label: "Média"},
				{Value: "2", Label: "Baixa"},
			},
		},
	}
}

func formatByID(id string) (FormatOption, bool) {
	for _, format := range FormatOptions() {
		if format.ID == id {
			return format, true
		}
	}
	return FormatOption{}, false
}

func normalizeQuality(format FormatOption, quality string) (string, error) {
	if format.Lossless {
		return "lossless", nil
	}

	for _, option := range format.Qualities {
		if option.Value == quality {
			return quality, nil
		}
	}

	if quality == "" {
		return format.DefaultQuality, nil
	}

	return format.DefaultQuality, fmt.Errorf("qualidade %q inválida para o formato %s", quality, format.Label)
}

func buildFormatArgs(format FormatOption, quality string) ([]string, error) {
	normalized, err := normalizeQuality(format, quality)
	if err != nil {
		return nil, err
	}

	if format.Kind == "audio" {
		audioFormat := format.ID
		if format.ID == "ogg" {
			audioFormat = "vorbis"
		}

		args := []string{
			"-f", "bestaudio/best",
			"-x",
			"--audio-format", audioFormat,
		}

		if format.Lossless {
			args = append(args, "--audio-quality", "0")
		} else {
			args = append(args, "--audio-quality", audioQualityValue(normalized))
		}

		return args, nil
	}

	height := qualityHeight(normalized)
	filter := ""
	if height > 0 {
		filter = fmt.Sprintf("[height<=%d]", height)
	}

	var selector string
	switch format.ID {
	case "mp4":
		selector = fmt.Sprintf(
			"bv*[ext=mp4][vcodec^=avc1]%s+ba[ext=m4a]/b[ext=mp4][vcodec^=avc1]%s/bv*[ext=mp4]%s+ba[ext=m4a]/b[ext=mp4]%s/bv*%s+ba/b%s",
			filter, filter, filter, filter, filter, filter,
		)
	case "webm":
		selector = fmt.Sprintf(
			"bv*[ext=webm]%s+ba[ext=webm]/bv*%s+ba/b%s",
			filter, filter, filter,
		)
	default:
		selector = fmt.Sprintf("bv*%s+ba/b%s", filter, filter)
	}

	args := []string{
		"-f", selector,
		"--merge-output-format", format.ID,
	}

	if format.ID == "mkv" {
		args = append(args, "--remux-video", "mkv")
	} else {
		args = append(args, "--recode-video", format.ID)
	}

	return args, nil
}

func qualityLabel(formatID, quality string) string {
	if quality == "lossless" {
		return "sem perdas"
	}
	format, ok := formatByID(formatID)
	if ok {
		for _, option := range format.Qualities {
			if option.Value == quality {
				return option.Label
			}
		}
	}
	return quality
}

func qualityHeight(quality string) int {
	if quality == "best" {
		return 0
	}

	trimmed := strings.TrimSuffix(quality, "p")
	height, err := strconv.Atoi(trimmed)
	if err != nil || height <= 0 {
		return 0
	}
	return height
}

func audioQualityValue(quality string) string {
	if strings.HasSuffix(quality, " kbps") {
		return strings.TrimSuffix(quality, " kbps") + "K"
	}
	return quality
}
