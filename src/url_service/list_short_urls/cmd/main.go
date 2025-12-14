package main

import (
	"context"
	"log"
	"log/slog"
	"os"

	"github.com/aws-educate-tw/url-shortener/src/url_service/list_short_urls/internal/adapters/handler"
	"github.com/aws-educate-tw/url-shortener/src/url_service/list_short_urls/internal/adapters/repository"
	"github.com/aws-educate-tw/url-shortener/src/url_service/list_short_urls/internal/config"
	"github.com/aws-educate-tw/url-shortener/src/url_service/list_short_urls/internal/service"
	"github.com/aws/aws-lambda-go/lambda"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
)

func main() {
	// 0. Initialize Logger
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

	// 1. Load Config
	cfg := config.Load()

	// 2. Initialize AWS SDK
	awsCfg, err := awsconfig.LoadDefaultConfig(context.TODO())
	if err != nil {
		log.Fatalf("unable to load SDK config, %v", err)
	}

	dynamoClient := dynamodb.NewFromConfig(awsCfg)

	// 3. Initialize Adapters
	repo := repository.NewDynamoDBRepository(dynamoClient, cfg.DynamoDBTableName)

	// 4. Initialize Service
	svc := service.NewListShortURLsService(repo)

	// 5. Initialize Handler
	h := handler.NewLambdaHandler(svc, logger, cfg.DomainName)

	// 6. Start Lambda
	lambda.Start(h.Handle)
}
