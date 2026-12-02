package service

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
)

func openFolder(target string) error {
	target = filepath.Clean(target)
	info, err := os.Stat(target)
	if err != nil {
		return fmt.Errorf("pasta não encontrada: %w", err)
	}
	if !info.IsDir() {
		target = filepath.Dir(target)
	}

	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command("explorer.exe", target)
	case "darwin":
		cmd = exec.Command("open", target)
	default:
		cmd = exec.Command("xdg-open", target)
	}

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("não foi possível abrir a pasta: %w", err)
	}

	go func() {
		_ = cmd.Wait()
	}()

	return nil
}
