package domain

import (
	"context"
	"errors"
)

var (
	ErrInternal = errors.New("internal error")
)

type ShortURL struct {
	Domain     string `json:"domain" dynamodbav:"domain_name"`
	ShortCode  string `json:"short_code" dynamodbav:"short_code"`
	LongURL    string `json:"long_url" dynamodbav:"long_url"`
	CreatedAt  string `json:"created_at" dynamodbav:"created_at"`
	UpdatedAt  string `json:"updated_at,omitempty" dynamodbav:"updated_at,omitempty"`
	ExpireAt   string `json:"expire_at,omitempty" dynamodbav:"expire_at,omitempty"`
	Creator    string `json:"creator" dynamodbav:"owner"`
	Note       string `json:"note,omitempty" dynamodbav:"note,omitempty"`
	IsActive   *bool  `json:"is_active,omitempty" dynamodbav:"is_active"`
	ClickCount *int64 `json:"click_count,omitempty" dynamodbav:"click_count"`
}

type ListResult struct {
	Data                     []ShortURL `json:"data"`
	PreviousLastEvaluatedKey *string    `json:"previous_last_evaluated_key"`
	CurrentLastEvaluatedKey  *string    `json:"current_last_evaluated_key"`
	NextLastEvaluatedKey     *string    `json:"next_last_evaluated_key"`
}

type Repository interface {
	List(ctx context.Context, domainName string, limit int32, nextToken string, sortOrder string) (*ListResult, error)
}
