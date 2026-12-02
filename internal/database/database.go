package database

import (
	"database/sql"
	"embed"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"

	_ "modernc.org/sqlite"
)

//go:embed schema.sql
var schemaFS embed.FS

type Store struct {
	db *sql.DB
}

type Download struct {
	ID              int64   `json:"id"`
	URL             string  `json:"url"`
	Title           string  `json:"title"`
	Channel         string  `json:"channel"`
	Thumbnail       string  `json:"thumbnail"`
	DurationSeconds int64   `json:"durationSeconds"`
	Format          string  `json:"format"`
	Quality         string  `json:"quality"`
	Status          string  `json:"status"`
	Progress        float64 `json:"progress"`
	Speed           string  `json:"speed"`
	FilePath        string  `json:"filePath"`
	Error           string  `json:"error"`
	CreatedAt       string  `json:"createdAt"`
	UpdatedAt       string  `json:"updatedAt"`
	CompletedAt     string  `json:"completedAt"`
}

type CreateDownloadInput struct {
	URL             string `json:"url"`
	Title           string `json:"title"`
	Channel         string `json:"channel"`
	Thumbnail       string `json:"thumbnail"`
	DurationSeconds int64  `json:"durationSeconds"`
	Format          string `json:"format"`
	Quality         string `json:"quality"`
	Status          string `json:"status"`
}

type UpdateDownloadInput struct {
	ID       int64   `json:"id"`
	Status   string  `json:"status"`
	Progress float64 `json:"progress"`
	Speed    string  `json:"speed"`
	FilePath string  `json:"filePath"`
	Error    string  `json:"error"`
}

func Open(path string) (*Store, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return nil, fmt.Errorf("create database directory: %w", err)
	}

	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, fmt.Errorf("open sqlite database: %w", err)
	}

	db.SetMaxOpenConns(1)

	for _, pragma := range []string{
		"PRAGMA journal_mode = WAL;",
		"PRAGMA foreign_keys = ON;",
		"PRAGMA busy_timeout = 5000;",
	} {
		if _, err := db.Exec(pragma); err != nil {
			_ = db.Close()
			return nil, fmt.Errorf("apply %q: %w", pragma, err)
		}
	}

	schema, err := schemaFS.ReadFile("schema.sql")
	if err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("read schema: %w", err)
	}

	if _, err := db.Exec(string(schema)); err != nil {
		_ = db.Close()
		return nil, fmt.Errorf("migrate database: %w", err)
	}

	return &Store{db: db}, nil
}

func (s *Store) Close() error {
	return s.db.Close()
}

func (s *Store) ListDownloads() ([]Download, error) {
	rows, err := s.db.Query(`
		SELECT id, url, title, channel, thumbnail, duration_seconds, format, quality,
		       status, progress, speed, file_path, error, created_at, updated_at,
		       COALESCE(completed_at, '')
		FROM downloads
		ORDER BY id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	downloads := make([]Download, 0)
	for rows.Next() {
		download, err := scanDownload(rows)
		if err != nil {
			return nil, err
		}
		downloads = append(downloads, download)
	}

	return downloads, rows.Err()
}

func (s *Store) GetDownload(id int64) (Download, error) {
	row := s.db.QueryRow(`
		SELECT id, url, title, channel, thumbnail, duration_seconds, format, quality,
		       status, progress, speed, file_path, error, created_at, updated_at,
		       COALESCE(completed_at, '')
		FROM downloads
		WHERE id = ?`, id)

	return scanDownload(row)
}

func (s *Store) NextQueuedDownload() (Download, error) {
	row := s.db.QueryRow(`
		SELECT id, url, title, channel, thumbnail, duration_seconds, format, quality,
		       status, progress, speed, file_path, error, created_at, updated_at,
		       COALESCE(completed_at, '')
		FROM downloads
		WHERE status = 'queued'
		ORDER BY id ASC
		LIMIT 1`)

	return scanDownload(row)
}

func (s *Store) UpdateDownloadProgress(id int64, status string, progress float64, speed string) error {
	if id <= 0 {
		return errors.New("download id is required")
	}
	if progress < 0 {
		progress = 0
	}
	if progress > 99 {
		progress = 99
	}

	_, err := s.db.Exec(`
		UPDATE downloads
		SET status = ?, progress = ?, speed = ?, updated_at = datetime('now')
		WHERE id = ?`,
		status, progress, speed, id,
	)
	return err
}

func (s *Store) CompleteDownload(id int64, filePath string) error {
	if id <= 0 {
		return errors.New("download id is required")
	}

	_, err := s.db.Exec(`
		UPDATE downloads
		SET status = 'completed', progress = 100, speed = '', file_path = ?, error = '',
		    updated_at = datetime('now'),
		    completed_at = COALESCE(completed_at, datetime('now'))
		WHERE id = ?`,
		filePath, id,
	)
	return err
}

func (s *Store) FailDownload(id int64, message string) error {
	if id <= 0 {
		return errors.New("download id is required")
	}

	_, err := s.db.Exec(`
		UPDATE downloads
		SET status = 'error', speed = '', error = ?, updated_at = datetime('now')
		WHERE id = ?`,
		message, id,
	)
	return err
}

func (s *Store) PauseDownload(id int64) error {
	if id <= 0 {
		return errors.New("download id is required")
	}

	_, err := s.db.Exec(`
		UPDATE downloads
		SET status = 'paused', speed = '', updated_at = datetime('now')
		WHERE id = ?`, id)
	return err
}

func (s *Store) ResetDownload(id int64, progress float64) error {
	if id <= 0 {
		return errors.New("download id is required")
	}
	if progress < 0 {
		progress = 0
	}
	if progress > 99 {
		progress = 99
	}

	_, err := s.db.Exec(`
		UPDATE downloads
		SET status = 'queued', progress = ?, speed = '', file_path = '', error = '',
		    completed_at = NULL, updated_at = datetime('now')
		WHERE id = ?`,
		progress, id,
	)
	return err
}

func (s *Store) PauseInterrupted() error {
	_, err := s.db.Exec(`
		UPDATE downloads
		SET status = 'paused', speed = '', updated_at = datetime('now')
		WHERE status IN ('downloading', 'processing')`)
	return err
}

func (s *Store) CreateDownload(input CreateDownloadInput) (Download, error) {
	status := input.Status
	if status == "" {
		status = "queued"
	}

	format := input.Format
	if format == "" {
		format = "mp4"
	}

	quality := input.Quality
	if quality == "" {
		quality = "1080p"
	}

	result, err := s.db.Exec(`
		INSERT INTO downloads (url, title, channel, thumbnail, duration_seconds, format, quality, status)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		input.URL, input.Title, input.Channel, input.Thumbnail, input.DurationSeconds, format, quality, status,
	)
	if err != nil {
		return Download{}, err
	}

	id, err := result.LastInsertId()
	if err != nil {
		return Download{}, err
	}

	return s.GetDownload(id)
}

