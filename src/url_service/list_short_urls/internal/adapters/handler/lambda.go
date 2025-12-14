package handler

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"strconv"

	"github.com/aws-educate-tw/url-shortener/src/url_service/list_short_urls/internal/service"
	"github.com/aws/aws-lambda-go/events"
)

type LambdaHandler struct {
	service       *service.ListShortURLsService
	logger        *slog.Logger
	defaultDomain string
}

func NewLambdaHandler(service *service.ListShortURLsService, logger *slog.Logger, defaultDomain string) *LambdaHandler {
	return &LambdaHandler{
		service:       service,
		logger:        logger,
		defaultDomain: defaultDomain,
	}
}

func (h *LambdaHandler) Handle(ctx context.Context, req events.APIGatewayProxyRequest) (events.APIGatewayProxyResponse, error) {
	domainName := req.QueryStringParameters["domain"]
	if domainName == "" {
		domainName = h.defaultDomain
	}

	limitStr := req.QueryStringParameters["limit"]
	var limit int32 = 20 // Default limit
	if limitStr != "" {
		l, err := strconv.Atoi(limitStr)
		if err != nil {
			return h.errorResponse(http.StatusBadRequest, "VALIDATION_ERROR", "Invalid limit"), nil
		}
		limit = int32(l)
	}

	nextToken := req.QueryStringParameters["next_last_evaluated_key"]
	if nextToken == "" {
		nextToken = req.QueryStringParameters["next_token"] // Fallback
	}

	sortOrder := req.QueryStringParameters["sort_order"]
	if sortOrder == "" {
		sortOrder = "ASC" // Default
	}

	result, err := h.service.ListShortURLs(ctx, domainName, limit, nextToken, sortOrder)
	if err != nil {
		h.logger.Error("failed to list short urls", "error", err, "domain", domainName)
		return h.errorResponse(http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error"), nil
	}

	responseBody, err := json.Marshal(result)
	if err != nil {
		h.logger.Error("failed to marshal response", "error", err)
		return h.errorResponse(http.StatusInternalServerError, "INTERNAL_ERROR", "Failed to marshal response"), nil
	}

	return events.APIGatewayProxyResponse{
		StatusCode: http.StatusOK,
		Body:       string(responseBody),
		Headers: map[string]string{
			"Content-Type":                "application/json",
			"Access-Control-Allow-Origin": "*",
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
