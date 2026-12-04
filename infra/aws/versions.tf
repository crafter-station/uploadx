terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Remote state with native S3 locking (no DynamoDB table). The state bucket
  # is created once by bootstrap-state.sh; its name goes in backend.hcl:
  #   terraform init -backend-config=backend.hcl
  backend "s3" {
    key          = "uploadx/aws.tfstate"
    use_lockfile = true
    encrypt      = true
  }
}

provider "aws" {
  region              = var.region
  profile             = var.aws_profile
  allowed_account_ids = var.allowed_account_ids

  default_tags {
    tags = {
      Project   = "uploadx"
      ManagedBy = "terraform"
    }
  }
}

data "aws_caller_identity" "current" {}
