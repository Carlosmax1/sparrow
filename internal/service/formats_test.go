package service

import (
	"strings"
	"testing"
)

func TestBuildFormatArgsAudio(t *testing.T) {
	flac, ok := formatByID("flac")
	if !ok {
		t.Fatal("flac format not found")
	}

	args, err := buildFormatArgs(flac, "lossless")
	if err != nil {
		t.Fatal(err)
	}
	if !contains(args, "-x") || !containsPair(args, "--audio-format", "flac") || !containsPair(args, "--audio-quality", "0") {
		t.Fatalf("unexpected flac args: %#v", args)
	}

	mp3, _ := formatByID("mp3")
	args, err = buildFormatArgs(mp3, "320 kbps")
	if err != nil {
		t.Fatal(err)
	}
	if !containsPair(args, "--audio-quality", "320K") {
		t.Fatalf("unexpected mp3 args: %#v", args)
	}

	ogg, _ := formatByID("ogg")
	args, err = buildFormatArgs(ogg, "6")
	if err != nil {
		t.Fatal(err)
	}
	if !containsPair(args, "--audio-format", "vorbis") || !containsPair(args, "--audio-quality", "6") {
		t.Fatalf("unexpected ogg args: %#v", args)
	}
}

func TestBuildFormatArgsVideo(t *testing.T) {
	mp4, ok := formatByID("mp4")
	if !ok {
		t.Fatal("mp4 format not found")
	}

	args, err := buildFormatArgs(mp4, "1080p")
	if err != nil {
		t.Fatal(err)
	}
	if !containsPair(args, "--merge-output-format", "mp4") || !containsPair(args, "--recode-video", "mp4") {
		t.Fatalf("unexpected mp4 args: %#v", args)
	}
	foundHeight := false
	for _, arg := range args {
		if strings.Contains(arg, "[height<=1080]") {
			foundHeight = true
		}
	}
	if !foundHeight {
		t.Fatalf("height filter missing in %#v", args)
	}

	mkv, _ := formatByID("mkv")
	args, err = buildFormatArgs(mkv, "best")
	if err != nil {
		t.Fatal(err)
	}
	if !containsPair(args, "--merge-output-format", "mkv") || !containsPair(args, "--remux-video", "mkv") {
		t.Fatalf("unexpected mkv args: %#v", args)
	}
	if contains(args, "--recode-video") {
		t.Fatalf("mkv should not recode: %#v", args)
	}
}

func TestNormalizeQuality(t *testing.T) {
	mp4, _ := formatByID("mp4")
	if quality, err := normalizeQuality(mp4, ""); err != nil || quality != "1080p" {
		t.Fatalf("unexpected default quality: %q %v", quality, err)
	}
	if _, err := normalizeQuality(mp4, "9999p"); err == nil {
		t.Fatal("expected invalid quality error")
	}

	flac, _ := formatByID("flac")
	if quality, err := normalizeQuality(flac, "whatever"); err != nil || quality != "lossless" {
		t.Fatalf("unexpected lossless quality: %q %v", quality, err)
	}
}

func TestParseProgressLine(t *testing.T) {
	percent, speed, ok := parseProgressLine("SPARROW_DL| 42.5%| 1.20MiB/s| 00:12")
	if !ok || percent != 42.5 || speed != "1.20MiB/s" {
		t.Fatalf("unexpected progress: %v %q %v", percent, speed, ok)
	}

	if _, _, ok := parseProgressLine("SPARROW_DL|N/A|N/A|N/A"); ok {
		t.Fatal("expected N/A progress to be ignored")
	}

	if _, _, ok := parseProgressLine("not a progress line"); ok {
		t.Fatal("expected unrelated line to be ignored")
	}
}

func TestQualityHeight(t *testing.T) {
	cases := map[string]int{
		"best":  0,
		"1080p": 1080,
		"720p":  720,
		"bad":   0,
	}
	for input, want := range cases {
		if got := qualityHeight(input); got != want {
			t.Fatalf("qualityHeight(%q) = %d, want %d", input, got, want)
		}
	}
}

func TestFriendlyErrors(t *testing.T) {
	if got := friendlyDownloadError("ERROR: Private video. Sign in if you've been granted access", nil); !strings.Contains(got, "privado") {
		t.Fatalf("unexpected private video error: %s", got)
	}
	if got := friendlyDownloadError("ERROR: Requested format is not available", nil); !strings.Contains(got, "formato") {
		t.Fatalf("unexpected format error: %s", got)
	}
	if got := friendlyAnalyzeError("ERROR: Unsupported URL", nil); !strings.Contains(got, "URL não suportada") {
		t.Fatalf("unexpected analyze error: %s", got)
	}
}

func contains(args []string, value string) bool {
	for _, arg := range args {
		if arg == value {
			return true
		}
	}
	return false
}

func containsPair(args []string, key, value string) bool {
	for i := 0; i < len(args)-1; i++ {
		if args[i] == key && args[i+1] == value {
			return true
		}
	}
	return false
}
