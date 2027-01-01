package handler

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/textproto"
	"os"
	"strings"
	"time"

	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/adapters/analytics"
	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/domain"
	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/service"
	"github.com/aws/aws-lambda-go/events"
	"github.com/aws/aws-lambda-go/lambdacontext"
)

var (
	isColdStart = true
)

type LambdaHandler struct {
	service   *service.RedirectService
	analytics *analytics.FirehoseAnalytics
	logger    *slog.Logger
}

func NewLambdaHandler(service *service.RedirectService, analytics *analytics.FirehoseAnalytics, logger *slog.Logger) *LambdaHandler {
	return &LambdaHandler{
		service:   service,
		analytics: analytics,
		logger:    logger,
	}
}

func (h *LambdaHandler) Handle(ctx context.Context, req events.APIGatewayProxyRequest) (events.APIGatewayProxyResponse, error) {
	// 1. Setup Contextual Logger
	requestID := ""
	if lc, ok := lambdacontext.FromContext(ctx); ok {
		requestID = lc.AwsRequestID
	}

	// Create a child logger with request context
	reqLogger := h.logger.With(
		slog.String("request_id", requestID),
		slog.Bool("cold_start", isColdStart),
		slog.String("function_name", os.Getenv("AWS_LAMBDA_FUNCTION_NAME")),
		slog.String("component", "redirect_handler"),
	)

	// Mark cold start as false after the first invocation logic starts
	if isColdStart {
		isColdStart = false
	}

	shortCode := req.PathParameters["short_code"]
	// Prioritize x-short-url-host header
	domainName := getHeader(req.Headers, "x-short-url-host")
	if domainName == "" {
		domainName = req.RequestContext.DomainName
	}
	if domainName == "" {
		domainName = getHeader(req.Headers, "Host")
	}

	if shortCode == "" {
		reqLogger.Warn("Missing short code")
		return h.errorResponse(http.StatusBadRequest, "MISSING_CODE", "Short code is required"), nil
	}

	if domainName == "" {
		reqLogger.Warn("Missing domain name")
		return h.errorResponse(http.StatusBadRequest, "MISSING_DOMAIN", "Domain name is required"), nil
	}

	longURL, err := h.service.GetLongURL(ctx, domainName, shortCode)
	if err != nil {
		if errors.Is(err, service.ErrNotFound) {
			reqLogger.Warn("Short URL not found")
			return h.errorResponse(http.StatusNotFound, "NOT_FOUND", "Short URL not found"), nil
		}
		if errors.Is(err, service.ErrInactive) {
			return h.errorResponse(http.StatusGone, "INACTIVE", "Short URL is inactive"), nil
		}
		if errors.Is(err, service.ErrExpired) {
			reqLogger.Warn("Short URL expired")
			return h.errorResponse(http.StatusGone, "EXPIRED", "Short URL expired"), nil
		}
		reqLogger.Error("Internal server error", "error", err)
		return h.errorResponse(http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error"), nil
	}

	// 2. Send Analytics (Synchronous, Best-Effort)
	event := analytics.AnalyticsEvent{
		Timestamp:  time.Now().UTC().Format(time.RFC3339),
		Domain:     domainName,
		ShortCode:  shortCode,
		LongURL:    longURL,
		IP:         getHeader(req.Headers, "X-Forwarded-For"), // Usually comma separated, but we take the whole string or first one? Let's take raw for now.
		Country:    getHeader(req.Headers, "Cloudfront-Viewer-Country"),
		City:       getHeader(req.Headers, "Cloudfront-Viewer-City"),
		UserAgent:  getHeader(req.Headers, "User-Agent"),
		Referer:    getReferer(req.Headers),
		RequestID:  requestID,
		DeviceType: getDeviceType(req.Headers),
	}

	// We use the same context, but the adapter handles timeout internally
	h.analytics.Send(ctx, event)

	reqLogger.Info("Redirect success")

	return events.APIGatewayProxyResponse{
		StatusCode: http.StatusFound,
		Headers: map[string]string{
			"Location":      longURL,
			"Cache-Control": "no-store",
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
			"Content-Type":  "application/json",
			"Cache-Control": "no-store",
		},
	}
}

// Helper to get header case-insensitively
func getHeader(headers map[string]string, key string) string {
	if v, ok := headers[key]; ok {
		return v
	}
	// Try lowercase
	if v, ok := headers[strings.ToLower(key)]; ok {
		return v
	}
	// Try CanonicalMIMEHeaderKey (e.g. x-short-url-host -> X-Short-Url-Host)
	if v, ok := headers[textproto.CanonicalMIMEHeaderKey(key)]; ok {
		return v
	}
	return ""
}

func getReferer(headers map[string]string) string {
	// 1. Get raw referer from headers
	rawRef := getHeader(headers, "x-short-url-referer")
	if rawRef == "" {
		rawRef = getHeader(headers, "Referer")
	}

	// 2. Get User-Agent
	ua := getHeader(headers, "User-Agent")

	// 3. Use Domain Logic to determine source
	return domain.ParseTrafficSource(rawRef, ua)
}

func getDeviceType(headers map[string]string) string {
	if getHeader(headers, "Cloudfront-Is-Mobile-Viewer") == "true" {
		return "mobile"
	}
	if getHeader(headers, "Cloudfront-Is-Tablet-Viewer") == "true" {
		return "tablet"
	}
	if getHeader(headers, "Cloudfront-Is-Smarttv-Viewer") == "true" {
		return "smarttv"
	}
	if getHeader(headers, "Cloudfront-Is-Desktop-Viewer") == "true" {
		return "desktop"
	}
	return "unknown"
}
