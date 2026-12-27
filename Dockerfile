# syntax=docker/dockerfile:1
# Production image of the API: Node 26 runs the compiled app with production dependencies only.
# It listens on 8080, runs as the unprivileged `node` user and applies the migrations before it starts.
ARG NODE_IMAGE=node:26-slim

# --- build: install every dependency, generate the Prisma client and compile ---
FROM ${NODE_IMAGE} AS build
WORKDIR /app
# Keep in sync with the `packageManager` field of package.json.
RUN npm install --global pnpm@11.1.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY prisma ./prisma
COPY src ./src
RUN node_modules/.bin/prisma generate && node_modules/.bin/nest build
# The Prisma CLI is a development dependency: install the exact locked version in its own directory, with the
# schema and migrations, so the container can run `prisma migrate deploy` on start.
COPY prisma.config.ts ./
RUN version=$(node -p "require('prisma/package.json').version") \
  && mkdir -p /opt/migrate \
  && npm install --prefix /opt/migrate --no-save --no-package-lock --no-audit --no-fund "prisma@$version" \
  && cp -R prisma prisma.config.ts /opt/migrate/

# --- deps: production dependencies only ---
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
RUN npm install --global pnpm@11.1.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

# --- runtime ---
FROM ${NODE_IMAGE} AS runtime
# The Prisma schema engine needs OpenSSL.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /opt/migrate /opt/migrate
COPY --chown=node:node scripts/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/api/v1/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["sh", "/usr/local/bin/docker-entrypoint.sh"]
CMD ["node", "dist/main"]
