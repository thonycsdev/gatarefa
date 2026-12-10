# syntax=docker/dockerfile:1

# Bun version must match `packageManager` in package.json.
ARG BUN_VERSION=1.4.2

# ---------------------------------------------------------------------------
# Stage 1: install production dependencies only (no Biome, TypeScript, drizzle-kit).
# ---------------------------------------------------------------------------
FROM oven/bun:${BUN_VERSION}-alpine AS deps
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile --production --ignore-scripts

# ---------------------------------------------------------------------------
# Stage 2: runtime image with only what the server and the migrator need.
# ---------------------------------------------------------------------------
FROM oven/bun:${BUN_VERSION}-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
	PORT=3000 \
	LOG_LEVEL=info

COPY --from=deps --chown=bun:bun /app/node_modules ./node_modules
COPY --chown=bun:bun package.json tsconfig.json ./
COPY --chown=bun:bun drizzle ./drizzle
COPY --chown=bun:bun src ./src

USER bun
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
	CMD wget -qO- "http://127.0.0.1:${PORT}/v1/health" > /dev/null || exit 1

# Migrations: docker run --rm --env-file .env <image> bun run db:migrate
CMD ["bun", "src/main.ts"]
