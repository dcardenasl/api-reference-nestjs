#!/bin/sh
# Static checks of the production image: sh scripts/check-image.sh. Needs no Docker and no network;
# scripts/image-smoke.sh builds and runs the image.
set -u
cd "$(dirname "$0")/.."
fail=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1" >&2; fail=1; }
check() { # check DESCRIPTION COMMAND...
  desc=$1; shift
  if "$@" >/dev/null 2>&1; then ok "$desc"; else bad "$desc"; fi
}

for f in Dockerfile .dockerignore scripts/docker-entrypoint.sh; do check "$f exists" test -f "$f"; done
[ -f Dockerfile ] || { echo "check-image: no Dockerfile" >&2; exit 1; }

check "multi-stage build (at least two FROM)" test "$(grep -c '^FROM ' Dockerfile)" -ge 2
check "Node 26 base image" grep -Eq '^ARG NODE_IMAGE=node:26' Dockerfile
check "production dependencies only in the runtime image" grep -Eq 'pnpm install .*--prod' Dockerfile
check "compiled app is copied (dist)" grep -Eq '^COPY --from=build .*/app/dist' Dockerfile
check "runs the compiled app" grep -Eq '^CMD \["node", "dist/main"\]' Dockerfile
check "runs as a non-root user" sh -c 'u=$(grep "^USER " Dockerfile | tail -1 | cut -d" " -f2); [ -n "$u" ] && [ "$u" != root ] && [ "$u" != 0 ]'
check "listens on 8080 (EXPOSE and PORT)" sh -c 'grep -q "^EXPOSE 8080" Dockerfile && grep -Eq "^ENV .*PORT=8080" Dockerfile'
check "entrypoint applies the migrations before the app" sh -c 'grep -q "prisma migrate deploy" scripts/docker-entrypoint.sh && grep -q "^exec \"\$@\"" scripts/docker-entrypoint.sh'
check "entrypoint is the Dockerfile ENTRYPOINT" grep -q 'ENTRYPOINT .*docker-entrypoint.sh' Dockerfile
check "entrypoint script is valid sh" sh -n scripts/docker-entrypoint.sh
check "Prisma version of the migrator comes from the lockfile install" grep -q "require('prisma/package.json').version" Dockerfile
for pat in node_modules dist .git src/generated; do
  check ".dockerignore excludes $pat" grep -qx "$pat" .dockerignore
done
# The runtime stage must not run pnpm install without --prod nor copy the build stage's node_modules.
check "runtime does not copy build node_modules" sh -c '! grep -Eq "^COPY --from=build .*node_modules" Dockerfile'

# README documents the image: build, run, port, user, migrations and every variable of the spec.
for pat in 'docker build' 'docker run' '8080' 'non-root' 'migrations' DATABASE_URL JWT_SECRET ADMIN_EMAIL ADMIN_PASSWORD \
  ACCESS_TOKEN_TTL_SECONDS REFRESH_TOKEN_TTL_SECONDS 'scripts/image-smoke.sh'; do
  check "README mentions: $pat" sh -c 'sed -n "/^## Docker image/,/^## /p" README.md | grep -q -- "$1"' _ "$pat"
done

if [ "$fail" -ne 0 ]; then echo "check-image: FAILED" >&2; exit 1; fi
echo "check-image: all checks passed"
