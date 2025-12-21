package handler

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/aws-educate-tw/url-shortener/src/url_service/query_analytics/internal/config"
	"github.com/aws-educate-tw/url-shortener/src/url_service/query_analytics/internal/domain"
	"github.com/aws/aws-lambda-go/events"
	"github.com/aws/aws-lambda-go/lambdacontext"
	_ "github.com/duckdb/duckdb-go/v2"
)

var isColdStart = true

func init() {
	// Initialize structured logger
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	slog.SetDefault(logger)
}

// Request structures matching API_SPEC.md
type AnalyticsRequest struct {
	TimeRange TimeRangeDTO `json:"time_range"`
	Queries   []Query      `json:"queries"`
}

type TimeRangeDTO struct {
	Start string `json:"start"`
	End   string `json:"end"`
}

type Query struct {
	Metric  string            `json:"metric"`
	View    View              `json:"view"`
	Filters map[string]string `json:"filters"`
	GroupBy []string          `json:"group_by"`
}

type View struct {
	Type     string `json:"type"`     // TIMESERIES, TABLE, SCALAR, PIE
	Interval string `json:"interval"` // Optional, for TIMESERIES
}

// Response structures
type AnalyticsResponse struct {
	RequestID string                   `json:"request_id"`
	Data      []map[string]interface{} `json:"data"`
	Meta      ResponseMeta             `json:"meta"`
}

type ResponseMeta struct {
	Metric    string            `json:"metric"`
	View      string            `json:"view"`
	Interval  string            `json:"interval,omitempty"`
	GroupBy   []string          `json:"group_by,omitempty"`
	TimeRange map[string]string `json:"time_range,omitempty"`
}

// Error Response
type ErrorResponse struct {
	RequestID string      `json:"request_id"`
	Error     ErrorDetail `json:"error"`
}

type ErrorDetail struct {
	Code    string        `json:"code"`
	Message string        `json:"message"`
	Details []ErrorReason `json:"details,omitempty"`
}

type ErrorReason struct {
	Path   string `json:"path"`
	Field  string `json:"field"`
	Reason string `json:"reason"`
}

func HandleRequest(ctx context.Context, request events.APIGatewayProxyRequest) (events.APIGatewayProxyResponse, error) {
	// Setup Logger with Context
	lc, _ := lambdacontext.FromContext(ctx)
	requestID := ""
	if lc != nil {
		requestID = lc.AwsRequestID
	}

	logger := slog.With(
		"request_id", requestID,
		"cold_start", isColdStart,
		"component", "query_analytics",
		"function_name", os.Getenv("AWS_LAMBDA_FUNCTION_NAME"),
	)

	// Reset cold start flag after first use
	if isColdStart {
		isColdStart = false
	}

	logger.Info("Handler started", "body_length", len(request.Body))

	var req AnalyticsRequest
	if err := json.Unmarshal([]byte(request.Body), &req); err != nil {
		logger.Error("JSON Unmarshal Error", "error", err)
		return errorResponse(requestID, 400, "VALIDATION_ERROR", "Invalid request body", nil), nil
	}

	if len(req.Queries) == 0 {
		logger.Warn("No queries provided")
		return errorResponse(requestID, 400, "VALIDATION_ERROR", "No queries provided", nil), nil
	}

	// We only support single query execution per request in this MVP implementation
	querySpec := req.Queries[0]

	// Validate Contract: group_by ∩ filters.keys = ∅
	if errDetails := validateContract(querySpec); len(errDetails) > 0 {
		logger.Warn("Contract violation", "details", errDetails)
		return errorResponse(requestID, 400, "VALIDATION_ERROR", "Invalid analytics query", errDetails), nil
	}

	// Validate View Rules
	if err := validateViewRules(querySpec); err != nil {
		logger.Warn("View rule violation", "error", err)
		return errorResponse(requestID, 400, "VALIDATION_ERROR", err.Error(), nil), nil
	}

	cfg := config.Load()
	bucketName := cfg.AnalyticsBucketName
	logger.Info("Configuration loaded", "bucket_name", bucketName)

	if bucketName == "" {
		logger.Error("ANALYTICS_BUCKET_NAME env var is not set")
		return errorResponse(requestID, 500, "INTERNAL_ERROR", "Internal Configuration Error", nil), nil
	}

	// Domain Validation: Create TimeRange Value Object
	timeRange, err := domain.NewTimeRange(req.TimeRange.Start, req.TimeRange.End)
	if err != nil {
		logger.Warn("Invalid time range", "error", err)
		return errorResponse(requestID, 400, "VALIDATION_ERROR", err.Error(), nil), nil
	}

	// Build SQL
	sqlQuery, args, err := buildSQL(bucketName, timeRange, querySpec)
	if err != nil {
		logger.Error("Failed to build SQL", "error", err)
		return errorResponse(requestID, 400, "VALIDATION_ERROR", fmt.Sprintf("Query Build Error: %v", err), nil), nil
	}

	logger.Info("Executing SQL", "query", sqlQuery, "args", args)

	// Execute Query
	result, err := executeDuckDBQuery(ctx, sqlQuery, args, logger)
	if err != nil {
		logger.Error("Failed to execute query", "error", err)
		return errorResponse(requestID, 500, "INTERNAL_ERROR", "Internal Server Error", nil), nil
	}

	// Format Response
	resp := AnalyticsResponse{
		RequestID: requestID,
		Data:      result,
		Meta: ResponseMeta{
			Metric:   querySpec.Metric,
			View:     querySpec.View.Type,
			Interval: querySpec.View.Interval,
			GroupBy:  querySpec.GroupBy,
			TimeRange: map[string]string{
				"start": timeRange.StartString(),
				"end":   timeRange.EndString(),
			},
		},
	}

	body, err := json.Marshal(resp)
	if err != nil {
		logger.Error("Failed to marshal response", "error", err)
		return errorResponse(requestID, 500, "INTERNAL_ERROR", "Internal Server Error", nil), nil
	}

	logger.Info("Request completed successfully", "result_count", len(result))

	return events.APIGatewayProxyResponse{
		Body:       string(body),
		StatusCode: 200,
		Headers: map[string]string{
			"Content-Type":                "application/json",
			"Access-Control-Allow-Origin": "*", // CORS
			"X-Request-Id":                requestID,
		},
	}, nil
}

