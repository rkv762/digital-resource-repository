#!/usr/bin/env bash
# Runs once when the Codespace/devcontainer is first created.
set -euo pipefail

cd "$(dirname "$0")/.."

cp -n .env.example .env || true

echo "Starting Postgres, Redis, MinIO, ClamAV, MailHog..."
docker compose up -d

echo "Installing npm dependencies..."
npm install

echo "Waiting for Postgres to accept connections..."
for i in $(seq 1 30); do
  if docker compose exec -T postgres pg_isready -U drr >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

echo "Applying Prisma schema..."
npx prisma generate
npx prisma migrate deploy || echo "No migrations applied yet — schema may need 'npx prisma migrate dev' on first change."

echo "Waiting for MinIO to accept connections (it auto-creates the drr-content bucket via MINIO_DEFAULT_BUCKETS)..."
for i in $(seq 1 30); do
  if curl -sf http://localhost:9000/minio/health/live >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

echo ""
echo "Setup complete. Next steps:"
echo "  1. npm run prisma:seed   # optional: load demo/UAT data"
echo "  2. npm run dev           # app at http://localhost:3000"
echo "  3. npm run worker        # in a second terminal"
