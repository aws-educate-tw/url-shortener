package domain

import "context"

type ShortURLRepository interface {
	Create(ctx context.Context, shortURL ShortURL) error
}
