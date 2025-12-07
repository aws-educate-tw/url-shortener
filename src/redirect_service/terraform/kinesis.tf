resource "aws_kinesis_firehose_delivery_stream" "analytics_stream" {
  name        = "${var.environment}-${var.service_underscore}-analytics-stream"
  destination = "extended_s3"

  extended_s3_configuration {
    role_arn   = aws_iam_role.firehose_role.arn
    bucket_arn = module.analytics_bucket.s3_bucket_arn

    # Buffer settings
    buffering_size     = 64
    buffering_interval = 300

    # Compression
    compression_format = "GZIP"

    # Partitioning
    dynamic_partitioning_configuration {
      enabled = "true"
    }

    prefix              = "analytics/domain=!{partitionKeyFromQuery:domain}/year=!{timestamp:yyyy}/month=!{timestamp:MM}/day=!{timestamp:dd}/hour=!{timestamp:HH}/"
    error_output_prefix = "analytics_errors/year=!{timestamp:yyyy}/month=!{timestamp:MM}/day=!{timestamp:dd}/hour=!{timestamp:HH}/!{firehose:error-output-type}/"

    processing_configuration {
      enabled = "true"

      processors {
        type = "MetadataExtraction"
        parameters {
          parameter_name  = "MetadataExtractionQuery"
          parameter_value = "{domain: .domain}"
        }
        parameters {
          parameter_name  = "JsonParsingEngine"
          parameter_value = "JQ-1.6"
        }
      }
    }
  }
}
