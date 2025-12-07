package service

import (
	"context"
	"fmt"

	"github.com/aws-educate-tw/url-shortener/src/url_service/get_short_url/internal/domain"
)

type GetShortURLService struct {
	repo domain.Repository
}

func NewGetShortURLService(repo domain.Repository) *GetShortURLService {
	return &GetShortURLService{
		repo: repo,
	}
}

func (s *GetShortURLService) GetShortURL(ctx context.Context, domainName string, shortCode string) (*domain.ShortURL, error) {
	shortURL, err := s.repo.Get(ctx, domainName, shortCode)
	if err != nil {
		return nil, fmt.Errorf("failed to get short url: %w", err)
	}

	return shortURL, nil
}
