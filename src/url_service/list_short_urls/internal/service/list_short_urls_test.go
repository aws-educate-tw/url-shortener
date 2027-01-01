package service

import (
	"context"
	"testing"

	"github.com/aws-educate-tw/url-shortener/src/url_service/list_short_urls/internal/domain"
)

type emptyStore struct{}

func (emptyStore) List(context.Context, string, int32, string, string) (*domain.ListResult, error) {
	return &domain.ListResult{}, nil
}

func TestEmptyListIsAnArray(t *testing.T) {
	result, err := NewListShortURLsService(emptyStore{}).ListShortURLs(context.Background(), "go.example.org", 20, "", "DESC")
	if err != nil || result.Data == nil || len(result.Data) != 0 {
		t.Fatal("expected an empty array")
	}
}
