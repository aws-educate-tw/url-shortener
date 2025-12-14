package repository

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"

	"github.com/aws-educate-tw/url-shortener/src/url_service/list_short_urls/internal/domain"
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

func (r *DynamoDBRepository) List(ctx context.Context, domainName string, limit int32, nextToken string, sortOrder string) (*domain.ListResult, error) {
	var startKey map[string]types.AttributeValue
	if nextToken != "" {
		decoded, err := base64.StdEncoding.DecodeString(nextToken)
		if err != nil {
			return nil, fmt.Errorf("invalid next token: %w", err)
		}
		var keyMap map[string]interface{}
		if err := json.Unmarshal(decoded, &keyMap); err != nil {
			return nil, fmt.Errorf("invalid next token format: %w", err)
		}
		startKey, err = attributevalue.MarshalMap(keyMap)
		if err != nil {
			return nil, fmt.Errorf("failed to marshal start key: %w", err)
		}
	}

	scanIndexForward := true
	if sortOrder == "DESC" {
		scanIndexForward = false
	}

	input := &dynamodb.QueryInput{
		TableName:              aws.String(r.tableName),
		IndexName:              aws.String("domain_name-created_at-gsi"),
		KeyConditionExpression: aws.String("domain_name = :domain_name"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":domain_name": &types.AttributeValueMemberS{Value: domainName},
		},
		Limit:             aws.Int32(limit),
		ExclusiveStartKey: startKey,
		ScanIndexForward:  aws.Bool(scanIndexForward),
	}

	result, err := r.client.Query(ctx, input)
	if err != nil {
		return nil, fmt.Errorf("failed to query dynamodb: %w", err)
	}

	var items []domain.ShortURL
	if err := attributevalue.UnmarshalListOfMaps(result.Items, &items); err != nil {
		return nil, fmt.Errorf("failed to unmarshal items: %w", err)
	}

	var nextLastEvaluatedKey *string
	if result.LastEvaluatedKey != nil {
		var keyMap map[string]interface{}
		if err := attributevalue.UnmarshalMap(result.LastEvaluatedKey, &keyMap); err != nil {
			return nil, fmt.Errorf("failed to unmarshal last evaluated key: %w", err)
		}
		encoded, err := json.Marshal(keyMap)
		if err != nil {
			return nil, fmt.Errorf("failed to marshal last evaluated key: %w", err)
		}
		s := base64.StdEncoding.EncodeToString(encoded)
		nextLastEvaluatedKey = &s
	}

	var currentLastEvaluatedKey *string
	if nextToken != "" {
		currentLastEvaluatedKey = &nextToken
	}

	return &domain.ListResult{
		Data:                     items,
		NextLastEvaluatedKey:     nextLastEvaluatedKey,
		CurrentLastEvaluatedKey:  currentLastEvaluatedKey,
		PreviousLastEvaluatedKey: nil, // Not implemented
	}, nil
}
