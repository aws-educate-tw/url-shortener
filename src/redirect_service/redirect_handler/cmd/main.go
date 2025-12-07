package main

import (
	"context"
	"log"
	"log/slog"
	"os"

	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/adapters/analytics"
	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/adapters/handler"
	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/adapters/repository"
	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/config"
	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/service"
	"github.com/aws/aws-lambda-go/lambda"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/firehose"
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
	firehoseClient := firehose.NewFromConfig(awsCfg)

	// 3. Initialize Adapters
	repo := repository.NewDynamoDBRepository(dynamoClient, cfg.DynamoDBTableName)
	analyticsAdapter := analytics.NewFirehoseAnalytics(firehoseClient, cfg.FirehoseStreamName, cfg.FirehoseTimeout, logger)

	// 4. Initialize Service
	svc := service.NewRedirectService(repo)

	// 5. Initialize Handler
	h := handler.NewLambdaHandler(svc, analyticsAdapter, logger)

	// 6. Start Lambda
	lambda.Start(h.Handle)
}
