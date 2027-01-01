package service

import (
	"context"
	"errors"
	"testing"

	"github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/domain"
)

type campaignStore struct {
	saved domain.ShortURL
	err   error
}

func (s *campaignStore) Create(_ context.Context, link domain.ShortURL) error {
	s.saved = link
	return s.err
}

func TestCreateCampaignLink(t *testing.T) {
	store := &campaignStore{}
	service := NewShortenerService(store, "go.example.org")
	req := CreateShortURLRequest{
		LongURL:   "https://example.org/?utm_source=event&utm_campaign=fall%20meetup#agenda",
		ShortCode: "fall",
	}
	got, err := service.CreateShortURL(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	if got.ShortURL != "https://go.example.org/fall" || got.LongURL != req.LongURL || store.saved.LongURL != req.LongURL {
		t.Fatal("unexpected campaign destination or alias")
	}
	store.err = errors.New("alias in use")
	if got, err := service.CreateShortURL(context.Background(), req); got != nil || err != store.err {
		t.Fatal("alias conflict must not be reported as a successful write")
	}
}

func TestCreateValidatesBeforeWriting(t *testing.T) {
	for _, req := range []CreateShortURLRequest{
		{LongURL: "/relative"},
		{LongURL: "ftp://example.org"},
		{LongURL: "https://user@example.org"},
		{LongURL: "https://example.org", ExpireAt: "next week"},
	} {
		store := &campaignStore{}
		if _, err := NewShortenerService(store, "go.example.org").CreateShortURL(context.Background(), req); err == nil || store.saved.LongURL != "" {
			t.Fatal("invalid link reached storage")
		}
	}
}
