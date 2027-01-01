variable "session_upstreams" {
  description = "Fixed HTTPS base URLs for the identity and link APIs, including any stage prefix."
  type        = object({ auth = string, links = string })
  validation {
    condition     = alltrue([for url in var.session_upstreams : can(regex("^https://[a-zA-Z0-9.-]+(/[a-zA-Z0-9_-]+)*$", url))])
    error_message = "Supply HTTPS service URLs with no trailing slash, credentials, query or fragment."
  }
}

module "session" {
  source  = "terraform-aws-modules/lambda/aws"
  version = "8.1.2"

  function_name                     = "${var.environment}-shortener-session"
  runtime                           = "nodejs24.x"
  handler                           = "index.handler"
  architectures                     = ["arm64"]
  source_path                       = "${path.module}/../session"
  timeout                           = 30
  cloudwatch_logs_retention_in_days = 7
  create_lambda_function_url        = true
  authorization_type                = "AWS_IAM"
  environment_variables = {
    APP_ORIGIN = "https://${local.cloudfront_alternate_domain_name}"
    AUTH_API   = var.session_upstreams.auth
    LINKS_API  = var.session_upstreams.links
  }
}

resource "aws_lambda_permission" "session_url" {
  function_name          = module.session.lambda_function_name
  action                 = "lambda:InvokeFunctionUrl"
  function_url_auth_type = "AWS_IAM"
  principal              = "cloudfront.amazonaws.com"
  source_arn             = module.cloudfront.cloudfront_distribution_arn
}

resource "aws_lambda_permission" "session_invoke" {
  function_name            = module.session.lambda_function_name
  action                   = "lambda:InvokeFunction"
  invoked_via_function_url = true
  principal                = "cloudfront.amazonaws.com"
  source_arn               = module.cloudfront.cloudfront_distribution_arn
}
