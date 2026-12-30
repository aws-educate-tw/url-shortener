# Non-deployable negative fixture for the CI policy check. Remove before merging.
resource "aws_dynamodb_table" "policy_rejection" {
  billing_mode = "PROVISIONED"
}
