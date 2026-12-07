#!/usr/bin/env bash
# Build the web app into a staging distDir. Does NOT touch the live .next —
# scripts/deploy.sh performs the swap immediately before reloading pm2, so the
# running server never serves a half-written build.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

bun run typecheck

# The app is served same-origin behind the reverse proxy (/api -> API), so the
# browser must use relative API URLs. An empty value (not unset) makes
# apps/web/src/lib/api.ts fall back to same-origin instead of localhost:3001.
STAGING_NAME=".next-staging"
STAGING="apps/web/$STAGING_NAME"
rm -rf "$STAGING"

NEXT_DIST_DIR="$STAGING_NAME" NEXT_PUBLIC_API_URL="" bun run --cwd apps/web build

# Next.js "standalone" output does NOT include the client build (static/) or the
# public/ folder — they must be copied next to server.js or every client chunk
# 404s and pages hang on the loading shell. pm2 runs apps/web/.next/standalone.
#
# The server bakes the distDir it was built with into server.js, so when the build
# uses distDir=$STAGING_NAME the client assets MUST live under
# $STAGING_NAME/static inside the standalone tree — NOT the default .next/static.
# Copying to .next/static (as if distDir were .next) makes every /_next/static/*
# request 404, which is exactly what "pure HTML, no CSS" looks like.
STANDALONE="$STAGING/standalone/apps/web"
mkdir -p "$STANDALONE/$STAGING_NAME/static"
cp -r "$STAGING/static/." "$STANDALONE/$STAGING_NAME/static/"
if [ -d apps/web/public ]; then
  mkdir -p "$STANDALONE/public"
  cp -r apps/web/public/. "$STANDALONE/public/"
fi

# Fail here rather than after the swap if the staging tree is incomplete.
test -f "$STAGING/BUILD_ID"
test -f "$STANDALONE/server.js"
test -d "$STANDALONE/$STAGING_NAME/static/chunks"

echo "Staged build $(cat "$STAGING/BUILD_ID") at $STAGING"
