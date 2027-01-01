package repository

import (
	"context"
	"fmt"

	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/domain"
	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/feature/dynamodb/attributevalue"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

type DynamoDBRepository struct {
	client    *dynamodb.Client
	tableName string
}

func NewDynamoDBRepository(client *dynamodb.Client, tableName string) *DynamoDBRepository {
	return &DynamoDBRepository{
		client:    client,
		tableName: tableName,
	}
}

type ShortURLItem struct {
	DomainName string `dynamodbav:"domain_name"`
	ShortCode  string `dynamodbav:"short_code"`
	LongURL    string `dynamodbav:"long_url"`
	CreatedAt  string `dynamodbav:"created_at"`
	IsActive   *bool  `dynamodbav:"is_active,omitempty"`
	ExpireAt   string `dynamodbav:"expire_at,omitempty"`
	Notes      string `dynamodbav:"notes,omitempty"`
}

func (r *DynamoDBRepository) Get(ctx context.Context, domainName string, shortCode string) (*domain.ShortURL, error) {
	input := &dynamodb.GetItemInput{
		TableName: aws.String(r.tableName),
		Key: map[string]types.AttributeValue{
			"domain_name": &types.AttributeValueMemberS{Value: domainName},
			"short_code":  &types.AttributeValueMemberS{Value: shortCode},
		},
	}

	result, err := r.client.GetItem(ctx, input)
	if err != nil {
		return nil, fmt.Errorf("failed to get item from DynamoDB: %w", err)
	}

	if result.Item == nil {
		return nil, nil // Not found
	}

	var item ShortURLItem
	err = attributevalue.UnmarshalMap(result.Item, &item)
	if err != nil {
		return nil, fmt.Errorf("failed to unmarshal item: %w", err)
	}

	return &domain.ShortURL{
		DomainName: item.DomainName,
		ShortCode:  item.ShortCode,
		LongURL:    item.LongURL,
		CreatedAt:  item.CreatedAt,
		ExpireAt:   item.ExpireAt,
		IsActive:   item.IsActive,
		Notes:      item.Notes,
	}, nil
}
