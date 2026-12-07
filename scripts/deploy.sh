#!/usr/bin/env bash
# Build → swap → reload → verify, with rollback.
#
# The build goes into apps/web/.next-staging while the live server keeps serving
# apps/web/.next. Only the two renames below touch the live tree, and they happen
# immediately before the reload — so the window where a running Next process can
# see mismatched chunk manifests is ~1 second instead of the whole build.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

bash scripts/build.sh

STAGING="apps/web/.next-staging"
rm -rf apps/web/.next-old
mv apps/web/.next apps/web/.next-old
mv "$STAGING" apps/web/.next

pm2 startOrReload ecosystem.config.cjs
pm2 save

# Give Next a moment to boot, then check the API, the HTML page, AND a real
# client asset. Checking only "/" is not enough: a distDir/static-path mismatch
# serves the HTML fine but 404s every /_next/static/* chunk, so the site renders
# as unstyled HTML — exactly the regression this guard now catches.
for i in $(seq 1 20); do
  if curl -fsS -m 3 http://127.0.0.1:3001/api/health >/dev/null 2>&1 \
     && curl -fsS -m 3 -o /dev/null http://127.0.0.1:3005/; then
    ASSET=$(curl -fsS -m 3 http://127.0.0.1:3005/ | grep -oE '/_next/static/[^"]+\.(css|js)' | head -1)
    if [ -n "$ASSET" ] && curl -fsS -m 3 -o /dev/null "http://127.0.0.1:3005$ASSET"; then
      rm -rf apps/web/.next-old
      echo "✅ Deploy healthy — build $(cat apps/web/.next/BUILD_ID) is live."
      exit 0
    fi
    echo "…web up but client asset not served yet (${ASSET:-<none found>})" >&2
  fi
  sleep 2
done

echo "❌ Health check failed — rolling back." >&2
if [ -d apps/web/.next-old ]; then
  rm -rf apps/web/.next-failed
  mv apps/web/.next apps/web/.next-failed
  mv apps/web/.next-old apps/web/.next
  pm2 startOrReload ecosystem.config.cjs
  pm2 save
  echo "Rolled back to $(cat apps/web/.next/BUILD_ID). Failed build kept at apps/web/.next-failed." >&2
fi
exit 1
