# Find a certificate that is issued
# data "aws_acm_certificate" "issued_api_tpet_cert" {
#   domain   = "api.tpet.${var.domain_name}"
#   statuses = ["ISSUED"]
# }


module "redirect_service_cloudfront_cert" {
  source  = "terraform-aws-modules/acm/aws"
  version = "~> 6.1.1"

  providers = {
    aws = aws.us-east-1
  } # ACM cert must be in us-east-1 for CloudFront

  domain_name       = var.domain_name
  zone_id           = data.aws_route53_zone.this.zone_id
  validation_method = "DNS"

  subject_alternative_names = [
    "${var.domain_name}",
    "*.${var.domain_name}"
  ]

  wait_for_validation = true
}
