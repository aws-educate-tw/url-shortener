package repository

import (
	"context"
	"fmt"
	"time"

	"github.com/aws-educate-tw/url-shortener/src/url_service/update_short_url/internal/domain"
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

func (r *DynamoDBRepository) Update(ctx context.Context, domainName string, code string, updates domain.UpdateShortURLRequest) (*domain.ShortURL, error) {
	updateExpr := "SET updated_at = :updated_at"
	exprAttrValues := map[string]types.AttributeValue{
		":updated_at": &types.AttributeValueMemberS{Value: time.Now().Format(time.RFC3339)},
	}
	exprAttrNames := map[string]string{}

	if updates.LongURL != nil {
		updateExpr += ", long_url = :long_url"
		exprAttrValues[":long_url"] = &types.AttributeValueMemberS{Value: *updates.LongURL}
	}
	if updates.Note != nil {
		updateExpr += ", note = :note"
		exprAttrValues[":note"] = &types.AttributeValueMemberS{Value: *updates.Note}
	}
	if updates.ExpireAt != nil {
		updateExpr += ", expire_at = :expire_at"
		exprAttrValues[":expire_at"] = &types.AttributeValueMemberS{Value: *updates.ExpireAt}
	}
	if updates.IsActive != nil {
		updateExpr += ", is_active = :is_active"
		exprAttrValues[":is_active"] = &types.AttributeValueMemberBOOL{Value: *updates.IsActive}
	}

	input := &dynamodb.UpdateItemInput{
		TableName: aws.String(r.tableName),
		Key: map[string]types.AttributeValue{
			"domain_name": &types.AttributeValueMemberS{Value: domainName},
			"short_code":  &types.AttributeValueMemberS{Value: code},
		},
		UpdateExpression:          aws.String(updateExpr),
		ConditionExpression:       aws.String("attribute_exists(short_code)"),
		ExpressionAttributeValues: exprAttrValues,
		ReturnValues:              types.ReturnValueAllNew,
	}

	if len(exprAttrNames) > 0 {
		input.ExpressionAttributeNames = exprAttrNames
	}

	result, err := r.client.UpdateItem(ctx, input)
	if err != nil {
		return nil, err
	}

	var shortURL domain.ShortURL
	err = attributevalue.UnmarshalMap(result.Attributes, &shortURL)
	if err != nil {
		return nil, fmt.Errorf("failed to unmarshal result: %w", err)
	}

	shortURL.ShortURL = fmt.Sprintf("https://%s/%s", domainName, code)

	return &shortURL, nil
}
