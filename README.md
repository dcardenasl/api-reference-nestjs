# api-reference-nestjs

A reference implementation of the API defined in the [api-reference-spec](https://github.com/dcardenasl/api-reference-spec) contract
(copied into `docs/spec/`), written with NestJS 12 and TypeScript on PostgreSQL. All 26 operations are implemented, and
the spec repository's conformance suite runs against it unchanged.

## Requirements

- Node.js 26 and pnpm 11 (install the pinned pnpm with npm: `npm install --global pnpm@11.1.2`, the version in the `packageManager` field of `package.json`).
- Docker with Compose, for PostgreSQL 19.
- A checkout of the spec repository, only to run the conformance suite.

## Run it from a clean clone

```sh
git clone https://github.com/dcardenasl/api-reference-nestjs.git
cd api-reference-nestjs

# 1. Install the dependencies.
pnpm install

# 2. Start PostgreSQL (compose.yaml: database, user and password `apireference`, port 5432).
docker compose up -d --wait

# 3. Set the configuration (see the table below). These values are for local use only.
export DATABASE_URL=postgresql://apireference:apireference@localhost:5432/apireference
export JWT_SECRET=change-me-change-me-change-me-0123456789
export ADMIN_EMAIL=admin@example.com
export ADMIN_PASSWORD=change-this-password

# 4. Apply the migrations.
pnpm exec prisma migrate deploy

# 5. Build and start the API on http://localhost:8080 (set PORT to change it).
pnpm build
pnpm start:prod
```

Check that it is up: `curl http://localhost:8080/api/v1/health` answers `200` without a token.

For development with a rebuild on change, use `pnpm start` instead of `pnpm start:prod`.

## Configuration

The variables of Annex A.7 of the spec. The API refuses to start without the required ones.

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `DATABASE_URL` | yes | none | PostgreSQL connection string. |
| `JWT_SECRET` | yes | none | HS256 signing key. It must have at least 32 characters. |
| `DB_POOL_SIZE` | no | `10` | Maximum connections of the PostgreSQL pool. It must be a positive integer. |
| `ACCESS_TOKEN_TTL_SECONDS` | no | `900` | Lifetime of an access token. |
| `REFRESH_TOKEN_TTL_SECONDS` | no | `604800` | Lifetime of a refresh token. |
| `ADMIN_EMAIL` | yes | none | Email of the first administrator. |
| `ADMIN_PASSWORD` | yes | none | Password of the first administrator. |

At startup, if no user exists, an administrator is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. It is idempotent
and never overwrites an existing user. `PORT` (default `8080`) is the only other variable.

## Docker image

The production image (`Dockerfile`) is multi-stage: it compiles the app in a build stage and the final stage holds only
Node 26 (`node:26-slim`), the compiled app and the production dependencies. It runs as the non-root `node` user, listens
on port `8080` and applies the pending migrations every time the container starts, before the API does.

```sh
docker build -t api-reference-nestjs .

docker run --rm -p 8080:8080 \
  -e DATABASE_URL=postgresql://apireference:apireference@host.docker.internal:5432/apireference \
  -e JWT_SECRET=change-me-change-me-change-me-0123456789 \
  -e ADMIN_EMAIL=admin@example.com \
  -e ADMIN_PASSWORD=change-this-password \
  api-reference-nestjs
```

It takes the variables of the [Configuration](#configuration) table (`DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL` and
`ADMIN_PASSWORD` are required; `DB_POOL_SIZE`, `ACCESS_TOKEN_TTL_SECONDS`, `REFRESH_TOKEN_TTL_SECONDS` and `PORT` are optional). The
container exits if `DATABASE_URL` is missing or the migrations fail. The image has a `HEALTHCHECK` on `/api/v1/health`.

```sh
sh scripts/check-image.sh   # static checks of the Dockerfile, .dockerignore, entrypoint and this section; no Docker needed
sh scripts/image-smoke.sh   # builds the image from a clean tree, starts it against PostgreSQL 19, checks health and the admin login
```

## Quality gate

```sh
sh scripts/check.sh          # types, layer rule and unit tests; works offline
sh scripts/check.sh verify   # also format, lint and the integration tests (needs Docker)
sh scripts/check.sh one src/app.module.spec.ts   # a single test file
```

The layer rule is checked by `dependency-cruiser` as part of the gate; see [docs/adr](https://github.com/dcardenasl/api-reference-nestjs/tree/main/docs/adr).

## Conformance

The conformance suite lives in the spec repository and is run without changes. With PostgreSQL running
(step 2 above):

```sh
sh scripts/conformance.sh ../api-reference-spec
```

The script applies the migrations, builds the app, starts it, runs `conformance/run.sh` against it, stops it and exits
with the suite's exit code. It uses the local database and test credentials unless you export your own values.

## Project layout

One folder per feature in `src/` (`health`, `auth`, `user`, `category`, `product`, `audit`, `export`, `common`), each
a Nest module. Only repositories query the database. The schema and migrations are in `prisma/`.

## Documents

- [docs/adr](https://github.com/dcardenasl/api-reference-nestjs/tree/main/docs/adr): the architecture decisions (Prisma, the layer rule, the job queue, token design).
- [CONTRIBUTING.md](https://github.com/dcardenasl/api-reference-nestjs/blob/main/CONTRIBUTING.md): how to contribute.
- [SECURITY.md](https://github.com/dcardenasl/api-reference-nestjs/blob/main/SECURITY.md): how to report a vulnerability.
- [LICENSE](https://github.com/dcardenasl/api-reference-nestjs/blob/main/LICENSE): MIT.
