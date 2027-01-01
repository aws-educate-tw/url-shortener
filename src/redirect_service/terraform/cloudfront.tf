locals {
  # Construct the CloudFront alternate domain name based on whether a subdomain is provided, Production env uses root domain
  cloudfront_alternate_domain_name = var.subdomain_for_cloudfront != "" ? "${var.subdomain_for_cloudfront}.${var.domain_name}" : var.domain_name
}


module "cloudfront" {
  source  = "terraform-aws-modules/cloudfront/aws"
  version = "5.2.0"

  aliases = [local.cloudfront_alternate_domain_name]

  comment             = "CloudFront distribution for ${var.environment} AWS Educate URL Shortener redirect service"
  enabled             = true
  is_ipv6_enabled     = true
  price_class         = "PriceClass_200"
  retain_on_delete    = false
  wait_for_deployment = false

  logging_config = {
    bucket = module.log_bucket.s3_bucket_bucket_domain_name
    prefix = "cloudfront"
  }

  origin = merge(
    {
      redirect_service_api_gateway = {
        domain_name = module.api_gateway.stage_domain_name
        origin_path = "/${var.environment}" # Same as API Gateway stage name
        custom_origin_config = {
          http_port              = 80
          https_port             = 443
          origin_protocol_policy = "https-only"
          origin_ssl_protocols   = ["TLSv1.2"]
        }
      }
    },
    {
      for o in var.api_gateway_origins : o.domain_name => {
        domain_name = o.domain_name
        custom_origin_config = {
          http_port              = 80
          https_port             = 443
          origin_protocol_policy = "https-only"
          origin_ssl_protocols   = ["TLSv1.2"]
        }
      }
    }
  )


  default_cache_behavior = {
    target_origin_id         = "redirect_service_api_gateway"
    viewer_protocol_policy   = "redirect-to-https"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = true
    query_string             = true
    cache_policy_id          = var.cloudfront_no_cache_cache_policy_id # Use no-cache policy
    origin_request_policy_id = "b689b0a8-53d0-40ab-baf2-68738e2966ac"
    use_forwarded_values     = false
  }

  ordered_cache_behavior = [
    {
      path_pattern             = "/*"
      target_origin_id         = "redirect_service_api_gateway"
      viewer_protocol_policy   = "redirect-to-https"
      allowed_methods          = ["GET", "HEAD", "OPTIONS"]
      cached_methods           = ["GET", "HEAD"]
      compress                 = true
      query_string             = true
      cache_policy_id          = var.cloudfront_no_cache_cache_policy_id
      origin_request_policy_id = "b689b0a8-53d0-40ab-baf2-68738e2966ac"
      use_forwarded_values     = false

      function_association = {
        # Valid keys: viewer-request, viewer-response

        # Dynamic reference to module-managed function by key/name
        # use module-managed functions instead:
        viewer-request = {
          function_key = "copy-viewer-headers"
        }
      }
    }
  ]

  viewer_certificate = {
    acm_certificate_arn = module.redirect_service_cloudfront_cert.acm_certificate_arn
    ssl_support_method  = "sni-only"
  }


  # CloudFront Functions - module managed
  create_cloudfront_function = true
  cloudfront_functions = {
    copy-viewer-headers = {
      runtime = "cloudfront-js-2.0"
      comment = "Redirect root visits and preserve viewer headers for short codes"
      code = templatefile("${path.module}/cloudfront_functions/copy_viewer_headers.js", {
        frontend_hostname = var.frontend_hostname
      })
      publish = true
    }
    # Example with KeyValueStore association (uncomment and provide actual KV store ARN)
    # kvstore-redirect = {
    #   runtime = "cloudfront-js-2.0"
    #   comment = "Function using CloudFront KeyValueStore for dynamic redirects"
    #   code    = file("./cloudfront_functions/kvstore-redirect.js")
    #   publish = true
    #   key_value_store_associations = [
    #     "your-key-value-store-arn"
    #   ]
    # }
  }

}

####  Since we already created a no-cache policy in the AWS Educate TPET project, we can simply reuse it. #####

# resource "aws_cloudfront_cache_policy" "no_cache_policy" {
#   name        = "no-cache-policy"
#   comment     = "No cache policy for authenticated requests"
#   default_ttl = 0
#   max_ttl     = 0
#   min_ttl     = 0

#   parameters_in_cache_key_and_forwarded_to_origin {
#     cookies_config {
#       cookie_behavior = "none" # Do not include cookies in the cache key
#     }
#     headers_config {
#       header_behavior = "none" # Do not include headers in the cache key
#     }
#     query_strings_config {
#       query_string_behavior = "none" # Do not include query strings in the cache key
#     }
#   }
# }
