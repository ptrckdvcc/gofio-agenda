#!/usr/bin/env bash
# Vercel server build: generate client; apply migrations only on Production.
# Preview shares the Production Neon DB — never migrate from Preview.
set -euo pipefail

npx prisma generate

if [ "${VERCEL_ENV:-}" = "production" ]; then
  # Baseline tables already exist in Neon; mark 0_init applied if needed.
  # Tolerate "already applied" (and other resolve noise) so deploys stay idempotent.
  npx prisma migrate resolve --applied 0_init || true
  # Fail the build if deploy cannot apply pending migrations.
  npx prisma migrate deploy
  # Ensure demo owner exists after migrate (tables can be empty on first deploy).
  npx tsx src/seed.ts
fi
