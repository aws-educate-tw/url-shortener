package handler

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"github.com/aws/aws-lambda-go/events"
	_ "github.com/duckdb/duckdb-go/v2"
)

type Request struct {
	Query string `json:"query"`
}

type Response struct {
	Data     []map[string]interface{} `json:"data"`
	Metadata Metadata                 `json:"metadata"`
}

type Metadata struct {
	RowCount        int   `json:"row_count"`
	ExecutionTimeMs int64 `json:"execution_time_ms"`
}

func HandleRequest(ctx context.Context, request events.APIGatewayProxyRequest) (events.APIGatewayProxyResponse, error) {
	var req Request
	if err := json.Unmarshal([]byte(request.Body), &req); err != nil {
		return events.APIGatewayProxyResponse{Body: "Invalid request body", StatusCode: 400}, nil
	}

	if req.Query == "" {
		return events.APIGatewayProxyResponse{Body: "Query is required", StatusCode: 400}, nil
	}

	start := time.Now()

	// Open DuckDB connection (in-memory)
	db, err := sql.Open("duckdb", "")
	if err != nil {
		log.Printf("Failed to open duckdb: %v", err)
		return events.APIGatewayProxyResponse{Body: "Internal Server Error", StatusCode: 500}, nil
	}
	defer db.Close()

	// Set home directory to /tmp for Lambda environment
	if _, err := db.Exec("SET home_directory='/tmp';"); err != nil {
		log.Printf("Failed to set home directory: %v", err)
		return events.APIGatewayProxyResponse{Body: "Internal Server Error", StatusCode: 500}, nil
	}

	// Load extensions
	if _, err := db.Exec("INSTALL httpfs; LOAD httpfs; INSTALL aws; LOAD aws; CALL load_aws_credentials();"); err != nil {
		log.Printf("Failed to load extensions: %v", err)
		return events.APIGatewayProxyResponse{Body: "Internal Server Error", StatusCode: 500}, nil
	}

	// Execute query
	rows, err := db.QueryContext(ctx, req.Query)
	if err != nil {
		log.Printf("Failed to execute query: %v", err)
		return events.APIGatewayProxyResponse{Body: fmt.Sprintf("Query Error: %v", err), StatusCode: 400}, nil
	}
	defer rows.Close()

	// Get column names
	columns, err := rows.Columns()
	if err != nil {
		log.Printf("Failed to get columns: %v", err)
		return events.APIGatewayProxyResponse{Body: "Internal Server Error", StatusCode: 500}, nil
	}

	// Prepare result slice
	var result []map[string]interface{}

	// Prepare values for scanning
	values := make([]interface{}, len(columns))
	valuePtrs := make([]interface{}, len(columns))
	for i := range columns {
		valuePtrs[i] = &values[i]
	}

	for rows.Next() {
		if err := rows.Scan(valuePtrs...); err != nil {
			log.Printf("Failed to scan row: %v", err)
			return events.APIGatewayProxyResponse{Body: "Internal Server Error", StatusCode: 500}, nil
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

	if err := rows.Err(); err != nil {
		log.Printf("Rows error: %v", err)
		return events.APIGatewayProxyResponse{Body: "Internal Server Error", StatusCode: 500}, nil
	}

	executionTime := time.Since(start).Milliseconds()

	resp := Response{
		Data: result,
		Metadata: Metadata{
			RowCount:        len(result),
			ExecutionTimeMs: executionTime,
		},
	}

	body, err := json.Marshal(resp)
	if err != nil {
		log.Printf("Failed to marshal response: %v", err)
		return events.APIGatewayProxyResponse{Body: "Internal Server Error", StatusCode: 500}, nil
	}

	return events.APIGatewayProxyResponse{
		Body:       string(body),
		StatusCode: 200,
		Headers: map[string]string{
			"Content-Type": "application/json",
		},
	}, nil
}
