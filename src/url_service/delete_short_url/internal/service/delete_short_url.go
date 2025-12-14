package service

import (
	"context"
	"errors"

	"github.com/aws-educate-tw/url-shortener/src/url_service/delete_short_url/internal/domain"
)

var (
	ErrNotFound = errors.New("short url not found")
)

type DeleteShortURLService struct {
	repo domain.ShortURLRepository
}

func NewDeleteShortURLService(repo domain.ShortURLRepository) *DeleteShortURLService {
	return &DeleteShortURLService{
		repo: repo,
	}
}

func (s *DeleteShortURLService) DeleteShortURL(ctx context.Context, domainName string, code string) error {
	return s.repo.Delete(ctx, domainName, code)
}
