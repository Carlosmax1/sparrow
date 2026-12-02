package main

import (
	"embed"
	"log"

	"github.com/wailsapp/wails/v3/pkg/application"

	"sparrow/internal/database"
	"sparrow/internal/paths"
	"sparrow/internal/service"
)

// Wails uses Go's `embed` package to embed the frontend files into the binary.
// Any files in the frontend/dist folder will be embedded into the binary and
// made available to the frontend.
// See https://pkg.go.dev/embed for more information.

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	appPaths, err := paths.Resolve()
	if err != nil {
		log.Fatalf("resolver diretórios da aplicação: %v", err)
	}

	store, err := database.Open(appPaths.DBPath)
	if err != nil {
		log.Fatalf("abrir banco de dados: %v", err)
	}

	notifier := service.NewNotifier()

	appService, err := service.New(store, appPaths, notifier)
	if err != nil {
		_ = store.Close()
		log.Fatalf("inicializar serviço: %v", err)
	}

	application.RegisterEvent[database.Download]("download:updated")

	app := application.New(application.Options{
		Name:        "Sparrow",
		Description: "Gerenciador de downloads de vídeos",
		Services: []application.Service{
			application.NewService(notifier),
			application.NewService(appService),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:     "Sparrow",
		Width:     1280,
		Height:    820,
		MinWidth:  760,
		MinHeight: 600,
		Mac: application.MacWindow{
			InvisibleTitleBarHeight: 50,
			Backdrop:                application.MacBackdropTranslucent,
			TitleBar:                application.MacTitleBarHiddenInset,
		},
		BackgroundColour: application.NewRGB(233, 236, 242),
		URL:              "/",
	})

	runErr := app.Run()

	if err := store.Close(); err != nil {
		log.Printf("fechar banco de dados: %v", err)
	}

	if runErr != nil {
		log.Fatal(runErr)
	}
}
