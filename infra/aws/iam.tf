# The dashboard's identity. Its access key is created outside Terraform
# (README.md, step 3) so the secret never lands in the state file.
resource "aws_iam_user" "dashboard" {
  name = "uploadx-dashboard"
  path = "/uploadx/"
}

data "aws_iam_policy_document" "dashboard" {
  # Browsers PUT to presigned URLs from anywhere, and S3 checks the signer's
  # permissions at request time — so this one action cannot be IP-restricted.
  statement {
    sid       = "PresignedUploads"
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.storage.arn}/*"]
  }

  # Everything else only from the dashboard's server.
  statement {
    sid       = "ServerObjectAccess"
    actions   = ["s3:GetObject", "s3:DeleteObject"] # GetObject also covers HEAD (stat)
    resources = ["${aws_s3_bucket.storage.arn}/*"]

    dynamic "condition" {
      for_each = length(var.server_ips) > 0 ? [1] : []
      content {
        test     = "IpAddress"
        variable = "aws:SourceIp"
        values   = var.server_ips
      }
    }
  }

  statement {
    sid       = "ServerListing"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.storage.arn]

    dynamic "condition" {
      for_each = length(var.server_ips) > 0 ? [1] : []
      content {
        test     = "IpAddress"
        variable = "aws:SourceIp"
        values   = var.server_ips
      }
    }
  }
}

resource "aws_iam_user_policy" "dashboard" {
  name   = "uploadx-storage"
  user   = aws_iam_user.dashboard.name
  policy = data.aws_iam_policy_document.dashboard.json
}