func (s *Store) UpdateDownload(input UpdateDownloadInput) error {
	if input.ID <= 0 {
		return errors.New("download id is required")
	}

	status := input.Status
	if status == "" {
		status = "queued"
	}

	progress := input.Progress
	if progress < 0 {
		progress = 0
	}
	if progress > 100 {
		progress = 100
	}

	_, err := s.db.Exec(`
		UPDATE downloads
		SET status = ?, progress = ?, speed = ?, file_path = ?, error = ?,
		    updated_at = datetime('now'),
		    completed_at = CASE
		        WHEN ? = 'completed' THEN COALESCE(completed_at, datetime('now'))
		        ELSE completed_at
		    END
		WHERE id = ?`,
		status, progress, input.Speed, input.FilePath, input.Error, status, input.ID,
	)
	return err
}

func (s *Store) DeleteDownload(id int64) error {
	_, err := s.db.Exec(`DELETE FROM downloads WHERE id = ?`, id)
	return err
}

func (s *Store) ClearCompletedDownloads() error {
	_, err := s.db.Exec(`DELETE FROM downloads WHERE status = 'completed'`)
	return err
}

func (s *Store) GetSettings() (map[string]string, error) {
	rows, err := s.db.Query(`SELECT key, value FROM settings`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	settings := make(map[string]string)
	for rows.Next() {
		var key, value string
		if err := rows.Scan(&key, &value); err != nil {
			return nil, err
		}
		settings[key] = value
	}

	return settings, rows.Err()
}

func (s *Store) SaveSettings(values map[string]string) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()

	statement, err := tx.Prepare(`
		INSERT INTO settings (key, value) VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`)
	if err != nil {
		return err
	}
	defer statement.Close()

	for key, value := range values {
		if _, err := statement.Exec(key, value); err != nil {
			return err
		}
	}

	return tx.Commit()
}

func ParseBool(value string) bool {
	parsed, err := strconv.ParseBool(value)
	return err == nil && parsed
}

func FormatBool(value bool) string {
	if value {
		return "1"
	}
	return "0"
}

type rowScanner interface {
	Scan(dest ...any) error
}

func scanDownload(scanner rowScanner) (Download, error) {
	var download Download
	err := scanner.Scan(
		&download.ID,
		&download.URL,
		&download.Title,
		&download.Channel,
		&download.Thumbnail,
		&download.DurationSeconds,
		&download.Format,
		&download.Quality,
		&download.Status,
		&download.Progress,
		&download.Speed,
		&download.FilePath,
		&download.Error,
		&download.CreatedAt,
		&download.UpdatedAt,
		&download.CompletedAt,
	)
	if err != nil {
		return Download{}, err
	}
	return download, nil
}
