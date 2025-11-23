package main

import (
	"context"
	"log"

	"github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/adapters/handler"
	"github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/adapters/repository"
	appconfig "github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/config"
	"github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/service"
	"github.com/aws/aws-lambda-go/lambda"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
)

func main() {
	// 1. Load Config
	cfg := appconfig.Load()

	// 2. Initialize AWS SDK
	awsCfg, err := awsconfig.LoadDefaultConfig(context.TODO())
	if err != nil {
		log.Fatalf("unable to load SDK config, %v", err)
	}
	dynamoClient := dynamodb.NewFromConfig(awsCfg)

	// 3. Initialize Adapters (Repository)
	repo := repository.NewDynamoDBRepository(dynamoClient, cfg.DynamoDBTableName)

	// 4. Initialize Service (Use Case)
	svc := service.NewShortenerService(repo, cfg.DomainName)

	// 5. Initialize Handler (Primary Adapter)
	h := handler.NewLambdaHandler(svc)

	// 6. Start Lambda
	lambda.Start(h.Handle)
}
