package service

import (
	"context"
	"errors"
	"net/url"
	"time"

	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/domain"
)

var (
	ErrNotFound = errors.New("short url not found")
	ErrInactive = errors.New("short url is inactive")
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

	if shortURL.IsActive != nil && !*shortURL.IsActive {
		return "", ErrInactive
	}
	if shortURL.ExpireAt != "" {
		expireTime, err := time.Parse(time.RFC3339, shortURL.ExpireAt)
		if err != nil || !time.Now().Before(expireTime) {
			return "", ErrExpired
		}
	}

	destination, err := url.Parse(shortURL.LongURL)
	if err != nil || destination.Hostname() == "" || (destination.Scheme != "http" && destination.Scheme != "https") || destination.User != nil {
		return "", ErrInactive
	}
	return shortURL.LongURL, nil
}
