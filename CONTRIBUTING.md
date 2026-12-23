# Contributing

Thanks for your interest. This project implements the contract in `docs/spec/`; a change must not alter that
contract, and the spec repository's conformance suite must keep passing unchanged.

## Setup

Follow "Run it from a clean clone" in the [README](README.md): Node.js 26, pnpm, and Docker for PostgreSQL.

## Before you open a pull request

```sh
sh scripts/check.sh          # types, layer rule and unit tests; works offline
sh scripts/check.sh verify   # also format, lint and integration tests (needs Docker)
```

Both must pass. Run `pnpm format` to fix formatting. For a change that touches the API, also run the conformance
suite with `sh scripts/conformance.sh PATH_TO_SPEC_REPO`.

## Rules of the code

- One folder per feature in `src/`, with its module, controller, service and repository.
- Layer rule: controllers never touch data, only repositories query the database, and a feature uses another one
  only through its service. `dependency-cruiser` enforces it (`pnpm arch`); see [docs/adr](docs/adr).
- Unit tests (`src/**/*.spec.ts`) run without a database. Integration tests (`test/*.e2e-spec.ts`) use
  Testcontainers.
- Write the test first when you can, and keep each change small.

## Commits and pull requests

- One logical change per commit, with a one-line message in English.
- Explain in the pull request what changed and why, and how you verified it.
- Record a significant architecture decision as a new numbered file in `docs/adr/`.

## Reporting problems

Bugs and questions go in issues. Vulnerabilities do not: follow [SECURITY.md](SECURITY.md).

By contributing, you agree that your work is released under the [MIT license](LICENSE).
