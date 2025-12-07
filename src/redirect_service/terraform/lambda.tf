data "aws_ecr_authorization_token" "token" {
}

data "aws_caller_identity" "this" {}

resource "random_string" "this" {
  length  = 4
  special = false
  lower   = true
  upper   = false
}

locals {
  source_path                                      = "${path.module}/.."
  hello_world_go_function_name_and_ecr_repo_name   = "${var.environment}-${var.service_underscore}-hello_world_go-${random_string.this.result}"
  redirect_handler_function_name_and_ecr_repo_name = "${var.environment}-${var.service_underscore}-redirect_handler-${random_string.this.result}"
  path_include                                     = ["**"]
  path_exclude                                     = ["**/__pycache__/**"]
  files_include                                    = setunion([for f in local.path_include : fileset(local.source_path, f)]...)
  files_exclude                                    = setunion([for f in local.path_exclude : fileset(local.source_path, f)]...)
  files                                            = sort(setsubtract(local.files_include, local.files_exclude))
  dir_sha                                          = sha1(join("", [for f in local.files : filesha1("${local.source_path}/${f}")]))
}

provider "docker" {
  registry_auth {
    address  = format("%v.dkr.ecr.%v.amazonaws.com", data.aws_caller_identity.this.account_id, var.aws_region)
    username = data.aws_ecr_authorization_token.token.user_name
    password = data.aws_ecr_authorization_token.token.password
  }
}



####################################
####################################
####################################
# GET /{code} ######################
####################################
####################################
####################################

module "redirect_handler_lambda" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name  = local.redirect_handler_function_name_and_ecr_repo_name                   # Remember to change
  description    = "URL Shortener ${var.service_hyphen} in ${var.environment}: GET /{code}" # Remember to change
  create_package = false
  timeout        = 30

  ##################
  # Container Image
  ##################
  package_type  = "Image"
  architectures = [var.lambda_architecture]
  image_uri     = module.redirect_handler_docker_image.image_uri # Remember to change

  publish = true # Whether to publish creation/change as new Lambda Function Version.


  environment_variables = {
    "ENVIRONMENT"          = var.environment
    "SERVICE"              = var.service_underscore
    "DYNAMODB_TABLE_NAME"  = var.short_urls_dynamodb_table_name
    "DOMAIN_NAME"          = var.domain_name
    "FIREHOSE_STREAM_NAME" = aws_kinesis_firehose_delivery_stream.analytics_stream.name
    "FIREHOSE_TIMEOUT_MS"  = var.kinesis_firehose_timeout_ms
  }

  allowed_triggers = {
    AllowExecutionFromAPIGateway = {
      service    = "apigateway"
      source_arn = "${module.api_gateway.api_execution_arn}/*/*"
    }
  }

  tags = {
    "Terraform"   = "true",
    "Environment" = var.environment,
    "Service"     = var.service_underscore
    "Prewarm"     = "false"
  }
  ######################
  # Additional policies
  ######################

  attach_policy_statements = true
  policy_statements = {
    dynamodb_crud = {
      effect = "Allow",
      actions = [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:ConditionCheckItem"
      ],
      resources = [
        "arn:aws:dynamodb:${var.aws_region}:${data.aws_caller_identity.this.account_id}:table/${var.short_urls_dynamodb_table_name}",
        "arn:aws:dynamodb:${var.aws_region}:${data.aws_caller_identity.this.account_id}:table/${var.short_urls_dynamodb_table_name}/index/*"
      ]
    },
    firehose_put = {
      effect = "Allow",
      actions = [
        "firehose:PutRecord",
        "firehose:PutRecordBatch"
      ],
      resources = [
        aws_kinesis_firehose_delivery_stream.analytics_stream.arn
      ]
    }
  }
}

module "redirect_handler_docker_image" {
  source  = "terraform-aws-modules/lambda/aws//modules/docker-build"
  version = "8.1.2"

  create_ecr_repo      = true
  keep_remotely        = true
  use_image_tag        = false
  image_tag_mutability = "MUTABLE"
  ecr_repo             = local.redirect_handler_function_name_and_ecr_repo_name # Remember to change
  ecr_repo_lifecycle_policy = jsonencode({
    "rules" : [
      {
        "rulePriority" : 1,
        "description" : "Keep only the last 3 images",
        "selection" : {
          "tagStatus" : "any",
          "countType" : "imageCountMoreThan",
          "countNumber" : 3
        },
        "action" : {
          "type" : "expire"
        }
      }
    ]
  })

  # docker_file_path = "${local.source_path}/path/to/Dockerfile" # set `docker_file_path` If your Dockerfile is not in `source_path`
  source_path = "${local.source_path}/redirect_handler/" # Remember to change
  triggers = {
    dir_sha = local.dir_sha
  }
}
