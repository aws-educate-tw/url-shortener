package repository

import (
	"context"
	"errors"
	"fmt"

	"github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/domain"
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
	ExpireAt   string `dynamodbav:"expire_at,omitempty"`
	Notes      string `dynamodbav:"notes,omitempty"`
}

func (r *DynamoDBRepository) Create(ctx context.Context, shortURL domain.ShortURL) error {
	item := ShortURLItem{
		DomainName: shortURL.DomainName,
		ShortCode:  shortURL.ShortCode,
		LongURL:    shortURL.LongURL,
		CreatedAt:  shortURL.CreatedAt,
		ExpireAt:   shortURL.ExpireAt,
		Notes:      shortURL.Notes,
	}

	av, err := attributevalue.MarshalMap(item)
	if err != nil {
		return fmt.Errorf("failed to marshal item: %w", err)
	}

	input := &dynamodb.PutItemInput{
		Item:                av,
		TableName:           aws.String(r.tableName),
		ConditionExpression: aws.String("attribute_not_exists(short_code)"),
	}

	_, err = r.client.PutItem(ctx, input)
	if err != nil {
		var condCheckFailed *types.ConditionalCheckFailedException
		if errors.As(err, &condCheckFailed) {
			return fmt.Errorf("short code already exists: %w", err)
		}
		return fmt.Errorf("failed to put item to DynamoDB: %w", err)
	}

	return nil
}
