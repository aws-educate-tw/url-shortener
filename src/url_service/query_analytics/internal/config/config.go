package config

import (
	"os"
)

type Config struct {
	Environment         string
	Service             string
	Region              string
	AnalyticsBucketName string
}

func Load() *Config {
	return &Config{
		Environment:         os.Getenv("ENVIRONMENT"),
		Service:             os.Getenv("SERVICE"),
		Region:              os.Getenv("AWS_REGION"),
		AnalyticsBucketName: os.Getenv("ANALYTICS_BUCKET_NAME"),
	}
}
