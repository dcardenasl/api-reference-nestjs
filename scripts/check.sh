#!/bin/sh
# Quality gate. `sh scripts/check.sh` checks types, layers and unit tests offline; `sh scripts/check.sh one FILE`
# runs one test file; `sh scripts/check.sh verify` adds format, lint and the integration tests (needs Docker).
set -eu
cd "$(dirname "$0")/.."
for dir in "$HOME"/.nvm/versions/node/v26*/bin; do
  if [ -d "$dir" ]; then PATH="$dir:$PATH"; fi
done
export PATH
# A fresh worktree has no dependencies and the sandbox has no network: clone the ones of the main checkout.
# dcl links node_modules to the main checkout, where the sandbox cannot write: replace the link with a clone.
if [ -L node_modules ]; then rm node_modules; fi
if [ ! -d node_modules ]; then
  main=$(cd "$(git rev-parse --git-common-dir)/.." && pwd)
  if ! cmp -s pnpm-lock.yaml "$main/pnpm-lock.yaml" || [ ! -d "$main/node_modules" ]; then
    echo "check: run 'pnpm install' in $main first (dependencies missing or lockfile differs)" >&2; exit 1
  fi
  cp -Rc "$main/node_modules" node_modules
fi
# Binaries are called directly: `pnpm run` and `pnpm exec` try to reinstall when they cannot reach the store.
bin=node_modules/.bin
"$bin/prisma" generate >/dev/null

gate() {
  "$bin/tsc" --noEmit -p tsconfig.json
  "$bin/depcruise" src --config .dependency-cruiser.cjs
}
case "${1:-test}" in
  test) gate; exec "$bin/vitest" run ;;
  one) exec "$bin/vitest" run "${2:?test file}" ;;
  verify) gate; "$bin/prettier" --check "src/**/*.ts" "test/**/*.ts"; "$bin/oxlint" --type-aware src/ test/; "$bin/vitest" run
          exec "$bin/vitest" run --config ./vitest.config.e2e.ts --passWithNoTests ;;
  *) echo "usage: sh scripts/check.sh [test|one FILE|verify]" >&2; exit 2 ;;
esac
