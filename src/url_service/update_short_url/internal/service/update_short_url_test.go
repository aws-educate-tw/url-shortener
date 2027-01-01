package service

import (
	"context"
	"testing"

	"github.com/aws-educate-tw/url-shortener/src/url_service/update_short_url/internal/domain"
)

type updateStore struct{ saved *domain.UpdateShortURLRequest }

func (s *updateStore) Update(_ context.Context, _, _ string, req domain.UpdateShortURLRequest) (*domain.ShortURL, error) {
	s.saved = &req
	return &domain.ShortURL{}, nil
}

func TestPatchValidatesOnlyProvidedFields(t *testing.T) {
	store := &updateStore{}
	service := NewUpdateShortURLService(store)
	invalid, expiry, note := "ftp://example.org", "yesterday", "Workshop"
	for _, request := range []domain.UpdateShortURLRequest{{LongURL: &invalid}, {ExpireAt: &expiry}} {
		if _, err := service.UpdateShortURL(context.Background(), "go.example.org", "spring", request); err == nil || store.saved != nil {
			t.Fatal("invalid change reached storage")
		}
	}
	if _, err := service.UpdateShortURL(context.Background(), "go.example.org", "spring", domain.UpdateShortURLRequest{Note: &note}); err != nil || store.saved == nil || store.saved.IsActive != nil {
		t.Fatal("a note edit must leave status alone")
	}
}
