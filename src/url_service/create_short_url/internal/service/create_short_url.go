package service

import (
	"context"
	"fmt"
	"time"

	"github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/domain"
	gonanoid "github.com/matoous/go-nanoid/v2"
)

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
	CustomCode string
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
	shortCode := req.CustomCode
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

	err := s.repo.Create(ctx, shortURL)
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
