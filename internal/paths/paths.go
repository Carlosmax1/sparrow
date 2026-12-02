package paths

import (
	"os"
	"path/filepath"
	"runtime"
)

type Paths struct {
	DataDir     string `json:"dataDir"`
	DBPath      string `json:"dbPath"`
	DownloadDir string `json:"downloadDir"`
	BinDir      string `json:"binDir"`
	YtDlpPath   string `json:"ytDlpPath"`
	FfmpegPath  string `json:"ffmpegPath"`
	FfprobePath string `json:"ffprobePath"`
}

func Resolve() (Paths, error) {
	configDir, err := os.UserConfigDir()
	if err != nil {
		return Paths{}, err
	}

	homeDir, err := os.UserHomeDir()
	if err != nil {
		return Paths{}, err
	}

	dataDir := filepath.Join(configDir, "sparrow")
	binDir := resolveBinDir()

	return Paths{
		DataDir:     dataDir,
		DBPath:      filepath.Join(dataDir, "sparrow.db"),
		DownloadDir: filepath.Join(homeDir, "Downloads", "Sparrow"),
		BinDir:      binDir,
		YtDlpPath:   resolveToolPath(binDir, runtime.GOOS, "yt-dlp", "yt-dlp", false),
		FfmpegPath:  resolveToolPath(binDir, runtime.GOOS, "ffmpeg", "ffmpeg", true),
		FfprobePath: resolveToolPath(binDir, runtime.GOOS, "ffmpeg", "ffprobe", true),
	}, nil
}

func resolveBinDir() string {
	if executable, err := os.Executable(); err == nil {
		dir := filepath.Dir(executable)
		if hasToolsDirectory(dir) {
			return dir
		}
	}

	if workingDir, err := os.Getwd(); err == nil {
		projectBin := filepath.Join(workingDir, "bin")
		if hasToolsDirectory(projectBin) {
			return projectBin
		}
		if hasToolsDirectory(workingDir) {
			return workingDir
		}
		return projectBin
	}

	return "."
}

func hasToolsDirectory(dir string) bool {
	for _, name := range []string{"yt-dlp", "ffmpeg"} {
		info, err := os.Stat(filepath.Join(dir, name))
		if err == nil && info.IsDir() {
			return true
		}
	}
	return false
}

// resolveToolPath supports both the per-OS layout and the legacy flat layout.
// New layout:
//
//	<bin>/yt-dlp/<goos>/yt-dlp[.exe]
//	<bin>/ffmpeg/<goos>/bin/ffmpeg[.exe]
//
// Legacy layout:
//
//	<bin>/yt-dlp/yt-dlp[.exe]
//	<bin>/ffmpeg/ffmpeg[.exe]
func resolveToolPath(binDir, goos, tool, name string, preferBinSubdir bool) string {
	executable := name
	if goos == "windows" {
		executable += ".exe"
	}

	perOSDir := filepath.Join(binDir, tool, goos)
	perOSBinDir := filepath.Join(perOSDir, "bin")
	candidates := []string{
		filepath.Join(perOSBinDir, executable),
		filepath.Join(perOSDir, executable),
		filepath.Join(binDir, tool, executable),
	}

	for _, candidate := range candidates {
		info, err := os.Stat(candidate)
		if err == nil && !info.IsDir() {
			return candidate
		}
	}

	if preferBinSubdir {
		return filepath.Join(perOSBinDir, executable)
	}
	return filepath.Join(perOSDir, executable)
}
