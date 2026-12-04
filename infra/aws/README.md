# UploadX on AWS S3

Terraform for running the hosted UploadX dashboard on AWS S3 + CloudFront instead
of a self-hosted MinIO. Self-hosting on MinIO keeps working unchanged: everything
here is opt-in through environment variables.

## What it creates

| Resource | Why |
| --- | --- |
| One private S3 bucket (`uploadx-storage-<account>`) | Every app in S3 lives under the prefix `<apps.bucket_name>/`. Public access blocked, ACLs off, SSE-S3, versioning (deleted objects recoverable for 7 days), stale multipart uploads cleaned after 1 day, CORS for browser uploads. |
| CloudFront distribution + Origin Access Control + key group | Downloads only through signed, expiring CloudFront URLs. The bucket is never reachable directly. |
| IAM user `uploadx-dashboard` | The dashboard's only identity. `PutObject` from anywhere (browsers upload to presigned URLs); read, list and delete **only from the VPS IP**. |
| Budget `uploadx-monthly` + kill switch | Email alerts at 50% / 100% of the monthly budget and at 100% forecast. At `kill_switch_usd` actual spend, AWS Budgets attaches a deny-all policy to the dashboard user. Scoped to `Project=uploadx` tags. |

## Cost and abuse model

At today's volume (8 GB, ~3 GB/month growth, ~4.5 GB/month of downloads) this costs
about **$0.25–$1/month**, mostly S3 storage at $0.023/GB-month.

The things that could run up a bill, and what stops each one:

| Threat | Limit |
| --- | --- |
| Download flood (someone hammers a file URL) | URLs are CloudFront-signed and expire. On the **CloudFront flat-rate Free plan** there are no overage charges at all; heavy traffic is slowed, not billed. S3 → CloudFront transfer is free. |
| Leaked dashboard keys used to read or list from elsewhere | IAM `aws:SourceIp` condition: useless off the VPS. |
| Leaked dashboard keys used to upload junk or flood PUT requests | Not IP-limited (presigned uploads come from browsers). Budget alerts, then the kill switch. S3 keys live only in the dashboard's env; no SDK ever receives them. |
| Malicious or accidental deletes | Versioning: recoverable for `noncurrent_version_days`. |

Budgets work from billing data that lags by hours, so they are a backstop. The
real limits are the flat-rate plan and the IAM conditions.

## Setup

Prerequisites: Terraform ≥ 1.10, AWS CLI v2, a profile with admin rights on the
account (below: `iamadmin-general`), `openssl`.

```bash
cd infra/aws
export AWS_PROFILE=iamadmin-general
```

**1. State bucket** (once per account):

```bash
./bootstrap-state.sh            # creates uploadx-tfstate-<account>, writes backend.hcl
terraform init -backend-config=backend.hcl
```

**2. CloudFront signing key pair.** The private key goes only into the dashboard's
env and a password manager; Terraform reads only the public key.

```bash
mkdir -p .keys
openssl genrsa -out .keys/cdn-private.pem 2048
openssl rsa -pubout -in .keys/cdn-private.pem -out .keys/cdn-public.pem
```

**3. Variables, plan, apply.**

```bash
cp terraform.tfvars.example terraform.tfvars   # fill in account id, VPS IP, emails
terraform plan -out=uploadx.tfplan
terraform apply uploadx.tfplan
```

Confirm the AWS Notifications emails that arrive for the budget.

**4. Subscribe the distribution to the CloudFront flat-rate Free plan.**
Terraform cannot do this yet. CloudFront console → the distribution in output
`cdn_distribution_id` → *Pricing plan* → **Free**. Without the plan the
distribution still works on pay-as-you-go (1 TB/month free), but the
no-overage guarantee only comes with the plan.

**5. Access key for the dashboard** (kept out of Terraform state on purpose):

```bash
aws iam create-access-key --user-name uploadx-dashboard
```

## Moving apps to S3, one at a time

No big-bang cutover. The dashboard talks to both stores at once, and each app
lives in one of them (`apps.storage`):

```
minio ──start──▶ migrating ──finalize──▶ s3
                    └──rollback──▶ minio
```

