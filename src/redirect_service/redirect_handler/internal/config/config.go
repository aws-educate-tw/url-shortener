package config

import (
	"log"
	"os"
	"strconv"
	"time"
)

type Config struct {
	DynamoDBTableName  string
	FirehoseStreamName string
	FirehoseTimeout    time.Duration
}

func Load() Config {
	tableName := os.Getenv("DYNAMODB_TABLE_NAME")
	if tableName == "" {
		log.Fatal("DYNAMODB_TABLE_NAME is required")
	}

	streamName := os.Getenv("FIREHOSE_STREAM_NAME")
	if streamName == "" {
		log.Fatal("FIREHOSE_STREAM_NAME is required")
	}

	timeoutMsStr := os.Getenv("FIREHOSE_TIMEOUT_MS")
	timeoutMs := 200 // Default 200ms
	if timeoutMsStr != "" {
		if val, err := strconv.Atoi(timeoutMsStr); err == nil {
			timeoutMs = val
		} else {
			log.Printf("Invalid FIREHOSE_TIMEOUT_MS: %s, using default %dms", timeoutMsStr, timeoutMs)
		}
	}

	return Config{
		DynamoDBTableName:  tableName,
		FirehoseStreamName: streamName,
		FirehoseTimeout:    time.Duration(timeoutMs) * time.Millisecond,
	}
}
