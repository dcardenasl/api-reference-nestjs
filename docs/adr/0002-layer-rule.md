# ADR 0002: Enforce the layer rule with dependency-cruiser

## Status

Accepted.

## Context

The code is organised by feature (`health`, `auth`, `user`, `category`, `product`, `audit`, `export`, `common`). Without
a check, controllers drift into querying data and features start reaching into each other's repositories.

## Decision

Two rules, defined in `.dependency-cruiser.cjs` and checked by `pnpm arch` on every run of `sh scripts/check.sh`:

- `controllers-do-not-touch-data`: a `*.controller.ts` never imports a repository, the Prisma service or the
  generated client.
- `no-other-feature-repository-or-controller`: a feature may use another one only through its service and exposed
  types, never its repository or controller.

Services open the transaction and pass the client to the repositories; only repositories query the database.

## Consequences

- A violation fails the gate, so it is found in the change that introduces it.
- A new feature follows the same file layout: module, controller, service, repository.
- Sharing data between features means exposing a service method, not importing a repository.
