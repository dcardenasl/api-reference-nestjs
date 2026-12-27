# Changelog

All notable changes to this project are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), versioning follows [SemVer](https://semver.org/).

## [Unreleased]

## [0.2.0] - 2026-12-27

### Added

- **Production image** - `Dockerfile` with Node 26, the compiled app and production dependencies, non-root on port 8080, migrations on start.
- **Pool size** - `DB_POOL_SIZE` sets the maximum connections of the PostgreSQL pool (default 10); a value that is not a positive integer stops startup.

### Fixed

- **Contract rules (v0.2)** - a search `q` longer than 200 characters answers 422 `too_long` on every list, and an empty `category_id` on product creation answers 422 `required`.

## [0.1.0] - 2026-12-26

### Added

- **API** - the 26 operations of the shared contract on NestJS 12 and PostgreSQL, with Problem Details errors, strict validation, pagination, sorting and search.
- **Authentication** - JWT access tokens, single-use refresh tokens with family revocation and an initial administrator, so a client can sign in and stay signed in safely.
- **Administration** - users, own profile and a last-active-admin rule that holds under concurrent requests.
- **Audit trail** - every write is recorded and only administrators can read it.
- **Catalog** - categories and products with filters and conflict checks. Names are trimmed before validation and storage.
- **Product export** - asynchronous CSV export that neutralizes spreadsheet formulas and finishes pending jobs after a restart.
- **Local setup** - `compose.yaml`, a conformance runner, README, decision records, license and community files.
- **Release** - quality workflow on pull requests to `main`; release workflow on `v*` tags that creates the GitHub Release from this changelog.

### Fixed

- **Text input** - a U+0000 character answers 422 instead of 500.
