package main

import (
	"github.com/aws-educate-tw/url-shortener/src/url_service/query_analytics/internal/handler"
	"github.com/aws/aws-lambda-go/lambda"
)

func main() {
	lambda.Start(handler.HandleRequest)
}
