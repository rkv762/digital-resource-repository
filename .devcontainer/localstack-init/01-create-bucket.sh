#!/usr/bin/env bash
# Runs automatically inside the LocalStack container once its services are
# ready (LocalStack's init-hook mechanism: /etc/localstack/init/ready.d/*.sh).
# Creates the bucket the app expects (S3_BUCKET in .env.example).
set -euo pipefail

awslocal s3 mb s3://drr-content || true
echo "LocalStack: drr-content bucket ready."
