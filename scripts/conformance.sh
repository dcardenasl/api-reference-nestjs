#!/bin/sh
# Runs the spec repository's conformance suite against this API: sh scripts/conformance.sh SPEC_REPO_PATH
# Migrates, builds, starts the app, runs conformance/run.sh unchanged, stops the app and keeps the suite's exit code.
set -u
spec=${1:?usage: sh scripts/conformance.sh SPEC_REPO_PATH}
cd "$(dirname "$0")/.."
if [ ! -f "$spec/conformance/run.sh" ]; then
  echo "conformance: $spec/conformance/run.sh not found" >&2; exit 2
fi
for dir in "$HOME"/.nvm/versions/node/v26*/bin; do
  if [ -d "$dir" ]; then PATH="$dir:$PATH"; fi
done
export PATH
bin=node_modules/.bin

export DATABASE_URL=${DATABASE_URL:-postgresql://apireference:apireference@localhost:5432/apireference}
export JWT_SECRET=${JWT_SECRET:-conformance-secret-conformance-secret-0123}
export ADMIN_EMAIL=${ADMIN_EMAIL:-admin@example.com}
export ADMIN_PASSWORD=${ADMIN_PASSWORD:-admin-password-123}
export PORT=${PORT:-8080}
export BASE_URL=${BASE_URL:-http://localhost:$PORT}

"$bin/prisma" migrate deploy || exit 1
"$bin/prisma" generate >/dev/null && "$bin/nest" build || exit 1

node dist/main &
pid=$!
trap 'kill "$pid" 2>/dev/null; wait "$pid" 2>/dev/null' EXIT INT TERM

tries=0
until curl -fsS -o /dev/null "$BASE_URL/api/v1/health" 2>/dev/null; do
  tries=$((tries + 1))
  if [ "$tries" -ge 60 ] || ! kill -0 "$pid" 2>/dev/null; then
    echo "conformance: the app did not become ready at $BASE_URL" >&2; exit 1
  fi
  sleep 1
done

(cd "$spec" && sh conformance/run.sh "$BASE_URL")
code=$?
exit "$code"
