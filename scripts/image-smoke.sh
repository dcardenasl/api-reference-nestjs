#!/bin/sh
# Smoke test of the production image: sh scripts/image-smoke.sh
# Builds the image from a clean copy of the tracked and new files (no node_modules, no dist), starts it against
# PostgreSQL 19, waits for GET /api/v1/health to answer 200 and logs in as the administrator created at start.
# Needs Docker and network access for the build. It removes everything it creates.
set -u
cd "$(dirname "$0")/.."
run=apiref-smoke-$$
net=$run
tag=$run:test
work=$(mktemp -d)
port=${SMOKE_PORT:-18080}
admin_email=admin@example.com
admin_password=smoke-admin-password-123

cleanup() {
  docker rm -f "$run-api" "$run-db" >/dev/null 2>&1
  docker network rm "$net" >/dev/null 2>&1
  docker rmi -f "$tag" >/dev/null 2>&1
  rm -rf "$work"
}
trap cleanup EXIT INT TERM
fail() { echo "image-smoke: $1" >&2; docker logs "$run-api" 2>&1 | tail -30 >&2; exit 1; }

echo "image-smoke: building from a clean tree"
git ls-files -co --exclude-standard -z | tar --null -T - -cf - | tar -xf - -C "$work" || fail "cannot copy the tree"
docker build -q -t "$tag" "$work" >/dev/null || fail "the image does not build"

docker network create "$net" >/dev/null || fail "cannot create the network"
docker run -d --name "$run-db" --network "$net" \
  -e POSTGRES_DB=apireference -e POSTGRES_USER=apireference -e POSTGRES_PASSWORD=apireference \
  postgres:19 >/dev/null || fail "cannot start PostgreSQL 19"
tries=0
until docker exec "$run-db" pg_isready -U apireference -d apireference >/dev/null 2>&1; do
  tries=$((tries + 1)); [ "$tries" -ge 60 ] && fail "PostgreSQL did not become ready"; sleep 1
done
# pg_isready answers during the init phase of the image: wait until a real query works.
tries=0
until docker exec "$run-db" psql -U apireference -d apireference -tAc 'select 1' >/dev/null 2>&1; do
  tries=$((tries + 1)); [ "$tries" -ge 60 ] && fail "PostgreSQL did not accept queries"; sleep 1
done

docker run -d --name "$run-api" --network "$net" -p "$port:8080" \
  -e DATABASE_URL="postgresql://apireference:apireference@$run-db:5432/apireference" \
  -e JWT_SECRET=smoke-secret-smoke-secret-smoke-secret-0123 \
  -e ADMIN_EMAIL="$admin_email" -e ADMIN_PASSWORD="$admin_password" \
  "$tag" >/dev/null || fail "cannot start the image"

base=http://localhost:$port/api/v1
tries=0
until [ "$(curl -s -o /dev/null -w '%{http_code}' "$base/health" 2>/dev/null)" = 200 ]; do
  tries=$((tries + 1)); [ "$tries" -ge 90 ] && fail "health did not answer 200"; sleep 1
done
echo "image-smoke: health answers 200"

user=$(docker exec "$run-api" id -u)
[ "$user" != 0 ] || fail "the container runs as root"
echo "image-smoke: runs as uid $user (non-root)"

code=$(curl -s -o "$work/login.json" -w '%{http_code}' -X POST "$base/auth/login" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$admin_email\",\"password\":\"$admin_password\"}")
[ "$code" = 200 ] || fail "login answered $code instead of 200"
grep -q '"access_token"' "$work/login.json" || fail "login response has no access_token"
echo "image-smoke: the administrator created at start can log in"
echo "image-smoke: passed"
