# Ember

A minimalist calorie and macro tracker. See [ember-spec.md](ember-spec.md) for the specification and [ROADMAP.md](ROADMAP.md) for the build plan.

## Prerequisites

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (`corepack enable`)
- Docker with Compose (local Postgres, Mailpit, integration tests)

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
