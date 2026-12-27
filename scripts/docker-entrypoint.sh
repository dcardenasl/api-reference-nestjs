#!/bin/sh
# Entrypoint of the production image: applies the pending migrations, then runs the command (the API).
# DATABASE_URL is required; the API itself validates the other variables when it starts.
set -eu
: "${DATABASE_URL:?DATABASE_URL is required}"
/opt/migrate/node_modules/.bin/prisma migrate deploy --config /opt/migrate/prisma.config.ts
exec "$@"
