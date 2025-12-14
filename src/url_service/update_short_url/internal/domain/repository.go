package domain

import "context"

type ShortURLRepository interface {
	Update(ctx context.Context, domainName string, code string, updates UpdateShortURLRequest) (*ShortURL, error)
}
