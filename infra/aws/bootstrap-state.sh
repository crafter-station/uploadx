#!/usr/bin/env bash
# Create the bucket that holds this stack's Terraform state. Run once per account.
#   AWS_PROFILE=<profile> ./bootstrap-state.sh
set -euo pipefail

region="${AWS_REGION:-us-east-1}"
account="$(aws sts get-caller-identity --query Account --output text)"
bucket="uploadx-tfstate-${account}"

if aws s3api head-bucket --bucket "$bucket" 2>/dev/null; then
  echo "State bucket $bucket already exists."
else
  if [ "$region" = "us-east-1" ]; then
    aws s3api create-bucket --bucket "$bucket" --region "$region" >/dev/null
  else
    aws s3api create-bucket --bucket "$bucket" --region "$region" \
      --create-bucket-configuration "LocationConstraint=$region" >/dev/null
  fi
  aws s3api put-public-access-block --bucket "$bucket" --public-access-block-configuration \
    BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  aws s3api put-bucket-versioning --bucket "$bucket" --versioning-configuration Status=Enabled
  aws s3api put-bucket-encryption --bucket "$bucket" --server-side-encryption-configuration \
    '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
  aws s3api put-bucket-tagging --bucket "$bucket" --tagging 'TagSet=[{Key=Project,Value=uploadx}]'
  echo "Created state bucket $bucket."
fi

cat > backend.hcl <<HCL
bucket = "$bucket"
region = "$region"
HCL
echo "Wrote backend.hcl. Next: terraform init -backend-config=backend.hcl"
