locals {
  # Construct the CloudFront alternate domain name based on whether a subdomain is provided, Production env uses root domain
  cloudfront_alternate_domain_name = var.subdomain_for_cloudfront != "" ? "${var.subdomain_for_cloudfront}.${var.domain_name}" : var.domain_name
}


module "cloudfront" {
  source  = "terraform-aws-modules/cloudfront/aws"
  version = "6.0.2"

  aliases = [local.cloudfront_alternate_domain_name]

  comment             = "CloudFront distribution for ${var.environment} AWS Educate URL Shortener frontend (admin page)"
  enabled             = true
  is_ipv6_enabled     = true
  price_class         = "PriceClass_200"
  retain_on_delete    = false
  wait_for_deployment = false
  default_root_object = "index.html"

  origin_access_control = {
    session = {
      name             = "${var.environment}-shortener-session"
      description      = "Dashboard session function"
      origin_type      = "lambda"
      signing_behavior = "always"
      signing_protocol = "sigv4"
    }
    s3_oac = {
      description      = "CloudFront access to S3"
      origin_type      = "s3"
      signing_behavior = "always"
      signing_protocol = "sigv4"
    }
  }

  logging_config = {
    bucket          = module.log_bucket.s3_bucket_bucket_domain_name
    prefix          = "cloudfront"
    include_cookies = false
  }

  origin = {
    session = {
      domain_name               = split("/", module.session.lambda_function_url)[2]
      origin_access_control_key = "session"
      connection_attempts       = 1
      custom_origin_config = {
        http_port              = 80
        https_port             = 443
        origin_protocol_policy = "https-only"
        origin_read_timeout    = 32
      }
    }
    frontend_s3 = {
      domain_name               = module.frontend_bucket.s3_bucket_bucket_regional_domain_name
      origin_access_control_key = "s3_oac" # key in `origin_access_control`
    }
  }


  default_cache_behavior = {
    target_origin_id         = "frontend_s3"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    query_string             = true
    cache_policy_id          = "658327ea-f89d-4fab-a63d-7e88639e58f6" # Managed CachingOptimized, https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html#managed-cache-caching-optimized
    origin_request_policy_id = "88a5eaf4-2fd4-4709-b370-b4c650ea3fcf" # Managed-CORS-S3Origin, https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-origin-request-policies.html#managed-origin-request-policy-cors-s3
    use_forwarded_values     = false
  }

  ordered_cache_behavior = [
    {
      path_pattern               = "/api/*"
      target_origin_id           = "session"
      viewer_protocol_policy     = "https-only"
      allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
      cached_methods             = ["GET", "HEAD"]
      cache_policy_name          = "Managed-CachingDisabled"
      origin_request_policy_name = "Managed-AllViewerExceptHostHeader"
    },
    {
      path_pattern             = "/*"
      function_association     = { viewer-request = { function_key = "spa" } }
      target_origin_id         = "frontend_s3"
      viewer_protocol_policy   = "redirect-to-https"
      allowed_methods          = ["GET", "HEAD", "OPTIONS"]
      cached_methods           = ["GET", "HEAD"]
      compress                 = true
      query_string             = true
      cache_policy_id          = "658327ea-f89d-4fab-a63d-7e88639e58f6" # Managed CachingOptimized, https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html#managed-cache-caching-optimized
      origin_request_policy_id = "88a5eaf4-2fd4-4709-b370-b4c650ea3fcf" # Managed-CORS-S3Origin, https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-origin-request-policies.html#managed-origin-request-policy-cors-s3
      use_forwarded_values     = false
    }
  ]

  viewer_certificate = {
    acm_certificate_arn = module.redirect_service_cloudfront_cert.acm_certificate_arn
    ssl_support_method  = "sni-only"
  }

  # Only static navigation falls back to the SPA. API errors must keep their status.
  cloudfront_functions = {
    spa = {
      name    = "${var.environment}-shortener-spa"
      publish = true
      code    = <<-JS
        function handler(event) {
          const request = event.request;
          if (!request.uri.split('/').pop().includes('.')) request.uri = '/index.html';
          return request;
        }
      JS
    }
  }
}
