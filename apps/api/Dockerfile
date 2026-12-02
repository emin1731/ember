# syntax=docker/dockerfile:1
# Build context: repository root (see docker-compose.yml).

FROM node:26-alpine AS base
# Node 26 no longer ships corepack, so pnpm is installed directly (version from package.json).
RUN npm install --global pnpm@12.18.0
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store pnpm fetch
COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store \
    pnpm install --offline --frozen-lockfile --filter "@ember/api..."
RUN pnpm --filter @ember/shared build && pnpm --filter @ember/api build
# A self-contained folder with dist/, drizzle/ and production dependencies only.
RUN pnpm --filter @ember/api deploy --prod /out

FROM node:26-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 8080
# Migrations finish before the server accepts requests; a failed migration stops the container.
CMD ["sh", "-c", "node dist/db/migrate.js && exec node dist/main.js"]
