package main

import (
	"context"
	"log"
	"log/slog"
	"os"

	"github.com/aws-educate-tw/url-shortener/src/url_service/delete_short_url/internal/adapters/handler"
	"github.com/aws-educate-tw/url-shortener/src/url_service/delete_short_url/internal/adapters/repository"
	appConfig "github.com/aws-educate-tw/url-shortener/src/url_service/delete_short_url/internal/config"
	"github.com/aws-educate-tw/url-shortener/src/url_service/delete_short_url/internal/service"
	"github.com/aws/aws-lambda-go/lambda"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
)

func main() {
	cfg, err := config.LoadDefaultConfig(context.TODO())
	if err != nil {
		log.Fatalf("unable to load SDK config, %v", err)
	}

	cfgApp := appConfig.Load()

	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

	dynamoDBClient := dynamodb.NewFromConfig(cfg)
	repo := repository.NewDynamoDBRepository(dynamoDBClient, cfgApp.DynamoDBTableName)
	svc := service.NewDeleteShortURLService(repo)
	h := handler.NewLambdaHandler(svc, logger, cfgApp.DomainName)

	lambda.Start(h.HandleRequest)
}
