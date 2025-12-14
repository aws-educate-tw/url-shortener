package service

import (
	"context"
	"errors"

	"github.com/aws-educate-tw/url-shortener/src/url_service/update_short_url/internal/domain"
)

var (
	ErrNotFound  = errors.New("short url not found")
	ErrForbidden = errors.New("forbidden")
)

type UpdateShortURLService struct {
	repo domain.ShortURLRepository
}

func NewUpdateShortURLService(repo domain.ShortURLRepository) *UpdateShortURLService {
	return &UpdateShortURLService{
		repo: repo,
	}
}

func (s *UpdateShortURLService) UpdateShortURL(ctx context.Context, domainName string, code string, updates domain.UpdateShortURLRequest) (*domain.ShortURL, error) {
	return s.repo.Update(ctx, domainName, code, updates)
}
