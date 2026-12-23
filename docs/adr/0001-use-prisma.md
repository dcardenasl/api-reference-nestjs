# ADR 0001: Use Prisma 7 for data access

## Status

Accepted.

## Context

The API needs a typed PostgreSQL client, versioned migrations, and a few queries that a query builder cannot express
(row locks). The usual NestJS choices are TypeORM and Prisma.

## Decision

Use Prisma 7 with the `@prisma/adapter-pg` driver adapter. The schema is `prisma/schema.prisma` and the migrations are
plain SQL files in `prisma/migrations/`, applied with `prisma migrate deploy`. The client is generated from the schema
into `src/generated/`, which is not committed. Raw SQL (`$queryRaw`) is used only where a lock clause is needed:
`FOR UPDATE` on a refresh token, `FOR NO KEY UPDATE` on the admin rows in the last-administrator checks, the same
lock on categories, and `FOR UPDATE SKIP LOCKED` in the export job claim.

TypeORM was considered and discarded: Prisma generates its types from the schema, so the repositories cannot drift
from the database. Prisma 8 is still a release candidate and is not used.

## Consequences

- Types follow the schema; a change to the schema is a migration plus a regenerated client.
- `prisma generate` must run before building or type checking; the build and `scripts/check.sh` do it.
- Locking queries are raw SQL and are covered by the integration tests.
