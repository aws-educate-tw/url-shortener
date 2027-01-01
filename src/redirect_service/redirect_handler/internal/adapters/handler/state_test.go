package handler

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"testing"

	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/domain"
	"github.com/aws-educate-tw/url-shortener/src/redirect_service/redirect_handler/internal/service"
	"github.com/aws/aws-lambda-go/events"
)

type disabledStore struct{ link domain.ShortURL }

func (s disabledStore) Get(context.Context, string, string) (*domain.ShortURL, error) {
	return &s.link, nil
}

func TestUnavailableLinksDoNotRedirectOrRecordClicks(t *testing.T) {
	for _, raw := range []string{
		`{"long_url":"https://example.org/","is_active":false}`,
		`{"long_url":"ftp://example.org/"}`,
		`{"long_url":"https://example.org/","expire_at":"2000-01-01T00:00:00Z"}`,
		`{"long_url":"https://example.org/","expire_at":"invalid"}`,
	} {
		var store disabledStore
		if err := json.Unmarshal([]byte(raw), &store.link); err != nil {
			t.Fatal(err)
		}
		// A call to analytics would fail the test.
		h := NewLambdaHandler(service.NewRedirectService(store), nil, slog.New(slog.NewTextHandler(io.Discard, nil)))
		res, err := h.Handle(context.Background(), events.APIGatewayProxyRequest{PathParameters: map[string]string{"short_code": "spring"}, Headers: map[string]string{"Host": "go.example.org"}})
		if err != nil || res.StatusCode != 410 || res.Headers["Location"] != "" {
			t.Fatalf("expected 410 without Location, got %d", res.StatusCode)
		}
	}
}
