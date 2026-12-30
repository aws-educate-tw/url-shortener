import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from check_public import rejected, scan
from lint_git import BRANCH, SUBJECT, lint
from lint_terraform import violations


class PolicyTests(unittest.TestCase):
    def test_existing_patterns(self):
        self.assertEqual(list(violations("""
            resource "aws_lambda_function" "redirect" { reserved_concurrent_executions = 2 }
            resource "aws_dynamodb_table" "links" { billing_mode = "PAY_PER_REQUEST" }
            # resource "aws_instance" "just_a_comment" {}
        """)), [])
        self.assertTrue(BRANCH.fullmatch("feature/1-campaign"))
        self.assertTrue(SUBJECT.fullmatch("fix(links): preserve fragments (#1)"))
        self.assertFalse(BRANCH.fullmatch("codex/1-new-task"))
        self.assertFalse(BRANCH.fullmatch("feature/TEAM-1-campaign"))
        self.assertFalse(BRANCH.fullmatch("feature/0-campaign"))
        self.assertFalse(SUBJECT.fullmatch("misc(links): ship (#1)"))

    def test_reject_fixed_or_unreviewed_capacity(self):
        for kind in ("aws_instance", "aws_nat_gateway", "aws_lambda_provisioned_concurrency_config",
                     "aws_db_instance", "aws_ecs_service"):
            with self.subTest(kind=kind):
                self.assertTrue(list(violations(f'resource "{kind}" "invalid" {{}}')))
        for mode in ("", 'billing_mode = "PROVISIONED"', "billing_mode = var.mode"):
            self.assertTrue(list(violations('resource "aws_dynamodb_table" "links" {' + mode + '}')))
        for config in ('source = "./unknown"', '''
            source = "terraform-aws-modules/lambda/aws"
            version = "8.1.2"
            provisioned_concurrent_executions = 1
        ''', '''
            source = "terraform-aws-modules/s3-bucket/aws"
            version = "5.9.1"
            block_public_policy = false
        '''):
            self.assertTrue(list(violations('module "example" {\n' + config + '\n}')))

    def test_public_examples_are_still_scanned(self):
        for name in (".env", "prod.tfvars.json", "terraform.tfstate.backup", "data.key", "prod.tfbackend"):
            self.assertTrue(rejected(name, b""))
        for name in (".env.example", "env.tfvars.example", "env.tfbackend.example"):
            self.assertFalse(rejected(name, b"region = \"example\""))
            self.assertTrue(rejected(name, b"client_secret=" + b"x" * 30))

    def test_files_removed_in_a_later_commit_are_checked(self):
        with tempfile.TemporaryDirectory() as tmp:
            previous = Path.cwd()
            os.chdir(tmp)
            try:
                def git(*args):
                    subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=test@example.org",
                                    "-c", "commit.gpgsign=false", *args], check=True, capture_output=True)

                git("init", "-q")
                git("commit", "--allow-empty", "-m", "test(policy): create baseline (#1)")
                Path("example.tfvars").write_text("# synthetic fixture")
                git("add", "example.tfvars")
                git("commit", "-m", "test(policy): add fixture (#1)")
                Path("example.tfvars").unlink()
                git("commit", "-am", "test(policy): remove fixture (#1)")
                self.assertFalse(lint("test/1-policy", "HEAD~2..HEAD"))
                self.assertTrue(lint("test/2-policy", "HEAD~2..HEAD"))
                self.assertEqual([name for _, name in scan("HEAD~2..HEAD")], ["example.tfvars"])
            finally:
                os.chdir(previous)
