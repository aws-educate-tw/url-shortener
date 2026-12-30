data "archive_file" "delivery" {
  type        = "zip"
  output_path = "${path.module}/.terraform/delivery.zip"
  source {
    content  = file("${path.module}/../service.py")
    filename = "service.py"
  }
  source {
    content  = file("${path.module}/../reviewer.py")
    filename = "reviewer.py"
  }
  source {
    content  = file("${path.module}/../rules.py")
    filename = "rules.py"
  }
}

resource "aws_lambda_function" "delivery" {
  function_name                  = local.name
  role                           = aws_iam_role.delivery.arn
  runtime                        = "python3.13"
  architectures                  = ["arm64"]
  handler                        = "service.handler"
  filename                       = data.archive_file.delivery.output_path
  source_code_hash               = data.archive_file.delivery.output_base64sha256
  timeout                        = 160
  memory_size                    = 256
  reserved_concurrent_executions = 3
  environment {
    variables = {
      MODEL        = var.model
      BUCKET       = var.bucket
      SITE         = var.site
      SLACK_SECRET = data.aws_secretsmanager_secret.slack.arn
      TEAM         = var.team
      BOT          = var.bot
      CHANNEL      = var.channel
      THREAD       = var.thread
      PREFIX       = "/${local.name}/status"
      REPOSITORY   = var.repository
    }
  }
  depends_on = [aws_iam_role_policy.delivery]
}
