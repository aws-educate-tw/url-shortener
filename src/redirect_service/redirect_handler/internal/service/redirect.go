package service

import (
	"context"
	"errors"
	"time"

	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/domain"
)

var (
	ErrNotFound = errors.New("short url not found")
	ErrExpired  = errors.New("short url expired")
)

type RedirectService struct {
	repo domain.ShortURLRepository
}

func NewRedirectService(repo domain.ShortURLRepository) *RedirectService {
	return &RedirectService{
		repo: repo,
	}
}

func (s *RedirectService) GetLongURL(ctx context.Context, domainName string, shortCode string) (string, error) {
	shortURL, err := s.repo.Get(ctx, domainName, shortCode)
	if err != nil {
		return "", err
	}

	if shortURL == nil {
		return "", ErrNotFound
	}

	if shortURL.ExpireAt != "" {
		expireTime, err := time.Parse(time.RFC3339, shortURL.ExpireAt)
		if err == nil && time.Now().UTC().After(expireTime) {
			return "", ErrExpired
		}
	}

	return shortURL.LongURL, nil
}
