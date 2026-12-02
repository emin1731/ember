# Ember

A minimalist calorie and macro tracker. See [ember-spec.md](ember-spec.md) for the specification and [ROADMAP.md](ROADMAP.md) for the build plan.

## Prerequisites

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (`corepack enable`)
- Docker with Compose (local Postgres, Mailpit, integration tests)

## Development quick start

```bash
pnpm install
docker compose -f docker-compose.dev.yml up -d   # Postgres 18 on :5433, Mailpit UI on :8025
cp apps/api/.env.example apps/api/.env
pnpm db:migrate
pnpm dev                                          # web http://localhost:3000, API :8080
```

The Next.js dev server proxies `/api/*` to the API, so the app runs on a single origin as in production.

## Production-like stack locally

```bash
cp .env.example .env    # set DOMAIN=localhost and a hex POSTGRES_PASSWORD
docker compose -f docker-compose.yml -f docker-compose.e2e.yml up --detach --build --wait
pnpm test:e2e           # Playwright against https://localhost (Caddy's local CA); mail via Mailpit on :8026
docker compose -f docker-compose.yml -f docker-compose.e2e.yml down
```

The e2e overlay adds Mailpit and raises rate limits. To run the tests against `pnpm dev` instead:

```bash
RATE_LIMIT_MULTIPLIER=20 pnpm dev
E2E_BASE_URL=http://localhost:3000 E2E_MAILPIT_URL=http://localhost:8025 pnpm test:e2e
```

## Workspace

| Path | Package | What |
| --- | --- | --- |
| `apps/api` | `@ember/api` | NestJS REST API |
| `apps/web` | `@ember/web` | Next.js frontend |
| `packages/shared` | `@ember/shared` | Schemas, limits, nutrition math, date helpers |
| `e2e` | `@ember/e2e` | Playwright end-to-end tests |

## Commands

| Command | What it does |
| --- | --- |
| `pnpm install` | Install all workspace dependencies |
| `pnpm dev` | Run shared (watch), API on :8080 and web on :3000 |
| `pnpm build` | Production builds of every package |
| `pnpm lint` / `pnpm format` | ESLint / Prettier |
| `pnpm typecheck` | Type-check every package |
| `pnpm test` | Unit tests, then API integration tests (needs Docker) |
| `pnpm test:e2e` | Playwright against a running stack |
| `pnpm db:generate` | Generate a SQL migration from `apps/api/src/db/schema.ts` (review it against spec §5) |
| `pnpm db:migrate` | Apply migrations to the database in `apps/api/.env` |
