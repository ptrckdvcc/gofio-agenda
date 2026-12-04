#!/usr/bin/env bash
# Vercel server build: generate client and apply migrations.
# Preview and Production share the same Neon DB, so migrate deploy must run
# on Preview too — otherwise schema changes leave Preview crashing until a
# Production deploy. migrate deploy is idempotent and additive-safe here.
set -euo pipefail

npx prisma generate

# Baseline tables already exist in Neon; mark 0_init applied if needed.
# Tolerate "already applied" (and other resolve noise) so deploys stay idempotent.
npx prisma migrate resolve --applied 0_init || true
# Fail the build if deploy cannot apply pending migrations.
npx prisma migrate deploy

if [ "${VERCEL_ENV:-}" = "production" ]; then
  # Ensure demo owner exists after migrate (tables can be empty on first deploy).
  npx tsx src/seed.ts
fi
