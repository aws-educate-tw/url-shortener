package domain

import "context"

type ShortURLRepository interface {
	Delete(ctx context.Context, domainName string, code string) error
}
