resource "aws_cloudwatch_log_group" "delivery" {
  name              = "/aws/lambda/${local.name}"
  retention_in_days = 14
}

resource "aws_cloudwatch_event_rule" "check" {
  name                = "${local.name}-check"
  schedule_expression = "rate(1 hour)"
}

resource "aws_cloudwatch_event_target" "check" {
  rule = aws_cloudwatch_event_rule.check.name
  arn  = aws_lambda_function.delivery.arn
}

resource "aws_lambda_permission" "check" {
  function_name = aws_lambda_function.delivery.function_name
  action        = "lambda:InvokeFunction"
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.check.arn
}
