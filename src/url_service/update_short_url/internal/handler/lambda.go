package handler

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"

	"github.com/aws-educate-tw/url-shortener/src/url_service/update_short_url/internal/domain"
	"github.com/aws-educate-tw/url-shortener/src/url_service/update_short_url/internal/service"
	"github.com/aws/aws-lambda-go/events"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

type LambdaHandler struct {
	service       *service.UpdateShortURLService
	logger        *slog.Logger
	defaultDomain string
}

func NewLambdaHandler(service *service.UpdateShortURLService, logger *slog.Logger, defaultDomain string) *LambdaHandler {
	return &LambdaHandler{
		service:       service,
		logger:        logger,
		defaultDomain: defaultDomain,
	}
}

func (h *LambdaHandler) HandleRequest(ctx context.Context, request events.APIGatewayProxyRequest) (events.APIGatewayProxyResponse, error) {
	code, ok := request.PathParameters["short_code"]
	if !ok || code == "" {
		h.logger.Warn("short_code is required")
		return events.APIGatewayProxyResponse{Body: `{"error": {"code": "VALIDATION_ERROR", "message": "short_code is required"}}`, StatusCode: 400}, nil
	}

	domainName := request.QueryStringParameters["domain"]
	if domainName == "" {
		domainName = h.defaultDomain
	}

	h.logger.Info("Received update request", "short_code", code, "domain", domainName)

	var updates domain.UpdateShortURLRequest
	if err := json.Unmarshal([]byte(request.Body), &updates); err != nil {
		h.logger.Warn("Invalid request body", "error", err)
		return events.APIGatewayProxyResponse{Body: `{"error": {"code": "VALIDATION_ERROR", "message": "Invalid request body"}}`, StatusCode: 400}, nil
	}

	h.logger.Info("Updating short URL", "short_code", code, "domain", domainName, "updates", updates)

	shortURL, err := h.service.UpdateShortURL(ctx, domainName, code, updates)
	if err != nil {
		var conditionalCheckFailed *types.ConditionalCheckFailedException
		if errors.As(err, &conditionalCheckFailed) {
			h.logger.Warn("Short URL not found", "short_code", code)
			return events.APIGatewayProxyResponse{Body: `{"error": {"code": "NOT_FOUND", "message": "Short URL not found"}}`, StatusCode: 404}, nil
		}
		h.logger.Error("Failed to update short url", "error", err, "short_code", code)
		return events.APIGatewayProxyResponse{Body: `{"error": {"code": "INTERNAL_ERROR", "message": "Internal Server Error"}}`, StatusCode: 500}, nil
	}

	h.logger.Info("Successfully updated short URL", "short_code", code)

	responseBody, err := json.Marshal(shortURL)
	if err != nil {
		h.logger.Error("Failed to marshal response", "error", err)
		return events.APIGatewayProxyResponse{Body: `{"error": {"code": "INTERNAL_ERROR", "message": "Internal Server Error"}}`, StatusCode: 500}, nil
	}

	return events.APIGatewayProxyResponse{
		Body:       string(responseBody),
		StatusCode: 200,
		Headers: map[string]string{
			"Content-Type": "application/json",
		},
	}, nil
}
