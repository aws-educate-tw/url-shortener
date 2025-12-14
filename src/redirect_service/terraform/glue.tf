resource "aws_glue_catalog_database" "url_shortener_redirect_analytics_database" {
  name = "${var.environment}_url_shortener_${var.service_underscore}_analytics_db"
}

resource "aws_glue_catalog_table" "url_shortener_redirect_analytics_table" {
  name          = "redirect_analytics"
  database_name = aws_glue_catalog_database.url_shortener_redirect_analytics_database.name
  table_type    = "EXTERNAL_TABLE"

  parameters = {
    EXTERNAL              = "TRUE"
    "parquet.compression" = "SNAPPY"
  }

  storage_descriptor {
    location      = "s3://${module.analytics_bucket.s3_bucket_id}/analytics/"
    input_format  = "org.apache.hadoop.hive.ql.io.parquet.MapredParquetInputFormat"
    output_format = "org.apache.hadoop.hive.ql.io.parquet.MapredParquetOutputFormat"

    ser_de_info {
      name                  = "redirect_analytics"
      serialization_library = "org.apache.hadoop.hive.ql.io.parquet.serde.ParquetHiveSerDe"
      parameters = {
        "serialization.format" = 1
      }
    }

    columns {
      name = "timestamp"
      type = "string"
    }

    columns {
      name = "domain"
      type = "string"
    }

    columns {
      name = "short_code"
      type = "string"
    }

    columns {
      name = "long_url"
      type = "string"
    }

    columns {
      name = "ip"
      type = "string"
    }

    columns {
      name = "country"
      type = "string"
    }

    columns {
      name = "city"
      type = "string"
    }

    columns {
      name = "user_agent"
      type = "string"
    }

    columns {
      name = "referer"
      type = "string"
    }

    columns {
      name = "request_id"
      type = "string"
    }

    columns {
      name = "device_type"
      type = "string"
    }
  }
}
