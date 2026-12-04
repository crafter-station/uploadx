# Cost guard rails, scoped to resources tagged Project=uploadx so other
# projects in the account neither trip nor hide behind them.
#
# Budgets read billing data, which lags by hours: they are a backstop, not a
# real-time limit. The real limits are the CloudFront flat-rate plan (downloads)
# and the IP-restricted IAM policy (everything but uploads).

# Budgets can only filter on activated cost allocation tags.
resource "aws_ce_cost_allocation_tag" "project" {
  tag_key = "Project"
  status  = "Active"
}

resource "aws_budgets_budget" "uploadx" {
  name         = "uploadx-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "TagKeyValue"
    values = ["user:Project$uploadx"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 50
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = var.alert_emails
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = var.alert_emails
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = var.alert_emails
  }

  depends_on = [aws_ce_cost_allocation_tag.project]
}

# ── Kill switch ─────────────────────────────────────────────────────────────
# At kill_switch_usd of actual spend, Budgets attaches this deny policy to the
# dashboard's user. Every presigned URL it ever signed stops working at once,
# because S3 evaluates the signer's permissions on each request.
# To recover: fix the cause, then detach the policy (README.md, "Kill switch").

data "aws_iam_policy_document" "kill_switch" {
  statement {
    sid       = "DenyAllStorage"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.storage.arn, "${aws_s3_bucket.storage.arn}/*"]
  }
}

resource "aws_iam_policy" "kill_switch" {
  name        = "uploadx-kill-switch"
  path        = "/uploadx/"
  description = "Attached by AWS Budgets when uploadx spend passes the kill-switch threshold"
  policy      = data.aws_iam_policy_document.kill_switch.json
}

data "aws_iam_policy_document" "budgets_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["budgets.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [data.aws_caller_identity.current.account_id]
    }
  }
}

resource "aws_iam_role" "budget_action" {
  name               = "uploadx-budget-action"
  path               = "/uploadx/"
  assume_role_policy = data.aws_iam_policy_document.budgets_assume.json
}

# Budgets may attach exactly one policy, to exactly one user.
data "aws_iam_policy_document" "budget_action" {
  statement {
    actions   = ["iam:AttachUserPolicy", "iam:DetachUserPolicy"]
    resources = [aws_iam_user.dashboard.arn]
    condition {
      test     = "ArnEquals"
      variable = "iam:PolicyARN"
      values   = [aws_iam_policy.kill_switch.arn]
    }
  }
}

resource "aws_iam_role_policy" "budget_action" {
  name   = "attach-kill-switch"
  role   = aws_iam_role.budget_action.id
  policy = data.aws_iam_policy_document.budget_action.json
}

resource "aws_budgets_budget_action" "kill_switch" {
  budget_name        = aws_budgets_budget.uploadx.name
  action_type        = "APPLY_IAM_POLICY"
  approval_model     = "AUTOMATIC"
  notification_type  = "ACTUAL"
  execution_role_arn = aws_iam_role.budget_action.arn

  action_threshold {
    action_threshold_type  = "ABSOLUTE_VALUE"
    action_threshold_value = var.kill_switch_usd
  }

  definition {
    iam_action_definition {
      policy_arn = aws_iam_policy.kill_switch.arn
      users      = [aws_iam_user.dashboard.name]
    }
  }

  dynamic "subscriber" {
    for_each = var.alert_emails
    content {
      address           = subscriber.value
      subscription_type = "EMAIL"
    }
  }
}
