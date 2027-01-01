package service

import (
	"context"
	"fmt"

	"github.com/aws-educate-tw/url-shortener/src/url_service/list_short_urls/internal/domain"
)

type ListShortURLsService struct {
	repo domain.Repository
}

func NewListShortURLsService(repo domain.Repository) *ListShortURLsService {
	return &ListShortURLsService{
		repo: repo,
	}
}

func (s *ListShortURLsService) ListShortURLs(ctx context.Context, domainName string, limit int32, nextToken string, sortOrder string) (*domain.ListResult, error) {
	result, err := s.repo.List(ctx, domainName, limit, nextToken, sortOrder)
	if err != nil {
		return nil, fmt.Errorf("failed to list short urls: %w", err)
	}

	if result.Data == nil {
		result.Data = []domain.ShortURL{}
	}
	return result, nil
}
