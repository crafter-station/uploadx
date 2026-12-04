variable "region" {
  description = "Region of the storage bucket."
  type        = string
  default     = "us-east-1"
}

variable "aws_profile" {
  description = "Local AWS CLI profile Terraform authenticates with."
  type        = string
  default     = null
}

variable "allowed_account_ids" {
  description = "Refuse to run against any other account (guards against the wrong profile)."
  type        = list(string)
}

variable "bucket_name" {
  description = "Name of the shared storage bucket. Defaults to uploadx-storage-<account id>."
  type        = string
  default     = null
}

variable "server_ips" {
  description = <<-EOT
    Public egress IPs (CIDR) of the server that runs the dashboard. Its IAM
    user may read, list and delete only from these addresses, so leaked keys
    are useless elsewhere. Uploads are exempt: browsers PUT to presigned URLs.
    An empty list disables the restriction.
  EOT
  type        = list(string)
}

variable "cors_allowed_origins" {
  description = "Origins whose browsers may upload with presigned URLs. Apps run on many domains, so the default is any."
  type        = list(string)
  default     = ["*"]
}

variable "noncurrent_version_days" {
  description = "Days a deleted or overwritten object stays recoverable."
  type        = number
  default     = 7
}

variable "cdn_public_key_path" {
  description = "PEM public key for CloudFront signed URLs (generate with the commands in README.md)."
  type        = string
  default     = ".keys/cdn-public.pem"
}

variable "alert_emails" {
  description = "Who gets budget alerts and the kill-switch notice."
  type        = list(string)
}

variable "monthly_budget_usd" {
  description = "Expected monthly spend for uploadx-tagged resources. Alerts fire at 50% and 100% (actual) and 100% (forecast)."
  type        = number
  default     = 5
}

variable "kill_switch_usd" {
  description = <<-EOT
    Actual monthly spend at which AWS Budgets attaches a deny-all policy to the
    dashboard's IAM user: uploads and deletes stop until someone detaches it.
    CloudFront downloads keep working (the flat-rate plan caps their cost).
  EOT
  type        = number
  default     = 25
}
