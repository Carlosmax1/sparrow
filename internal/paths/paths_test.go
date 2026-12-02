package paths

import (
	"os"
	"path/filepath"
	"testing"
)

func TestResolveToolPath(t *testing.T) {
	root := t.TempDir()

	writeTool := func(parts ...string) string {
		t.Helper()
		path := filepath.Join(append([]string{root}, parts...)...)
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, []byte("test"), 0o755); err != nil {
			t.Fatal(err)
		}
		return path
	}

	t.Run("windows yt-dlp", func(t *testing.T) {
		want := writeTool("yt-dlp", "windows", "yt-dlp.exe")
		if got := resolveToolPath(root, "windows", "yt-dlp", "yt-dlp", false); got != want {
			t.Fatalf("got %q, want %q", got, want)
		}
	})

	t.Run("linux ffmpeg", func(t *testing.T) {
		want := writeTool("ffmpeg", "linux", "bin", "ffmpeg")
		if got := resolveToolPath(root, "linux", "ffmpeg", "ffmpeg", true); got != want {
			t.Fatalf("got %q, want %q", got, want)
		}
	})

	t.Run("preferred path when missing", func(t *testing.T) {
		want := filepath.Join(root, "ffmpeg", "darwin", "bin", "ffprobe")
		if got := resolveToolPath(root, "darwin", "ffmpeg", "ffprobe", true); got != want {
			t.Fatalf("got %q, want %q", got, want)
		}
	})

	t.Run("legacy flat layout", func(t *testing.T) {
		want := writeTool("yt-dlp", "yt-dlp")
		if got := resolveToolPath(root, "linux", "yt-dlp", "yt-dlp", false); got != want {
			t.Fatalf("got %q, want %q", got, want)
		}
	})
}
