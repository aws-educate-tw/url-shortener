package domain

import (
	"context"
	"errors"
)

var (
	ErrNotFound = errors.New("short url not found")
	ErrInternal = errors.New("internal error")
)

type ShortURL struct {
	ShortCode  string `json:"code" dynamodbav:"short_code"`
	LongURL    string `json:"long_url" dynamodbav:"long_url"`
	CreatedAt  string `json:"created_at" dynamodbav:"created_at"`
	UpdatedAt  string `json:"updated_at,omitempty" dynamodbav:"updated_at,omitempty"`
	ExpireAt   string `json:"expire_at,omitempty" dynamodbav:"expire_at,omitempty"`
	Owner      string `json:"owner" dynamodbav:"owner"`
	Note       string `json:"note,omitempty" dynamodbav:"note,omitempty"`
	IsActive   *bool  `json:"is_active,omitempty" dynamodbav:"is_active"`
	ClickCount *int64 `json:"click_count,omitempty" dynamodbav:"click_count"`
}

type Repository interface {
	Get(ctx context.Context, domainName string, shortCode string) (*ShortURL, error)
}
