provider "aws" {
  region = var.aws_region
  default_tags {
    tags = {
      "Terraform"   = "true",
      "Environment" = var.environment,
      "Project"     = "URL Shortener"
      "Repository"  = "aws-educate-tw/url-shortener"
      "Service"     = var.service_underscore
    }
  }
}

provider "aws" {
  alias  = "us-east-1"
  region = "us-east-1"
}
