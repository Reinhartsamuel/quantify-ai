#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

bun run typecheck

# The app is served same-origin behind the reverse proxy (/api -> API), so the
# browser must use relative API URLs. An empty value (not unset) makes
# apps/web/src/lib/api.ts fall back to same-origin instead of localhost:3001.
NEXT_PUBLIC_API_URL="" bun run --cwd apps/web build

# Next.js "standalone" output does NOT include the client build (.next/static) or
# the public/ folder — they must be copied next to server.js or every client chunk
# 404s and pages hang on the loading shell. pm2 runs apps/web/.next/standalone.
STANDALONE="apps/web/.next/standalone/apps/web"
mkdir -p "$STANDALONE/.next/static"
cp -r apps/web/.next/static/. "$STANDALONE/.next/static/"
if [ -d apps/web/public ]; then
  mkdir -p "$STANDALONE/public"
  cp -r apps/web/public/. "$STANDALONE/public/"
fi

echo "Build complete. API and worker run TypeScript directly under Bun; see infra/docker for images."
