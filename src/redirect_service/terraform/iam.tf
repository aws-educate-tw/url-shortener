resource "aws_iam_role" "firehose_role" {
  name = "${var.environment}-${var.service_underscore}-firehose-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "firehose.amazonaws.com"
        }
      }
    ]
  })
}


resource "aws_iam_role_policy" "firehose_s3_policy" {
  name = "${var.environment}-${var.service_underscore}-firehose-s3-policy"
  role = aws_iam_role.firehose_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:AbortMultipartUpload",
          "s3:GetBucketLocation",
          "s3:GetObject",
          "s3:ListBucket",
          "s3:ListBucketMultipartUploads",
          "s3:PutObject"
        ]
        Resource = [
          module.analytics_bucket.s3_bucket_arn,
          "${module.analytics_bucket.s3_bucket_arn}/*"
        ]
      }
    ]
  })
}


resource "aws_iam_role_policy" "firehose_glue_policy" {
  name = "${var.environment}-${var.service_underscore}-firehose-glue-policy"
  role = aws_iam_role.firehose_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "glue:GetTable",
          "glue:GetTableVersion",
          "glue:GetTableVersions",
          "glue:GetDatabase"
        ]
        Resource = [
          "arn:aws:glue:${var.aws_region}:${data.aws_caller_identity.this.account_id}:catalog",
          "arn:aws:glue:${var.aws_region}:${data.aws_caller_identity.this.account_id}:database/*",
          "arn:aws:glue:${var.aws_region}:${data.aws_caller_identity.this.account_id}:table/*"
        ]
      }
    ]
  })
}
