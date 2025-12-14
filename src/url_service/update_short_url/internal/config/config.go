package config

import (
	"os"
)

type Config struct {
	DynamoDBTableName string
	DomainName        string
}

func Load() *Config {
	return &Config{
		DynamoDBTableName: os.Getenv("DYNAMODB_TABLE_NAME"),
		DomainName:        os.Getenv("DOMAIN_NAME"),
	}
}
