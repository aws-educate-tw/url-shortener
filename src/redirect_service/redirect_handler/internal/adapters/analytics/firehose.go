package analytics

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/firehose"
	"github.com/aws/aws-sdk-go-v2/service/firehose/types"
)

type AnalyticsEvent struct {
	Timestamp  string `json:"timestamp"`
	Domain     string `json:"domain"`
	ShortCode  string `json:"short_code"`
	LongURL    string `json:"long_url"`
	IP         string `json:"ip"`
	Country    string `json:"country"`
	City       string `json:"city"`
	UserAgent  string `json:"user_agent"`
	Referer    string `json:"referer"`
	RequestID  string `json:"request_id"`
	DeviceType string `json:"device_type"`
}

type FirehoseAnalytics struct {
	client     *firehose.Client
	streamName string
	timeout    time.Duration
	logger     *slog.Logger
}

func NewFirehoseAnalytics(client *firehose.Client, streamName string, timeout time.Duration, logger *slog.Logger) *FirehoseAnalytics {
	return &FirehoseAnalytics{
		client:     client,
		streamName: streamName,
		timeout:    timeout,
		logger:     logger,
	}
}

func (f *FirehoseAnalytics) Send(ctx context.Context, event AnalyticsEvent) {
	data, err := json.Marshal(event)
	if err != nil {
		f.logger.Error("failed to marshal analytics event", "error", err)
		return
	}

	// Append newline for JSON lines format (optional but good practice)
	data = append(data, '\n')

	input := &firehose.PutRecordInput{
		DeliveryStreamName: aws.String(f.streamName),
		Record: &types.Record{
			Data: data,
		},
	}

	// Best-effort synchronous call with timeout
	// We use a separate context with timeout to ensure we don't block too long
	// even if the parent context has more time.
	timeoutCtx, cancel := context.WithTimeout(ctx, f.timeout)
	defer cancel()

	_, err = f.client.PutRecord(timeoutCtx, input)
	if err != nil {
		// Retry once if it's not a context error
		if timeoutCtx.Err() == nil {
			f.logger.Warn("retrying firehose put record", "error", err)
			retryCtx, retryCancel := context.WithTimeout(ctx, f.timeout)
			defer retryCancel()
			_, err = f.client.PutRecord(retryCtx, input)
		}
	}

	if err != nil {
		f.logger.Error("failed to send analytics event", "error", err)
	}
}
