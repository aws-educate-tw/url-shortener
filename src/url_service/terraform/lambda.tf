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
  create_short_url_function_name_and_ecr_repo_name = "${var.environment}-${var.service_underscore}-create_short_url-${random_string.this.result}"
  get_short_url_function_name_and_ecr_repo_name    = "${var.environment}-${var.service_underscore}-get_short_url-${random_string.this.result}"
  list_short_urls_function_name_and_ecr_repo_name  = "${var.environment}-${var.service_underscore}-list_short_urls-${random_string.this.result}"
  update_short_url_function_name_and_ecr_repo_name = "${var.environment}-${var.service_underscore}-update_short_url-${random_string.this.result}"
  delete_short_url_function_name_and_ecr_repo_name = "${var.environment}-${var.service_underscore}-delete_short_url-${random_string.this.result}"
  query_analytics_function_name_and_ecr_repo_name  = "${var.environment}-${var.service_underscore}-query_analytics-${random_string.this.result}"
  redirect_service_analytics_s3_bucket_name        = "${var.environment}-${var.redirect_service_analytics_s3_bucket_name}"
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
# GET /hello-world-go ##############
####################################
####################################
####################################

module "hello_world_go_lambda" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name  = local.hello_world_go_function_name_and_ecr_repo_name                             # Remember to change
  description    = "URL Shortener ${var.service_hyphen} in ${var.environment}: GET /hello-world-go" # Remember to change
  create_package = false
  timeout        = 30

  ##################
  # Container Image
  ##################
  package_type  = "Image"
  architectures = [var.lambda_architecture]
  image_uri     = module.hello_world_go_docker_image.image_uri # Remember to change

  publish = true # Whether to publish creation/change as new Lambda Function Version.


  environment_variables = {
    "ENVIRONMENT" = var.environment
    "SERVICE"     = var.service_underscore
    "BUCKET_NAME" = "${var.environment}-aws-educate-tpet-storage"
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
    "Prewarm"     = "true"
  }
  ######################
  # Additional policies
  ######################

  attach_policy_statements = true
  policy_statements = {

    s3_crud = {
      effect = "Allow",
      actions = [
        "s3:ListBucket",
        "s3:GetBucketLocation",
        "s3:CreateBucket",
        "s3:DeleteBucket",
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject",
        "s3:ListBucketMultipartUploads",
        "s3:ListMultipartUploadParts",
        "s3:AbortMultipartUpload"
      ],
      resources = [
        "arn:aws:s3:::${var.environment}-aws-educate-tpet-storage",
        "arn:aws:s3:::${var.environment}-aws-educate-tpet-storage/*"
      ]
    }
  }
}

module "hello_world_go_docker_image" {
  source  = "terraform-aws-modules/lambda/aws//modules/docker-build"
  version = "8.1.2"

  create_ecr_repo      = true
  keep_remotely        = true
  use_image_tag        = false
  image_tag_mutability = "MUTABLE"
  ecr_repo             = local.hello_world_go_function_name_and_ecr_repo_name # Remember to change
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
  source_path = "${local.source_path}/hello_world_go/" # Remember to change
  triggers = {
    dir_sha = local.dir_sha
  }

}


####################################
####################################
####################################
# POST /short-urls #################
####################################
####################################
####################################

module "create_short_url_lambda" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name  = local.create_short_url_function_name_and_ecr_repo_name                        # Remember to change
  description    = "URL Shortener ${var.service_hyphen} in ${var.environment}: POST /short-urls" # Remember to change
  create_package = false
  timeout        = 30

  ##################
  # Container Image
  ##################
  package_type  = "Image"
  architectures = [var.lambda_architecture]
  image_uri     = module.create_short_url_docker_image.image_uri # Remember to change

  publish = true # Whether to publish creation/change as new Lambda Function Version.


  environment_variables = {
    "ENVIRONMENT"         = var.environment
    "SERVICE"             = var.service_underscore
    "DYNAMODB_TABLE_NAME" = aws_dynamodb_table.short_urls.name
    "DOMAIN_NAME"         = var.domain_name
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
    "Prewarm"     = "true"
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
        aws_dynamodb_table.short_urls.arn
      ]
    }
  }
}

module "create_short_url_docker_image" {
  source  = "terraform-aws-modules/lambda/aws//modules/docker-build"
  version = "8.1.2"

  create_ecr_repo      = true
  keep_remotely        = true
  use_image_tag        = false
  image_tag_mutability = "MUTABLE"
  ecr_repo             = local.create_short_url_function_name_and_ecr_repo_name # Remember to change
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
  source_path = "${local.source_path}/create_short_url/" # Remember to change
  triggers = {
    dir_sha = local.dir_sha
  }
}


