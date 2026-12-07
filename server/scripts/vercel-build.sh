#!/usr/bin/env bash
# Vercel server build: generate Prisma client; apply additive migrations.
# Production and Preview share the same Neon DB — migrate deploy is idempotent
# and required on Preview so schema PRs (e.g. price columns) are reviewable.
# Seed only on production (never reset demo data from Preview).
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
else
  echo "vercel-build: Preview (${VERCEL_ENV:-local}) — migrate applied; skip seed"
fi