func validateContract(q Query) []ErrorReason {
	var details []ErrorReason
	for _, dim := range q.GroupBy {
		if _, exists := q.Filters[dim]; exists {
			details = append(details, ErrorReason{
				Path:   "queries[0].group_by",
				Field:  dim,
				Reason: "already constrained by filters",
			})
		}
	}
	return details
}

func validateViewRules(q Query) error {
	switch q.View.Type {
	case "TIMESERIES":
		if q.View.Interval == "" {
			return fmt.Errorf("interval is required for TIMESERIES view")
		}
	case "TABLE":
		if len(q.GroupBy) == 0 {
			return fmt.Errorf("group_by must have at least 1 dimension for TABLE view")
		}
	case "PIE":
		if len(q.GroupBy) != 1 {
			return fmt.Errorf("group_by must have exactly 1 dimension for PIE view")
		}
	case "SCALAR":
		if len(q.GroupBy) > 0 {
			return fmt.Errorf("group_by must be empty for SCALAR view")
		}
	default:
		return fmt.Errorf("unsupported view type: %s", q.View.Type)
	}
	return nil
}

func errorResponse(requestID string, statusCode int, code, message string, details []ErrorReason) events.APIGatewayProxyResponse {
	resp := ErrorResponse{
		RequestID: requestID,
		Error: ErrorDetail{
			Code:    code,
			Message: message,
			Details: details,
		},
	}
	body, _ := json.Marshal(resp)
	return events.APIGatewayProxyResponse{
		Body:       string(body),
		StatusCode: statusCode,
		Headers: map[string]string{
			"Content-Type":                "application/json",
			"Access-Control-Allow-Origin": "*",
			"X-Request-Id":                requestID,
		},
	}
}

func mapColumn(col string) string {
	switch col {
	case "device":
		return "device_type"
	case "referrer":
		return "referer"
	default:
		return col
	}
}

