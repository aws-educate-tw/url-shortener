package config

import (
	"log"
	"os"
)

type Config struct {
	DynamoDBTableName string
	DomainName        string
}

func Load() Config {
	tableName := os.Getenv("DYNAMODB_TABLE_NAME")
	if tableName == "" {
		log.Fatal("DYNAMODB_TABLE_NAME is required")
	}

	domainName := os.Getenv("DOMAIN_NAME")
	if domainName == "" {
		log.Fatal("DOMAIN_NAME is required")
	}

	return Config{
		DynamoDBTableName: tableName,
		DomainName:        domainName,
	}
}
