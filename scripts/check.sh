#!/bin/sh
# Quality gate. `sh scripts/check.sh` checks types, layers and unit tests offline; `sh scripts/check.sh one FILE`
# runs one test file; `sh scripts/check.sh verify` adds format, lint and the integration tests (needs Docker).
set -eu
cd "$(dirname "$0")/.."
for dir in "$HOME"/.nvm/versions/node/v26*/bin; do
  if [ -d "$dir" ]; then PATH="$dir:$PATH"; fi
done
export PATH
# A fresh worktree has no dependencies: install them from the local pnpm store, never from the network.
if [ ! -d node_modules ]; then pnpm install --offline --frozen-lockfile --reporter=silent; fi
pnpm exec prisma generate >/dev/null

gate() {
  pnpm run --silent typecheck
  pnpm run --silent arch
}
case "${1:-test}" in
  test) gate; exec pnpm exec vitest run ;;
  one) exec pnpm exec vitest run "${2:?test file}" ;;
  verify) gate; pnpm run --silent format:check; pnpm run --silent lint; pnpm exec vitest run
          exec pnpm exec vitest run --config ./vitest.config.e2e.ts --passWithNoTests ;;
  *) echo "usage: sh scripts/check.sh [test|one FILE|verify]" >&2; exit 2 ;;
esac
