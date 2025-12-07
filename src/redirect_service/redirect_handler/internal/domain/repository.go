package domain

import "context"

type ShortURLRepository interface {
	Get(ctx context.Context, domainName string, shortCode string) (*ShortURL, error)
}