####################################
####################################
####################################
# GET /short-urls/{short_code} #####
####################################
####################################
####################################

module "get_short_url_lambda" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name  = local.get_short_url_function_name_and_ecr_repo_name                                       # Remember to change
  description    = "URL Shortener ${var.service_hyphen} in ${var.environment}: GET /short-urls/{short_code}" # Remember to change
  create_package = false
  timeout        = 30

  ##################
  # Container Image
  ##################
  package_type  = "Image"
  architectures = [var.lambda_architecture]
  image_uri     = module.get_short_url_docker_image.image_uri # Remember to change

  publish = true # Whether to publish creation/change as new Lambda Function Version.


  environment_variables = {
    "ENVIRONMENT"         = var.environment
    "SERVICE"             = var.service_underscore
    "DYNAMODB_TABLE_NAME" = aws_dynamodb_table.short_urls.name
    "DOMAIN_NAME"         = var.domain_name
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
    "Prewarm"     = "true"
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
        aws_dynamodb_table.short_urls.arn
      ]
    }
  }
}

module "get_short_url_docker_image" {
  source  = "terraform-aws-modules/lambda/aws//modules/docker-build"
  version = "8.1.2"

  create_ecr_repo      = true
  keep_remotely        = true
  use_image_tag        = false
  image_tag_mutability = "MUTABLE"
  ecr_repo             = local.get_short_url_function_name_and_ecr_repo_name # Remember to change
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
  source_path = "${local.source_path}/get_short_url/" # Remember to change
  triggers = {
    dir_sha = local.dir_sha
  }
}

####################################
####################################
####################################
# GET /short-urls ##################
####################################
####################################
####################################

module "list_short_urls_lambda" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name  = local.list_short_urls_function_name_and_ecr_repo_name                        # Remember to change
  description    = "URL Shortener ${var.service_hyphen} in ${var.environment}: GET /short-urls" # Remember to change
  create_package = false
  timeout        = 30

  ##################
  # Container Image
  ##################
  package_type  = "Image"
  architectures = [var.lambda_architecture]
  image_uri     = module.list_short_urls_docker_image.image_uri # Remember to change

  publish = true # Whether to publish creation/change as new Lambda Function Version.

  environment_variables = {
    "ENVIRONMENT"         = var.environment
    "SERVICE"             = var.service_underscore
    "DYNAMODB_TABLE_NAME" = aws_dynamodb_table.short_urls.name
    "DOMAIN_NAME"         = var.domain_name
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
    "Prewarm"     = "true"
  }
  ######################
  # Additional policies
  ######################

  attach_policy_statements = true
  policy_statements = {
    dynamodb_crud = {
      effect = "Allow",
      actions = [
        "dynamodb:Query",
        "dynamodb:Scan"
      ],
      resources = [
        "arn:aws:dynamodb:${var.aws_region}:${data.aws_caller_identity.this.account_id}:table/${aws_dynamodb_table.short_urls.name}",
        "arn:aws:dynamodb:${var.aws_region}:${data.aws_caller_identity.this.account_id}:table/${aws_dynamodb_table.short_urls.name}/index/*"
      ]
    }
  }
}

module "list_short_urls_docker_image" {
  source  = "terraform-aws-modules/lambda/aws//modules/docker-build"
  version = "8.1.2"

  create_ecr_repo      = true
  keep_remotely        = true
  use_image_tag        = false
  image_tag_mutability = "MUTABLE"
  ecr_repo             = local.list_short_urls_function_name_and_ecr_repo_name # Remember to change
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
  source_path = "${local.source_path}/list_short_urls/" # Remember to change
  triggers = {
    dir_sha = local.dir_sha
  }
}

####################################
####################################
####################################
# PATCH /short-urls/{short_code} ###
####################################
####################################
####################################

module "update_short_url_lambda" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name  = local.update_short_url_function_name_and_ecr_repo_name                                      # Remember to change
  description    = "URL Shortener ${var.service_hyphen} in ${var.environment}: PATCH /short-urls/{short_code}" # Remember to change
  create_package = false
  memory_size    = 512
  timeout        = 30

  ##################
  # Container Image
  ##################
  package_type  = "Image"
  architectures = [var.lambda_architecture]
  image_uri     = module.update_short_url_docker_image.image_uri # Remember to change

  publish = true # Whether to publish creation/change as new Lambda Function Version.

  environment_variables = {
    "ENVIRONMENT"         = var.environment
    "SERVICE"             = var.service_underscore
    "DYNAMODB_TABLE_NAME" = aws_dynamodb_table.short_urls.name
    "DOMAIN_NAME"         = var.domain_name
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
    "Prewarm"     = "true"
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
        aws_dynamodb_table.short_urls.arn
      ]
    }
  }
}

