package service

import (
	"context"
	"errors"
	"net/url"
	"time"

	"github.com/aws-educate-tw/url-shortener/src/url_service/update_short_url/internal/domain"
)

var (
	ErrInvalidLink = errors.New("invalid destination or expiry")
	ErrNotFound    = errors.New("short url not found")
	ErrForbidden   = errors.New("forbidden")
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
	if updates.LongURL != nil {
		destination, err := url.Parse(*updates.LongURL)
		if err != nil || destination.Hostname() == "" || (destination.Scheme != "http" && destination.Scheme != "https") || destination.User != nil {
			return nil, ErrInvalidLink
		}
	}
	if updates.ExpireAt != nil && *updates.ExpireAt != "" {
		if _, err := time.Parse(time.RFC3339, *updates.ExpireAt); err != nil {
			return nil, ErrInvalidLink
		}
	}
	return s.repo.Update(ctx, domainName, code, updates)
}