func buildSQL(bucketName string, timeRange *domain.TimeRange, q Query) (string, []interface{}, error) {
	var sb strings.Builder
	var args []interface{}

	// Partition Pruning Logic
	var paths []string
	domainName, hasDomain := q.Filters["domain"]

	startTime := timeRange.Start()
	endTime := timeRange.End()

	// If we have domain and valid time range, generate specific paths
	if hasDomain && !startTime.IsZero() && !endTime.IsZero() {
		// Iterate from start to end by day
		current := startTime
		for !current.After(endTime) {
			// Construct path: s3://bucket/analytics/domain={domain}/year={y}/month={m}/day={d}/**/*.parquet
			path := fmt.Sprintf("s3://%s/analytics/domain=%s/year=%d/month=%02d/day=%02d/**/*.parquet",
				bucketName, domainName, current.Year(), current.Month(), current.Day())
			paths = append(paths, fmt.Sprintf("'%s'", path))
			// Next day
			current = current.AddDate(0, 0, 1)
		}
	} else if hasDomain {
		// Only domain is known, scan all dates for this domain
		path := fmt.Sprintf("s3://%s/analytics/domain=%s/**/*.parquet", bucketName, domainName)
		paths = append(paths, fmt.Sprintf("'%s'", path))
	} else {
		// Fallback to full scan
		paths = append(paths, fmt.Sprintf("'s3://%s/analytics/**/*.parquet'", bucketName))
	}

	// Construct read_parquet source
	source := fmt.Sprintf("read_parquet([%s])", strings.Join(paths, ", "))

	// Select Clause
	sb.WriteString("SELECT ")

	switch q.View.Type {
	case "TIMESERIES":
		// DuckDB date_trunc
		duckInterval := "day"
		if q.View.Interval == "1h" {
			duckInterval = "hour"
		}
		sb.WriteString(fmt.Sprintf("date_trunc('%s', CAST(timestamp AS TIMESTAMP)) as timestamp, ", duckInterval))
		sb.WriteString("count(*) as " + q.Metric)

	case "TABLE", "PIE":
		if len(q.GroupBy) > 0 {
			for _, dim := range q.GroupBy {
				mappedCol := mapColumn(dim)
				if mappedCol != dim {
					sb.WriteString(fmt.Sprintf("%s as %s, ", mappedCol, dim))
				} else {
					sb.WriteString(dim + ", ")
				}
			}
		}
		sb.WriteString("count(*) as " + q.Metric)

	case "SCALAR":
		sb.WriteString("count(*) as value")
		sb.WriteString(fmt.Sprintf(", '%s' as metric", q.Metric))

	default:
		return "", nil, fmt.Errorf("unsupported view type: %s", q.View.Type)
	}

	sb.WriteString(" FROM " + source)

	// Where Clause
	sb.WriteString(" WHERE 1=1")

	// Time Range
	if !timeRange.Start().IsZero() {
		sb.WriteString(" AND CAST(timestamp AS TIMESTAMP) >= CAST(? AS TIMESTAMP)")
		args = append(args, timeRange.StartString())
	}
	if !timeRange.End().IsZero() {
		sb.WriteString(" AND CAST(timestamp AS TIMESTAMP) <= CAST(? AS TIMESTAMP)")
		args = append(args, timeRange.EndString())
	}

	// Filters
	for k, v := range q.Filters {
		sb.WriteString(fmt.Sprintf(" AND %s = ?", mapColumn(k)))
		args = append(args, v)
	}

	// Group By
	if q.View.Type == "TIMESERIES" {
		sb.WriteString(" GROUP BY 1 ORDER BY 1")
	} else if (q.View.Type == "TABLE" || q.View.Type == "PIE") && len(q.GroupBy) > 0 {
		sb.WriteString(" GROUP BY ")
		for i := range q.GroupBy {
			if i > 0 {
				sb.WriteString(", ")
			}
			sb.WriteString(fmt.Sprintf("%d", i+1))
		}
		sb.WriteString(fmt.Sprintf(" ORDER BY %s DESC", q.Metric))
	}

	// Limit (Optional)
	if q.View.Type == "TABLE" {
		sb.WriteString(" LIMIT 100")
	}

	return sb.String(), args, nil
}

func executeDuckDBQuery(ctx context.Context, query string, args []interface{}, logger *slog.Logger) ([]map[string]interface{}, error) {
	logger.Info("Opening DuckDB...")
	db, err := sql.Open("duckdb", "")
	if err != nil {
		return nil, fmt.Errorf("failed to open duckdb: %w", err)
	}
	defer db.Close()

	logger.Info("Setting home directory...")
	if _, err := db.Exec("SET home_directory='/tmp';"); err != nil {
		return nil, fmt.Errorf("failed to set home directory: %w", err)
	}

	logger.Info("Loading extensions...")
	if _, err := db.Exec("INSTALL httpfs; LOAD httpfs; INSTALL aws; LOAD aws; CALL load_aws_credentials();"); err != nil {
		return nil, fmt.Errorf("failed to load extensions: %w", err)
	}

	logger.Info("Executing query...")
	rows, err := db.QueryContext(ctx, query, args...)
	if err != nil {
		// Handle case where no files match the pattern (DuckDB returns IO Error)
		if strings.Contains(err.Error(), "No files found that match the pattern") {
			logger.Info("No files found matching pattern, returning empty result")
			return []map[string]interface{}{}, nil
		}
		return nil, fmt.Errorf("query execution failed: %w", err)
	}
	defer rows.Close()

	columns, err := rows.Columns()
	if err != nil {
		return nil, fmt.Errorf("failed to get columns: %w", err)
	}

	var result []map[string]interface{}

	values := make([]interface{}, len(columns))
	valuePtrs := make([]interface{}, len(columns))
	for i := range columns {
		valuePtrs[i] = &values[i]
	}

	for rows.Next() {
		if err := rows.Scan(valuePtrs...); err != nil {
			return nil, fmt.Errorf("failed to scan row: %w", err)
		}

		row := make(map[string]interface{})
		for i, col := range columns {
			val := values[i]
			b, ok := val.([]byte)
			if ok {
				row[col] = string(b)
			} else {
				row[col] = val
			}
		}
		result = append(result, row)
	}

	return result, nil
}
