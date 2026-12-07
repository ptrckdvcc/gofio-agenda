#!/usr/bin/env bash
# Vercel server build: generate Prisma client; migrate+seed only on production.
# Production and Preview share the same Neon DB (neon-pink-coin) — never mutate
# schema/data from Preview builds.
set -euo pipefail

npx prisma generate

if [ "${VERCEL_ENV:-}" = "production" ]; then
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
  npx prisma migrate deploy

  # Idempotent seed (demo owner only if Business table is empty).
  npx tsx src/seed.ts
else
  echo "vercel-build: Preview (${VERCEL_ENV:-local}) — prisma generate only; no migrate/seed"

  # Warn when this branch has migrations not yet applied on the shared DB.
  # Intentional: Preview may error against prod schema until merge → production deploy.
  status_log="$(mktemp)"
  if ! npx prisma migrate status >"$status_log" 2>&1; then
    echo "vercel-build: WARNING — pending migrations vs the shared Neon DB."
    echo "vercel-build: They apply only after merge to production (VERCEL_ENV=production)."
    echo "vercel-build: Preview may fail until then; no preview-side schema/data workarounds."
    cat "$status_log" || true
  else
    cat "$status_log" || true
  fi
  rm -f "$status_log"
fi
