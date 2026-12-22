#!/usr/bin/env bash
# Run server regressions (demo isolation + Fase 3). Expects migrate+seed already
# applied and API listening on DEMO_TEST_BASE (default http://127.0.0.1:3001).
set -euo pipefail
cd "$(dirname "$0")/.."

BASE="${DEMO_TEST_BASE:-http://127.0.0.1:3001}"
echo "run-tests: waiting for ${BASE}/api/health"
for i in $(seq 1 60); do
  if curl -sf "${BASE}/api/health" >/dev/null; then
    echo "run-tests: API ready"
    break
  fi
  if [ "$i" -eq 60 ]; then
    echo "run-tests: API not ready at ${BASE}" >&2
    exit 1
  fi
  sleep 1
done

npx tsx src/demoIsolation.test.ts
npx tsx src/signup.test.ts
npx tsx src/customerOtp.test.ts
npx tsx src/otpRateLimit.test.ts
npx tsx src/serializeRetry.test.ts
npx tsx src/billing.test.ts
npx tsx src/specialistPhoto.test.ts
npx tsx src/waitingListToggle.test.ts
echo "run-tests: all OK"
