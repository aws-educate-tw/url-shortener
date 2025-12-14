package repository

import (
	"context"
	"errors"
	"fmt"

	"github.com/aws-educate-tw/url-shortener/src/url_service/delete_short_url/internal/service"
	"github.com/aws/aws-sdk-go-v2/aws"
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

func (r *DynamoDBRepository) Delete(ctx context.Context, domainName string, code string) error {
	input := &dynamodb.DeleteItemInput{
		TableName: aws.String(r.tableName),
		Key: map[string]types.AttributeValue{
			"domain_name": &types.AttributeValueMemberS{Value: domainName},
			"short_code":  &types.AttributeValueMemberS{Value: code},
		},
		ConditionExpression: aws.String("attribute_exists(short_code)"),
	}

	_, err := r.client.DeleteItem(ctx, input)
	if err != nil {
		var conditionalCheckFailed *types.ConditionalCheckFailedException
		if errors.As(err, &conditionalCheckFailed) {
			return service.ErrNotFound
		}
		return fmt.Errorf("failed to delete item: %w", err)
	}

	return nil
}
