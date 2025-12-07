package handler

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	"github.com/aws-educate-tw/url-shortener/src/url_service/get_short_url/internal/domain"
	"github.com/aws-educate-tw/url-shortener/src/url_service/get_short_url/internal/service"
	"github.com/aws/aws-lambda-go/events"
)

type LambdaHandler struct {
	service       *service.GetShortURLService
	logger        *slog.Logger
	defaultDomain string
}

func NewLambdaHandler(service *service.GetShortURLService, logger *slog.Logger, defaultDomain string) *LambdaHandler {
	return &LambdaHandler{
		service:       service,
		logger:        logger,
		defaultDomain: defaultDomain,
	}
}

func (h *LambdaHandler) Handle(ctx context.Context, req events.APIGatewayProxyRequest) (events.APIGatewayProxyResponse, error) {
	shortCode := req.PathParameters["short_code"]
	if shortCode == "" {
		h.logger.Warn("short code is missing in path parameters")
		return h.errorResponse(http.StatusBadRequest, "VALIDATION_ERROR", "Short code is required"), nil
	}

	domainName := req.QueryStringParameters["domain"]
	if domainName == "" {
		domainName = h.defaultDomain
	}

	shortURL, err := h.service.GetShortURL(ctx, domainName, shortCode)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			h.logger.Info("short url not found", "short_code", shortCode, "domain", domainName)
			return h.errorResponse(http.StatusNotFound, "NOT_FOUND", "Short URL not found"), nil
		}
		h.logger.Error("failed to get short url", "error", err, "short_code", shortCode, "domain", domainName)
		return h.errorResponse(http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error"), nil
	}

	// Ownership check is skipped as per requirement: "As long as logged in, can call"
	// API Gateway Authorizer handles the authentication.

	responseBody, err := json.Marshal(shortURL)
	if err != nil {
		h.logger.Error("failed to marshal response", "error", err)
		return h.errorResponse(http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to marshal response"), nil
	}

	return events.APIGatewayProxyResponse{
		StatusCode: http.StatusOK,
		Body:       string(responseBody),
		Headers: map[string]string{
			"Content-Type":                "application/json",
			"Access-Control-Allow-Origin": "*", // CORS
		},
	}, nil
}

func (h *LambdaHandler) errorResponse(statusCode int, code, message string) events.APIGatewayProxyResponse {
	body, _ := json.Marshal(map[string]interface{}{
		"error": map[string]string{
			"code":    code,
			"message": message,
		},
	})

	return events.APIGatewayProxyResponse{
		StatusCode: statusCode,
		Body:       string(body),
		Headers: map[string]string{
			"Content-Type":                "application/json",
			"Access-Control-Allow-Origin": "*",
		},
	}
}
