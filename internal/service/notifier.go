package service

import (
	"context"
	"log"
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/services/notifications"
)

type Notifier struct {
	service    *notifications.NotificationService
	mu         sync.RWMutex
	available  bool
	authOnce   sync.Once
	authorized bool
}

func NewNotifier() *Notifier {
	return &Notifier{service: notifications.New()}
}

func (n *Notifier) ServiceName() string {
	return "SparrowNotifications"
}

func (n *Notifier) ServiceStartup(ctx context.Context, options application.ServiceOptions) error {
	if n == nil || n.service == nil {
		return nil
	}

	if err := n.service.ServiceStartup(ctx, options); err != nil {
		_ = n.service.ServiceShutdown()
		log.Printf("notificações do sistema indisponíveis: %v", err)
		return nil
	}

	n.mu.Lock()
	n.available = true
	n.mu.Unlock()
	return nil
}

func (n *Notifier) ServiceShutdown() error {
	if n == nil || n.service == nil {
		return nil
	}

	n.mu.Lock()
	available := n.available
	n.available = false
	n.mu.Unlock()
	if !available {
		return nil
	}

	return n.service.ServiceShutdown()
}

func (n *Notifier) notify(id, title, body string) {
	if n == nil || n.service == nil {
		return
	}

	n.mu.RLock()
	available := n.available
	n.mu.RUnlock()
	if !available {
		return
	}

	n.authOnce.Do(func() {
		authorized, err := n.service.CheckNotificationAuthorization()
		if err != nil || !authorized {
			authorized, err = n.service.RequestNotificationAuthorization()
		}
		if err != nil {
			log.Printf("permissão de notificações indisponível: %v", err)
		}
		n.authorized = authorized
	})

	if !n.authorized {
		return
	}

	err := n.service.SendNotification(notifications.NotificationOptions{
		ID:       id,
		Title:    title,
		Body:     body,
		ThreadID: "sparrow-downloads",
	})
	if err != nil {
		log.Printf("falha ao enviar notificação: %v", err)
	}
}
