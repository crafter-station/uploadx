output "bucket" {
  value = aws_s3_bucket.storage.bucket
}

output "region" {
  value = var.region
}

output "cdn_url" {
  value = "https://${aws_cloudfront_distribution.cdn.domain_name}"
}

output "cdn_distribution_id" {
  description = "Subscribe this distribution to the CloudFront flat-rate Free plan."
  value       = aws_cloudfront_distribution.cdn.id
}

output "cdn_key_pair_id" {
  value = aws_cloudfront_public_key.signer.id
}

output "dashboard_user" {
  value = aws_iam_user.dashboard.name
}

output "dokploy_env" {
  description = "Variables to ADD to the dashboard's env (keep the MINIO_* ones). Fill in S3_ACCESS_KEY, S3_SECRET_KEY and CDN_PRIVATE_KEY yourself."
  value       = <<-EOT
    S3_BUCKET=${aws_s3_bucket.storage.bucket}
    S3_REGION=${var.region}
    CDN_URL=https://${aws_cloudfront_distribution.cdn.domain_name}
    CDN_KEY_PAIR_ID=${aws_cloudfront_public_key.signer.id}
  EOT
}
