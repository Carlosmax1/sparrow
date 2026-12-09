package service

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"runtime"
	"strings"

	"sparrow/internal/paths"
)

func validateURL(raw string) error {
	parsed, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || parsed.Host == "" {
		return errors.New("informe uma URL válida")
	}
	if parsed.Scheme != "http" && parsed.Scheme != "https" {
		return errors.New("a URL deve começar com http:// ou https://")
	}
	return nil
}

func validateExecutable(path string) error {
	info, err := os.Stat(path)
	if err != nil {
		if os.IsNotExist(err) {
			return fmt.Errorf("executável não encontrado em %s", path)
		}
		return fmt.Errorf("não foi possível verificar %s: %w", path, err)
	}
	if info.IsDir() {
		return fmt.Errorf("o caminho %s é uma pasta, não um executável", path)
	}
	if runtime.GOOS != "windows" && info.Mode()&0o111 == 0 {
		return fmt.Errorf("o executável %s não tem permissão de execução (use chmod +x)", path)
	}
	return nil
}

func validateDownloadTools(appPaths paths.Paths) error {
	for _, tool := range []struct {
		name string
		path string
	}{
		{name: "yt-dlp", path: appPaths.YtDlpPath},
		{name: "ffmpeg", path: appPaths.FfmpegPath},
		{name: "ffprobe", path: appPaths.FfprobePath},
	} {
		if err := validateExecutable(tool.path); err != nil {
			return fmt.Errorf("%s: %w", tool.name, err)
		}
	}
	return nil
}

func friendlyDownloadError(stderr string, err error) string {
	detail := summarizeError(stderr, err)
	lower := strings.ToLower(detail)

	switch {
	case strings.Contains(lower, "private video"):
		return "Este vídeo é privado e não pode ser baixado."
	case strings.Contains(lower, "members-only") || strings.Contains(lower, "join this channel"):
		return "Este conteúdo é exclusivo para membros do canal."
	case strings.Contains(lower, "sign in to confirm") || strings.Contains(lower, "not a bot") || strings.Contains(lower, "confirm you're not a bot"):
		return "O YouTube pediu verificação de acesso. Tente novamente mais tarde."
	case strings.Contains(lower, "video unavailable"):
		return "Vídeo indisponível."
	case strings.Contains(lower, "requested format is not available"):
		return "O formato ou a qualidade escolhida não está disponível para este vídeo."
	case strings.Contains(lower, "ffmpeg not found") || strings.Contains(lower, "ffprobe not found"):
		return "FFmpeg/ffprobe não encontrado. Verifique a pasta bin/ffmpeg."
	case strings.Contains(lower, "permission denied"):
		return "Sem permissão para gravar na pasta de destino."
	case strings.Contains(lower, "no space left"):
		return "Espaço insuficiente em disco para concluir o download."
	case strings.Contains(lower, "timed out") || strings.Contains(lower, "timeout"):
		return "O tempo limite foi excedido durante o download."
	case strings.Contains(lower, "unsupported url"):
		return "URL não suportada pelo yt-dlp."
	case strings.Contains(lower, "http error 403"):
		return "O servidor recusou o download (HTTP 403)."
	case strings.Contains(lower, "http error 404"):
		return "Vídeo não encontrado (HTTP 404)."
	}

	if detail == "" {
		return "Falha ao baixar o vídeo."
	}
	return truncateText("Falha no download: "+detail, 420)
}

func friendlyAnalyzeError(stderr string, err error) string {
	detail := summarizeError(stderr, err)
	lower := strings.ToLower(detail)

	switch {
	case strings.Contains(lower, "sign in to confirm") || strings.Contains(lower, "not a bot"):
		return "O YouTube pediu verificação de acesso. Tente novamente mais tarde."
	case strings.Contains(lower, "private video"):
		return "Este vídeo é privado."
	case strings.Contains(lower, "video unavailable"):
		return "Vídeo indisponível."
	case strings.Contains(lower, "unsupported url"):
		return "URL não suportada pelo yt-dlp."
	case strings.Contains(lower, "playlist"):
		return "Envie a URL de um vídeo único; playlists não são suportadas."
	case strings.Contains(lower, "timed out") || strings.Contains(lower, "timeout"):
		return "Tempo esgotado ao analisar o vídeo."
	}

	if detail == "" {
		return "Não foi possível analisar o vídeo."
	}
	return truncateText("Não foi possível analisar o vídeo: "+detail, 420)
}

func friendlyPlaylistError(stderr string, err error) string {
	detail := summarizeError(stderr, err)
	lower := strings.ToLower(detail)

	switch {
	case strings.Contains(lower, "private") || strings.Contains(lower, "members-only"):
		return "Esta playlist é privada ou não está disponível."
	case strings.Contains(lower, "does not exist") || strings.Contains(lower, "not found"):
		return "Playlist não encontrada."
	case strings.Contains(lower, "sign in to confirm") || strings.Contains(lower, "not a bot"):
		return "O YouTube pediu verificação de acesso. Tente novamente mais tarde."
	case strings.Contains(lower, "unsupported url"):
		return "URL de playlist não suportada pelo yt-dlp."
	case strings.Contains(lower, "timed out") || strings.Contains(lower, "timeout"):
		return "Tempo esgotado ao analisar a playlist."
	}

	if detail == "" {
		return "Não foi possível analisar a playlist."
	}
	return truncateText("Não foi possível analisar a playlist: "+detail, 420)
}

func summarizeError(stderr string, err error) string {
	lines := make([]string, 0, 8)
	for _, line := range strings.Split(stderr, "\n") {
		line = strings.TrimSpace(strings.TrimRight(line, "\r"))
		if line == "" {
			continue
		}
		lines = append(lines, line)
	}

	if len(lines) > 0 {
		start := 0
		if len(lines) > 5 {
			start = len(lines) - 5
		}
		return strings.Join(lines[start:], " ")
	}

	if err != nil {
		return err.Error()
	}
	return ""
}

func truncateText(value string, max int) string {
	runes := []rune(value)
	if len(runes) <= max {
		return value
	}
	return string(runes[:max]) + "..."
}
