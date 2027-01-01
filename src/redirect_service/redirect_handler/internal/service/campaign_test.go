package service

import (
	"context"
	"testing"

	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/domain"
)

type linkStore struct {
	link *domain.ShortURL
}

func (s linkStore) Get(_ context.Context, _, _ string) (*domain.ShortURL, error) {
	return s.link, nil
}

func TestCampaignRedirect(t *testing.T) {
	const destination = "https://example.org/event?a=1&a=2&utm_source=email&utm_campaign=fall%20meetup#agenda"
	active := true
	for _, tt := range []struct {
		name string
		link *domain.ShortURL
		want string
		err  error
	}{
		{"preserves tagged destination", &domain.ShortURL{LongURL: destination}, destination, nil},
		{"explicitly active link", &domain.ShortURL{LongURL: destination, IsActive: &active, ExpireAt: "2099-01-01T00:00:00Z"}, destination, nil},
		{"expired link", &domain.ShortURL{LongURL: destination, ExpireAt: "2000-01-01T00:00:00Z"}, "", ErrExpired},
		{"unknown alias", nil, "", ErrNotFound},
	} {
		t.Run(tt.name, func(t *testing.T) {
			service := NewRedirectService(linkStore{tt.link})
			got, err := service.GetLongURL(context.Background(), "go.example.org", "fall")
			if got != tt.want || err != tt.err {
				t.Fatalf("got (%q, %v), want (%q, %v)", got, err, tt.want, tt.err)
			}
		})
	}
}
