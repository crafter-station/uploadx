# Downloads go through CloudFront, never straight from S3:
# - the bucket stays private (Origin Access Control),
# - every URL is signed by the dashboard and expires,
# - on the CloudFront flat-rate Free plan there are no overage charges, so a
#   download flood cannot turn into a bill. Subscribe the distribution to the
#   plan after the first apply (README.md, step 4) — Terraform cannot yet.

data "aws_cloudfront_cache_policy" "caching_optimized" {
  name = "Managed-CachingOptimized"
}

resource "aws_cloudfront_origin_access_control" "storage" {
  name                              = "uploadx-storage"
  description                       = "CloudFront reads the private uploadx bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_public_key" "signer" {
  name_prefix = "uploadx-"
  comment     = "Verifies download URLs signed by the uploadx dashboard"
  # OpenSSL on Windows writes CRLF; CloudFront stores LF.
  encoded_key = replace(file(var.cdn_public_key_path), "\r\n", "\n")

  # Rotating the key replaces it; the key group must switch to the new key
  # before the old one, still in use, can be deleted.
  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_cloudfront_key_group" "signers" {
  name    = "uploadx-signers"
  comment = "Keys trusted to sign uploadx download URLs"
  items   = [aws_cloudfront_public_key.signer.id]
}

resource "aws_cloudfront_distribution" "cdn" {
  enabled         = true
  comment         = "uploadx file downloads"
  is_ipv6_enabled = true
  http_version    = "http2and3"
  price_class     = "PriceClass_100"

  origin {
    origin_id                = "storage"
    domain_name              = aws_s3_bucket.storage.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.storage.id
  }

  default_cache_behavior {
    target_origin_id       = "storage"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = data.aws_cloudfront_cache_policy.caching_optimized.id
    trusted_key_groups     = [aws_cloudfront_key_group.signers.id]
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  lifecycle {
    # Subscribing to a flat-rate plan attaches a WAF web ACL and sets the
    # price class; the plan manages both, and Terraform must not revert them.
    ignore_changes = [web_acl_id, price_class]
  }
}
