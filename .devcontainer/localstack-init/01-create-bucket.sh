#!/usr/bin/env bash
# Runs automatically inside the LocalStack container once its services are
# ready (LocalStack's init-hook mechanism: /etc/localstack/init/ready.d/*.sh).
# Creates the bucket the app expects (S3_BUCKET in .env.example).
set -euo pipefail

awslocal s3 mb s3://drr-content || true

# Without this, a browser PUT to a presigned upload URL (lib/storage.ts,
# app/(member)/submit/page.tsx) is blocked by CORS before it ever reaches
# LocalStack: the app runs on one origin (e.g. localhost:3000) and S3 on
# another (localhost:4566), and PUT always triggers a CORS preflight
# (unlike GET) regardless of headers sent. Real S3/MinIO need the same kind
# of bucket CORS configuration in production for direct-to-storage browser
# uploads to work — this mirrors that, just permissively for local dev.
awslocal s3api put-bucket-cors --bucket drr-content --cors-configuration '{
  "CORSRules": [
    {
      "AllowedOrigins": ["*"],
      "AllowedMethods": ["GET", "PUT", "POST", "HEAD"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag"]
    }
  ]
}'

echo "LocalStack: drr-content bucket ready (with CORS for browser uploads)."
