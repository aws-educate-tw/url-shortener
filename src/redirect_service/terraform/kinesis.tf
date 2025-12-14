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
    # You must set CompressionFormat in ExtendedS3DestinationConfiguration or in ExtendedS3DestinationUpdate to UNCOMPRESSED.
    # The default value for CompressionFormat is UNCOMPRESSED. Therefore, you can also leave it unspecified in ExtendedS3DestinationConfiguration.
    # The data still gets compressed as part of the serialization process, using Snappy compression by default.
    # Ref: https://docs.aws.amazon.com/firehose/latest/dev/enable-record-format-conversion.html?utm_source=chatgpt.com#record-format-conversion-using-api
    compression_format = "UNCOMPRESSED"

    # Convert input data format from JSON to Parquet
    # If you want Amazon Data Firehose to convert the format of your input data from JSON to Parquet or ORC,
    # specify the optional DataFormatConversionConfiguration element in ExtendedS3DestinationConfiguration or in ExtendedS3DestinationUpdate.
    # Ref: https://docs.aws.amazon.com/firehose/latest/dev/enable-record-format-conversion.html?utm_source=chatgpt.com#record-format-conversion-using-api
    data_format_conversion_configuration {
      enabled = true
      input_format_configuration {
        deserializer {
          open_x_json_ser_de {
            case_insensitive                         = "true"
            convert_dots_in_json_keys_to_underscores = "true" # if the JSON contains a key whose name is "a.b", you can define the column name to be "a_b" when using this option.
          }
        }
      }

      output_format_configuration {
        serializer {
          parquet_ser_de {
            compression = "SNAPPY"
          }
        }
      }

      schema_configuration {
        database_name = aws_glue_catalog_table.url_shortener_redirect_analytics_table.database_name
        table_name    = aws_glue_catalog_table.url_shortener_redirect_analytics_table.name
        role_arn      = aws_iam_role.firehose_role.arn # The role that Kinesis Data Firehose can use to access AWS Glue
      }
    }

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
