package service

import "testing"

func TestBuildPlaylistInfo(t *testing.T) {
	info := ytDlpInfo{
		Type:      "playlist",
		Title:     "Minha playlist",
		Channel:   "Canal",
		Webpage:   "https://www.youtube.com/playlist?list=abc",
		Thumbnail: "playlist.jpg",
		Entries: []ytDlpEntry{
			{
				ID:       "a",
				URL:      "https://www.youtube.com/watch?v=a",
				Title:    "Primeiro vídeo",
				Duration: 65,
				Thumbnails: []thumbnailInfo{
					{URL: "a-small.jpg", Width: 120},
					{URL: "a-large.jpg", Width: 1280},
				},
			},
			{
				ID:    "b",
				URL:   "https://www.youtube.com/watch?v=b",
				Title: "[Private video]",
			},
			{
				ID:       "c",
				URL:      "https://www.youtube.com/watch?v=c",
				Title:    "Terceiro vídeo",
				Channel:  "Outro canal",
				Duration: 0,
			},
		},
	}

	playlist, err := buildPlaylistInfo(info, info.Webpage)
	if err != nil {
		t.Fatal(err)
	}
	if playlist.Title != "Minha playlist" {
		t.Fatalf("título = %q", playlist.Title)
	}
	if len(playlist.Entries) != 2 {
		t.Fatalf("entradas = %d, esperado 2", len(playlist.Entries))
	}
	if playlist.Entries[0].Thumbnail != "a-large.jpg" {
		t.Fatalf("thumbnail = %q", playlist.Entries[0].Thumbnail)
	}
	if playlist.Entries[0].DurationSeconds != 65 {
		t.Fatalf("duração = %d", playlist.Entries[0].DurationSeconds)
	}
	if playlist.Entries[1].Channel != "Outro canal" {
		t.Fatalf("canal = %q", playlist.Entries[1].Channel)
	}
}

func TestBuildPlaylistInfoSingleVideoFallback(t *testing.T) {
	info := ytDlpInfo{
		Type:     "video",
		ID:       "abc",
		Title:    "Vídeo único",
		Webpage:  "https://www.youtube.com/watch?v=abc",
		Duration: 42,
	}

	playlist, err := buildPlaylistInfo(info, "https://www.youtube.com/watch?v=abc&list=xyz")
	if err != nil {
		t.Fatal(err)
	}
	if len(playlist.Entries) != 1 {
		t.Fatalf("entradas = %d, esperado 1", len(playlist.Entries))
	}
	if playlist.Entries[0].URL != info.Webpage {
		t.Fatalf("url = %q", playlist.Entries[0].URL)
	}
}

func TestIsUnavailablePlaylistTitle(t *testing.T) {
	for _, title := range []string{"[Private video]", "[Deleted video]", "[Unavailable video]", "[Members-only video]"} {
		if !isUnavailablePlaylistTitle(title) {
			t.Fatalf("%q deveria ser indisponível", title)
		}
	}
	if isUnavailablePlaylistTitle("Vídeo normal") {
		t.Fatal("título normal marcado como indisponível")
	}
}