- **New apps** are created in S3 as soon as `S3_*` is set.
- **Existing apps** stay on MinIO, untouched, until their owners upgrade to
  `@uploadx-sdk/core@^0.4.0`. Old SDKs keep receiving MinIO credentials for
  apps still on MinIO, and every such call is recorded (`legacy_sdk_seen_at`).
- **The readiness check** (`check`) passes once the app has called
  `/api/storage` (SDK 0.4.0+, `sdk_upgraded_at`) and no old SDK has called in
  for 7 days.
- **While migrating**, new files go to S3 and reads fall back to MinIO, so the
  app never sees a missing file.
- **`finalize`** re-copies, proves that S3 holds every MinIO object and every
  registered file and that nothing wrote to MinIO since `start`, and only then
  deletes the app's MinIO bucket.

### One-time setup

1. Apply the schema (four additive columns on `apps`, safe for running code;
   applied in production on 2026-12-04):
   ```sql
   alter table apps
     add column if not exists storage varchar(16) not null default 'minio',
     add column if not exists migration_started_at timestamptz,
     add column if not exists sdk_upgraded_at timestamptz,
     add column if not exists legacy_sdk_seen_at timestamptz;
   ```
2. Deploy this code, then **add** `terraform output dokploy_env`, the
   `S3_ACCESS_KEY` / `S3_SECRET_KEY` of `uploadx-dashboard` and
   `CDN_PRIVATE_KEY` to the dashboard's env. Give the key base64-encoded
   (`base64 -w0 .keys/cdn-private.pem`): Dokploy turns a literal `\n` into a
   line break and splits a flattened PEM into separate variables.
   Keep the `MINIO_*` values. Dokploy's compose env *replaces* the whole set:
   read it, merge, write it back. Redeploy.
3. Smoke test with a throwaway app: create it (it lands in S3), upload, view
   and delete a file from the dashboard and the CLI, then delete the app.

### Per app

```bash
# from the repo root, with production DATABASE_URL, MINIO_* and S3_BUCKET/S3_REGION set
eval "$(aws configure export-credentials --profile iamadmin-general --format env)"
node scripts/storage-migration.mjs status          # every app, and what to do next
node scripts/storage-migration.mjs sync relly      # any time: mirror MinIO into S3, app stays on MinIO
node scripts/storage-migration.mjs check relly     # ready?
node scripts/storage-migration.mjs start relly     # copy, then migrating
node scripts/storage-migration.mjs verify relly    # any time; exit 1 = not yet
node scripts/storage-migration.mjs finalize relly --yes   # ≥ 24 h after start
```

`rollback <app>` returns a migrating app to MinIO, copying back what it
uploaded to S3. Apps that are abandoned (no token used in months) can be
moved with `start --force` once their owner agrees.

When the last app is in S3: set `LEGACY_SDK_CREDENTIALS=off`, rotate the
MinIO root credentials (old SDKs received them), and retire MinIO.

## Kill switch

If spend crosses `kill_switch_usd`, uploads, deletes and listings fail with
`AccessDenied`; CloudFront downloads keep working. To recover once the cause is
fixed:

```bash
aws iam detach-user-policy --user-name uploadx-dashboard \
  --policy-arn "arn:aws:iam::<account>:policy/uploadx/uploadx-kill-switch"
```

Then check the action's state in the AWS Budgets console (*Budgets → uploadx-monthly → Actions*).

## Dashboard environment reference

| Variable | Purpose |
| --- | --- |
| `MINIO_ENDPOINT` `MINIO_PORT` `MINIO_USE_SSL` `MINIO_ACCESS_KEY` `MINIO_SECRET_KEY` | The MinIO store: a bucket per app. The only store of a self-hosted install. |
| `S3_BUCKET` `S3_REGION` `S3_ACCESS_KEY` `S3_SECRET_KEY` (`S3_ENDPOINT`) | Optional S3 store. When set, new apps are created there. `S3_REGION` is required: the IAM user may not look it up. |
| `CDN_URL` `CDN_KEY_PAIR_ID` `CDN_PRIVATE_KEY` | Optional. S3 downloads via CloudFront signed URLs instead of presigned S3 URLs. |
| `LEGACY_SDK_CREDENTIALS` | `off` stops serving MinIO credentials to SDKs < 0.4.0, for every app. |
