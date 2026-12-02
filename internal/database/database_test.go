package database

import (
	"database/sql"
	"errors"
	"path/filepath"
	"testing"
)

func TestQueueLifecycle(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()

	first, err := store.CreateDownload(CreateDownloadInput{URL: "https://example.com/1", Title: "Primeiro", Format: "mp4", Quality: "1080p"})
	if err != nil {
		t.Fatal(err)
	}
	second, err := store.CreateDownload(CreateDownloadInput{URL: "https://example.com/2", Title: "Segundo", Format: "mp3", Quality: "320 kbps"})
	if err != nil {
		t.Fatal(err)
	}

	next, err := store.NextQueuedDownload()
	if err != nil {
		t.Fatal(err)
	}
	if next.ID != first.ID {
		t.Fatalf("expected first queued download %d, got %d", first.ID, next.ID)
	}

	if err := store.UpdateDownloadProgress(first.ID, "downloading", 42.5, "1.2MiB/s"); err != nil {
		t.Fatal(err)
	}
	progress, err := store.GetDownload(first.ID)
	if err != nil {
		t.Fatal(err)
	}
	if progress.Status != "downloading" || progress.Progress != 42.5 || progress.Speed != "1.2MiB/s" {
		t.Fatalf("unexpected progress: %#v", progress)
	}

	if err := store.CompleteDownload(first.ID, "/tmp/first.mp4"); err != nil {
		t.Fatal(err)
	}
	completed, err := store.GetDownload(first.ID)
	if err != nil {
		t.Fatal(err)
	}
	if completed.Status != "completed" || completed.Progress != 100 || completed.CompletedAt == "" || completed.FilePath != "/tmp/first.mp4" {
		t.Fatalf("unexpected completion: %#v", completed)
	}

	if err := store.FailDownload(second.ID, "erro de teste"); err != nil {
		t.Fatal(err)
	}
	failed, err := store.GetDownload(second.ID)
	if err != nil {
		t.Fatal(err)
	}
	if failed.Status != "error" || failed.Error != "erro de teste" {
		t.Fatalf("unexpected failure: %#v", failed)
	}

	if err := store.ResetDownload(second.ID, 0); err != nil {
		t.Fatal(err)
	}
	reset, err := store.GetDownload(second.ID)
	if err != nil {
		t.Fatal(err)
	}
	if reset.Status != "queued" || reset.Error != "" || reset.CompletedAt != "" || reset.Progress != 0 {
		t.Fatalf("unexpected reset: %#v", reset)
	}

	list, err := store.ListDownloads()
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 2 || list[0].ID != first.ID || list[1].ID != second.ID {
		t.Fatalf("expected ascending order, got %#v", list)
	}

	if _, err := store.NextQueuedDownload(); err != nil {
		t.Fatal(err)
	}

	if err := store.ClearCompletedDownloads(); err != nil {
		t.Fatal(err)
	}
	if _, err := store.GetDownload(first.ID); !errors.Is(err, sql.ErrNoRows) {
		t.Fatalf("expected completed download to be removed, got %v", err)
	}
}

func TestPauseInterrupted(t *testing.T) {
	store, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()

	download, err := store.CreateDownload(CreateDownloadInput{URL: "https://example.com", Status: "downloading"})
	if err != nil {
		t.Fatal(err)
	}

	if err := store.PauseInterrupted(); err != nil {
		t.Fatal(err)
	}

	paused, err := store.GetDownload(download.ID)
	if err != nil {
		t.Fatal(err)
	}
	if paused.Status != "paused" || paused.Speed != "" {
		t.Fatalf("unexpected paused state: %#v", paused)
	}
}
