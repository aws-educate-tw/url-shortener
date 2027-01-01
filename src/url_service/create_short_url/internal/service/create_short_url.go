package service

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"time"

	"github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/domain"
	gonanoid "github.com/matoous/go-nanoid/v2"
)

var ErrInvalidLink = errors.New("invalid destination or expiry")

type ShortenerService struct {
	repo              domain.ShortURLRepository
	defaultDomainName string
}

func NewShortenerService(repo domain.ShortURLRepository, defaultDomainName string) *ShortenerService {
	return &ShortenerService{
		repo:              repo,
		defaultDomainName: defaultDomainName,
	}
}

type CreateShortURLRequest struct {
	LongURL    string
	ShortCode  string
	ExpireAt   string
	Note       string
	DomainName string
}

type CreateShortURLResponse struct {
	ShortCode string
	ShortURL  string
	LongURL   string
	CreatedAt string
	ExpireAt  string
	Note      string
}

func (s *ShortenerService) CreateShortURL(ctx context.Context, req CreateShortURLRequest) (*CreateShortURLResponse, error) {
	destination, err := url.Parse(req.LongURL)
	if err != nil || destination.Hostname() == "" || (destination.Scheme != "http" && destination.Scheme != "https") || destination.User != nil {
		return nil, ErrInvalidLink
	}
	if req.ExpireAt != "" {
		if _, err := time.Parse(time.RFC3339, req.ExpireAt); err != nil {
			return nil, ErrInvalidLink
		}
	}

	shortCode := req.ShortCode
	if shortCode == "" {
		id, err := gonanoid.New(6)
		if err != nil {
			return nil, fmt.Errorf("failed to generate nano id: %w", err)
		}
		shortCode = id
	}

	domainName := req.DomainName
	if domainName == "" {
		domainName = s.defaultDomainName
	}

	createdAt := time.Now().UTC().Format(time.RFC3339)

	shortURL := domain.ShortURL{
		DomainName: domainName,
		ShortCode:  shortCode,
		LongURL:    req.LongURL,
		CreatedAt:  createdAt,
		ExpireAt:   req.ExpireAt,
		Note:       req.Note,
	}

	err = s.repo.Create(ctx, shortURL)
	if err != nil {
		return nil, err
	}

	fullShortURL := fmt.Sprintf("https://%s/%s", domainName, shortCode)

	return &CreateShortURLResponse{
		ShortCode: shortCode,
		ShortURL:  fullShortURL,
		LongURL:   req.LongURL,
		CreatedAt: createdAt,
		ExpireAt:  req.ExpireAt,
		Note:      req.Note,
	}, nil
}
