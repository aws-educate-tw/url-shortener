package handler

import (
	"context"
	"errors"
	"log/slog"

	"github.com/aws-educate-tw/url-shortener/src/url_service/delete_short_url/internal/service"
	"github.com/aws/aws-lambda-go/events"
)

type LambdaHandler struct {
	service       *service.DeleteShortURLService
	logger        *slog.Logger
	defaultDomain string
}

func NewLambdaHandler(service *service.DeleteShortURLService, logger *slog.Logger, defaultDomain string) *LambdaHandler {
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

	h.logger.Info("Received delete request", "short_code", code, "domain", domainName)

	err := h.service.DeleteShortURL(ctx, domainName, code)
	if err != nil {
		if errors.Is(err, service.ErrNotFound) {
			h.logger.Warn("Short URL not found", "short_code", code)
			return events.APIGatewayProxyResponse{Body: `{"error": {"code": "NOT_FOUND", "message": "Short URL not found"}}`, StatusCode: 404}, nil
		}
		h.logger.Error("Failed to delete short url", "error", err, "short_code", code)
		return events.APIGatewayProxyResponse{Body: `{"error": {"code": "INTERNAL_ERROR", "message": "Internal Server Error"}}`, StatusCode: 500}, nil
	}

	h.logger.Info("Successfully deleted short URL", "short_code", code)

	return events.APIGatewayProxyResponse{
		StatusCode: 204,
		Headers: map[string]string{
			"Content-Type": "application/json",
		},
	}, nil
}
