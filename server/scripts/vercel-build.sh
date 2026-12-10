#!/usr/bin/env bash
# Vercel server build: generate Prisma client; migrate+seed on production and preview.
# Production uses Neon store neon-pink-coin; Preview uses gofio-agenda-preview
# (same env var names, different values). Never point Preview at production DB.
# Never enable Neon deployment branching (Free 10-branch limit broke builds 7 Dec 2026).
set -euo pipefail

npx prisma generate

if [ "${VERCEL_ENV:-}" = "production" ] || [ "${VERCEL_ENV:-}" = "preview" ]; then
  echo "vercel-build: ${VERCEL_ENV} — 0_init resolve (if needed) → migrate deploy → seed"

  # Resolve baseline 0_init ONLY when Business already exists and 0_init is not
  # recorded. Empty DB → skip resolve; migrate deploy applies 0_init onward.
  baseline="$(npx tsx scripts/needs-0-init-resolve.ts)"
  if [ "$baseline" = "needs-resolve" ]; then
    echo "vercel-build: Business exists without 0_init recorded — marking applied"
    npx prisma migrate resolve --applied 0_init
  else
    echo "vercel-build: skip 0_init resolve ($baseline)"
  fi

  # Idempotent: no-op when migrations are already applied.
  # With set -e, a failed migrate deploy fails the build (no silent half-migrate).
  npx prisma migrate deploy

  # Idempotent seed: upsert Studio Teal demo owner (safe on empty or already-seeded DB).
  npx tsx src/seed.ts
else
  echo "vercel-build: skip migrate/seed (VERCEL_ENV=${VERCEL_ENV:-local})"
fi
