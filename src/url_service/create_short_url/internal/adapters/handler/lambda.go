package handler

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/aws-educate-tw/url-shortener/src/url_service/create_short_url/internal/service"
	"github.com/aws/aws-lambda-go/events"
)

type LambdaHandler struct {
	service *service.ShortenerService
}

func NewLambdaHandler(service *service.ShortenerService) *LambdaHandler {
	return &LambdaHandler{
		service: service,
	}
}

type CreateShortURLRequest struct {
	LongURL    string `json:"long_url"`
	CustomCode string `json:"custom_code,omitempty"`
	ExpireAt   string `json:"expire_at,omitempty"`
	Notes      string `json:"notes,omitempty"`
	DomainName string `json:"domain_name,omitempty"`
}

type ShortURLResponse struct {
	ShortCode string `json:"short_code"`
	ShortURL  string `json:"short_url"`
	LongURL   string `json:"long_url"`
	CreatedAt string `json:"created_at"`
	ExpireAt  string `json:"expire_at,omitempty"`
	Notes     string `json:"notes,omitempty"`
}

func (h *LambdaHandler) Handle(ctx context.Context, request events.APIGatewayProxyRequest) (events.APIGatewayProxyResponse, error) {
	var req CreateShortURLRequest
	err := json.Unmarshal([]byte(request.Body), &req)
	if err != nil {
		return events.APIGatewayProxyResponse{
			StatusCode: http.StatusBadRequest,
			Body:       `{"message": "Invalid request body"}`,
		}, nil
	}

	if req.LongURL == "" {
		return events.APIGatewayProxyResponse{
			StatusCode: http.StatusBadRequest,
			Body:       `{"message": "long_url is required"}`,
		}, nil
	}

	serviceReq := service.CreateShortURLRequest{
		LongURL:    req.LongURL,
		CustomCode: req.CustomCode,
		ExpireAt:   req.ExpireAt,
		Notes:      req.Notes,
		DomainName: req.DomainName,
	}

	resp, err := h.service.CreateShortURL(ctx, serviceReq)
	if err != nil {
		if strings.Contains(err.Error(), "short code already exists") {
			return events.APIGatewayProxyResponse{
				StatusCode: http.StatusConflict,
				Body:       `{"message": "Short code already exists"}`,
			}, nil
		}
		// Log error here if logger is available
		return events.APIGatewayProxyResponse{
			StatusCode: http.StatusInternalServerError,
			Body:       `{"message": "Internal server error"}`,
		}, nil
	}

	apiResp := ShortURLResponse{
		ShortCode: resp.ShortCode,
		ShortURL:  resp.ShortURL,
		LongURL:   resp.LongURL,
		CreatedAt: resp.CreatedAt,
		ExpireAt:  resp.ExpireAt,
		Notes:     resp.Notes,
	}

	body, err := json.Marshal(apiResp)
	if err != nil {
		return events.APIGatewayProxyResponse{
			StatusCode: http.StatusInternalServerError,
			Body:       `{"message": "Internal server error"}`,
		}, nil
	}

	return events.APIGatewayProxyResponse{
		StatusCode: http.StatusCreated,
		Body:       string(body),
		Headers: map[string]string{
			"Content-Type": "application/json",
		},
	}, nil
}
