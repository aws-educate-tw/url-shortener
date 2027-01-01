variable "aws_region" {
  description = "aws region"
}

variable "environment" {
  description = "Current environtment: prod(ap-northeast-1)/dev(us-east-1)/local-dev(us-west-2), default dev(us-east-1)"
}

variable "service_underscore" {
  description = "Current service name"
}

variable "service_hyphen" {
  description = "This variable contains the current service name, but with hyphens instead of underscores. For example: demo-service."
}

variable "domain_name" {
  description = "Domain name, for example: example.com"
}


variable "enable_pitr" {
  description = "Enable Point-In-Time Recovery for DynamoDB tables"
  type        = bool
}

variable "enable_deletion_protection_for_dynamodb_table" {
  description = "Enable deletion protection for DynamoDB tables"
  type        = bool
}

variable "lambda_architecture" {
  description = "CPU architecture for container image"
  type        = string
  default     = "arm64"
}

variable "subdomain_for_cloudfront" {
  description = "Subdomain for CloudFront distribution, for example: cdn"
  type        = string
}


variable "frontend_hostname" {
  type        = string
  description = "Dashboard hostname for visits to the short domain root, without a scheme or path."

  validation {
    condition = (
      length(var.frontend_hostname) <= 253 &&
      can(regex("^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]{2,63}$", var.frontend_hostname)) &&
      var.frontend_hostname != lower(trimsuffix(local.cloudfront_alternate_domain_name, "."))
    )
    error_message = "Use a lowercase DNS hostname distinct from the short domain."
  }
}

variable "api_gateway_origins" {
  description = "List of API Gateway domain names and their corresponding path patterns"
  type = list(object({
    domain_name  = string
    path_pattern = string
  }))
}

variable "short_urls_dynamodb_table_name" {
  description = "DynamoDB table name for short URLs"
  type        = string
}

variable "cloudfront_no_cache_cache_policy_id" {
  description = "CloudFront cache policy ID for the no-cache behavior. Since we already created a no-cache policy in the AWS Educate TPET project, we can simply reuse it."
  type        = string
}

variable "kinesis_firehose_timeout_ms" {
  description = "Timeout in milliseconds for Kinesis Firehose operations"
  type        = string
}
