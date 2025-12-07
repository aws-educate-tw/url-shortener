aws_region                                    = "us-west-2"
environment                                   = "local-dev"
service_underscore                            = "redirect_service"
service_hyphen                                = "redirect-service"
enable_pitr                                   = false
enable_deletion_protection_for_dynamodb_table = false
lambda_architecture                           = "arm64"
domain_name                                   = "awsedu.tw"
subdomain_for_cloudfront                      = "local-dev"
api_gateway_origins = [
  {
    domain_name  = "example-api-gateway-domain-name.com"
    path_pattern = "/example-path/*"
  }
]
short_urls_dynamodb_table_name      = "short_urls"
cloudfront_no_cache_cache_policy_id = "894cac1a-31b9-4df3-bbe1-948e82677dd1"
kinesis_firehose_timeout_ms         = "200"