module "update_short_url_docker_image" {
  source  = "terraform-aws-modules/lambda/aws//modules/docker-build"
  version = "8.1.2"

  create_ecr_repo      = true
  keep_remotely        = true
  use_image_tag        = false
  image_tag_mutability = "MUTABLE"
  ecr_repo             = local.update_short_url_function_name_and_ecr_repo_name # Remember to change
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
  source_path = "${local.source_path}/update_short_url/" # Remember to change
  triggers = {
    dir_sha = local.dir_sha
  }
}

####################################
####################################
####################################
# POST /analytics/query ############
####################################
####################################
####################################

module "query_analytics_lambda" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name          = local.query_analytics_function_name_and_ecr_repo_name                              # Remember to change
  description            = "URL Shortener ${var.service_hyphen} in ${var.environment}: POST /analytics/query" # Remember to change
  create_package         = false
  memory_size            = 1024
  ephemeral_storage_size = 1024 # in MB
  timeout                = 60   # DuckDB queries might take longer

  ##################
  # Container Image
  ##################
  package_type  = "Image"
  architectures = [var.lambda_architecture]
  image_uri     = module.query_analytics_docker_image.image_uri # Remember to change

  publish = true # Whether to publish creation/change as new Lambda Function Version.

  environment_variables = {
    "ENVIRONMENT"           = var.environment
    "SERVICE"               = var.service_underscore
    "ANALYTICS_BUCKET_NAME" = local.redirect_service_analytics_s3_bucket_name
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
    "Prewarm"     = "true"
  }
  ######################
  # Additional policies
  ######################

  attach_policy_statements = true
  policy_statements = {
    s3_read = {
      effect = "Allow",
      actions = [
        "s3:ListBucket",
        "s3:GetObject",
        "s3:GetBucketLocation"
      ],
      resources = [
        "arn:aws:s3:::${local.redirect_service_analytics_s3_bucket_name}",
        "arn:aws:s3:::${local.redirect_service_analytics_s3_bucket_name}/*"
      ]
    }
  }
}

module "query_analytics_docker_image" {
  source  = "terraform-aws-modules/lambda/aws//modules/docker-build"
  version = "8.1.2"

  create_ecr_repo      = true
  keep_remotely        = true
  use_image_tag        = false
  image_tag_mutability = "MUTABLE"
  ecr_repo             = local.query_analytics_function_name_and_ecr_repo_name # Remember to change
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
  source_path = "${local.source_path}/query_analytics/" # Remember to change
  triggers = {
    dir_sha = local.dir_sha
  }
}

####################################
####################################
####################################
# DELETE /short-urls/{short_code} ##
####################################
####################################
####################################

module "delete_short_url_lambda" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name  = local.delete_short_url_function_name_and_ecr_repo_name                                       # Remember to change
  description    = "URL Shortener ${var.service_hyphen} in ${var.environment}: DELETE /short-urls/{short_code}" # Remember to change
  create_package = false
  memory_size    = 512
  timeout        = 30

  ##################
  # Container Image
  ##################
  package_type  = "Image"
  architectures = [var.lambda_architecture]
  image_uri     = module.delete_short_url_docker_image.image_uri # Remember to change

  publish = true # Whether to publish creation/change as new Lambda Function Version.

  environment_variables = {
    "ENVIRONMENT"         = var.environment
    "SERVICE"             = var.service_underscore
    "DYNAMODB_TABLE_NAME" = aws_dynamodb_table.short_urls.name
    "DOMAIN_NAME"         = var.domain_name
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
    "Prewarm"     = "true"
  }
  ######################
  # Additional policies
  ######################

  attach_policy_statements = true
  policy_statements = {
    dynamodb_crud = {
      effect = "Allow",
      actions = [
        "dynamodb:DeleteItem",
        "dynamodb:ConditionCheckItem"
      ],
      resources = [
        aws_dynamodb_table.short_urls.arn
      ]
    }
  }
}

module "delete_short_url_docker_image" {
  source  = "terraform-aws-modules/lambda/aws//modules/docker-build"
  version = "8.1.2"

  create_ecr_repo      = true
  keep_remotely        = true
  use_image_tag        = false
  image_tag_mutability = "MUTABLE"
  ecr_repo             = local.delete_short_url_function_name_and_ecr_repo_name # Remember to change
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
  source_path = "${local.source_path}/delete_short_url/" # Remember to change
  triggers = {
    dir_sha = local.dir_sha
  }
}
