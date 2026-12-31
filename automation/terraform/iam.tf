# Select an existing provider if the account has already registered GitHub.
resource "aws_iam_openid_connect_provider" "github" {
  count          = var.existing_oidc_arn == "" ? 1 : 0
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "actions" {
  name = "${local.name}-actions"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = "sts:AssumeRoleWithWebIdentity"
      Principal = {
        Federated = var.existing_oidc_arn != "" ? var.existing_oidc_arn : aws_iam_openid_connect_provider.github[0].arn
      }
      Condition = {
        StringEquals = {
          "token.actions.githubusercontent.com:aud" = "sts.amazonaws.com"
          "token.actions.githubusercontent.com:sub" = "repository_id:${var.repository_id}:workflow_ref:${var.repository}/.github/workflows/review.yml@refs/heads/main:event_name:workflow_run"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "invoke" {
  name = "invoke-review"
  role = aws_iam_role.actions.id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "lambda:InvokeFunction", Resource = local.function }]
  })
}

resource "aws_iam_role" "delivery" {
  name = local.name
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

data "aws_secretsmanager_secret" "slack" {
  name = var.slack_secret
}

data "aws_bedrock_inference_profile" "review" {
  inference_profile_id = var.model
  lifecycle {
    postcondition {
      condition     = alltrue([for m in self.models : can(regex("^arn:aws:bedrock:ap-northeast-[13]::", m.model_arn))])
      error_message = "Review inference targets must stay in Tokyo or Osaka."
    }
  }
}

resource "aws_iam_role_policy" "delivery" {
  name = "review-and-publish-catalog"
  role = aws_iam_role.delivery.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.delivery.arn}:*"
      },
      {
        Effect   = "Allow"
        Action   = "bedrock:InvokeModel"
        Resource = concat([data.aws_bedrock_inference_profile.review.inference_profile_arn], [for m in data.aws_bedrock_inference_profile.review.models : m.model_arn])
      },
      {
        Effect   = "Allow"
        Action   = "secretsmanager:GetSecretValue"
        Resource = data.aws_secretsmanager_secret.slack.arn
      },
      {
        Effect   = "Allow"
        Action   = ["ssm:GetParameter", "ssm:PutParameter"]
        Resource = "arn:aws:ssm:${var.region}:${var.account_id}:parameter/${local.name}/status/*"
      },
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject"]
        Resource = "arn:aws:s3:::${var.bucket}/campaigns/presets.json"
      }
    ]
  })
}
