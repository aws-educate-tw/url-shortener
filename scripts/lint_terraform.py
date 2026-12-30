"""Check the repository's Terraform without initializing providers or reading state."""
from pathlib import Path
import subprocess
import sys

import hcl2


# A new service needs an explicit review of its idle costs and access model.
RESOURCES = {
    "aws_cloudwatch_event_rule", "aws_cloudwatch_event_target", "aws_cloudwatch_log_group",
    "aws_dynamodb_table", "aws_glue_catalog_database", "aws_glue_catalog_table",
    "aws_iam_openid_connect_provider", "aws_iam_role", "aws_iam_role_policy",
    "aws_kinesis_firehose_delivery_stream", "aws_lambda_function", "aws_lambda_permission",
    "aws_route53_record", "random_string",
}
MODULES = {
    "terraform-aws-modules/acm/aws",
    "terraform-aws-modules/apigateway-v2/aws",
    "terraform-aws-modules/cloudfront/aws",
    "terraform-aws-modules/lambda/aws",
    "terraform-aws-modules/lambda/aws//modules/docker-build",
    "terraform-aws-modules/s3-bucket/aws",
}
TAGS = {"Project", "Service", "Repository", "Environment", "ManagedBy"}
OPTIONS = hcl2.SerializationOptions(with_comments=False, explicit_blocks=False, strip_string_quotes=True)


def violations(text):
    config = hcl2.loads(text, serialization_options=OPTIONS)
    for block in config.get("resource", []):
        for kind, instances in block.items():
            for name, attrs in instances.items():
                if kind not in RESOURCES:
                    yield f"{kind}.{name} is outside the reviewed serverless inventory"
                if kind == "aws_dynamodb_table" and attrs.get("billing_mode") != "PAY_PER_REQUEST":
                    yield f"{kind}.{name} requires explicit PAY_PER_REQUEST billing"

    for block in config.get("module", []):
        for name, attrs in block.items():
            source = attrs.get("source")
            if source not in MODULES or not attrs.get("version"):
                yield f"module.{name} requires a reviewed source and a version constraint"
            if source == "terraform-aws-modules/lambda/aws":
                if attrs.get("provisioned_concurrent_executions", -1) not in (-1, 0):
                    yield f"module.{name} must not provision idle Lambda capacity"
            if source == "terraform-aws-modules/s3-bucket/aws":
                flags = ("attach_public_policy", "block_public_acls", "block_public_policy",
                         "ignore_public_acls", "restrict_public_buckets")
                if attrs.get("acl") not in (None, "private") or any(attrs.get(k, True) is not True for k in flags):
                    yield f"module.{name} must keep S3 public access blocked"

    for block in config.get("provider", []):
        aws = block.get("aws")
        if aws is not None and "alias" not in aws:
            tags = aws.get("default_tags", [{}])[0].get("tags", {})
            if not TAGS.issubset(tags) or tags.get("ManagedBy") != "terraform":
                yield "the default AWS provider requires all five tags and ManagedBy=terraform"


def main():
    failed = False
    files = subprocess.check_output(["git", "ls-files", "-z", "*.tf", "*.tf.json"]).decode().split("\0")
    for name in filter(None, files):
        path = Path(name)
        if path.is_symlink() or name.endswith(".tf.json"):
            print(f"{name} requires a regular .tf file for policy review")
            failed = True
            continue
        for reason in violations(path.read_text()):
            print(f"{name} {reason}")
            failed = True
    return failed


if __name__ == "__main__":
    sys.exit(main())
