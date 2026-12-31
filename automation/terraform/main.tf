terraform {
  required_version = ">= 1.13.0, < 2.0.0"
  backend "s3" {}
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "= 6.73.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.7"
    }
  }
}

provider "aws" {
  region              = var.region
  allowed_account_ids = [var.account_id]
  default_tags {
    tags = {
      Project     = "URL Shortener"
      Service     = "pr_delivery"
      Environment = var.environment
      Repository  = var.repository
      ManagedBy   = "terraform"
    }
  }
}

locals {
  name     = "url-delivery-${var.environment}"
  function = "arn:aws:lambda:${var.region}:${var.account_id}:function:${local.name}"
}

variable "account_id" { type = string }
variable "region" { type = string }
variable "environment" { type = string }
variable "bucket" { type = string }
variable "repository" { type = string }
variable "repository_id" { type = string }
variable "site" { type = string }
variable "slack_secret" { type = string }
variable "team" { type = string }
variable "bot" { type = string }
variable "channel" { type = string }
variable "thread" { type = string }
variable "model" {
  type = string
  validation {
    condition     = var.model == "jp.anthropic.claude-opus-5-5"
    error_message = "The shared reviewer requires Claude Opus 5.5 in Japan."
  }
}
variable "existing_oidc_arn" {
  type    = string
  default = ""
}

output "review_role" { value = aws_iam_role.actions.arn }
output "function_name" { value = aws_lambda_function.delivery.function_name }
