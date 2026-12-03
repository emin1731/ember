# Ember

A minimalist calorie and macro tracker. See [ember-spec.md](ember-spec.md) for the specification and [ROADMAP.md](ROADMAP.md) for the build plan.

## Prerequisites

- Node.js 26 (see `.nvmrc`)
- pnpm 12 (`npm install --global pnpm@12.18.0`; Node 26 no longer ships corepack)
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

## Production runbook

Ember runs on one VPS with Docker Compose: Caddy (HTTPS), web, API and Postgres (spec §11). Commands marked **(laptop)** run on your computer; everything else runs on the server as the deploy user.

### 1. Before you start

| You need | Notes |
| --- | --- |
| A domain | Its DNS must be editable |
| An Ubuntu 24.04 or 26.04 LTS VPS (Contabo) | Root SSH access, ideally with your SSH key added when ordering |
| An SMTP provider with an EU region and a data processing agreement | For verification and password emails (step 4) |
| S3-compatible storage (e.g. Contabo Object Storage) | For encrypted off-site backups (step 6) |
| An uptime monitor account (e.g. UptimeRobot) | Step 7 |

Point the domain at the server first, so Caddy can get a certificate on the first start: an `A` record for the domain (or subdomain) to the VPS's IPv4 address, plus an `AAAA` record if the VPS has IPv6. Check with `dig +short ember.example.com`.

### 2. Set up the server (once)

**(laptop)** If root has no SSH key yet, pass yours with `SSH_PUBLIC_KEY='ssh-ed25519 AAAA… you@laptop'` in front of `DEPLOY_USER`:

```bash
ssh root@SERVER_IP 'DEPLOY_USER=ember bash -s' < deploy/setup-server.sh
```

[`deploy/setup-server.sh`](deploy/setup-server.sh) creates the `ember` user (sudo, your SSH key), turns off password and root logins, enables `ufw` for 22/tcp, 80/tcp, 443/tcp and 443/udp, turns on automatic security updates, installs Docker Engine with Compose, git and rclone, and creates `/opt/ember` and `/opt/backups`. It can be run again safely.

**Keep the root session open** and check in a new terminal that `ssh ember@SERVER_IP` works before you log out. If the script warns that the user has no SSH key, password and root logins are still on: rerun it with `SSH_PUBLIC_KEY`.

Docker publishes ports past `ufw`; only Caddy publishes any (80 and 443), so Postgres, the API and the web server are not reachable from outside.

### 3. First deploy

```bash
# If the repository is private, add a read-only deploy key first:
#   ssh-keygen -t ed25519 -f ~/.ssh/ember_deploy -N '' && cat ~/.ssh/ember_deploy.pub
#   (GitHub → repository → Settings → Deploy keys), then clone with
#   GIT_SSH_COMMAND='ssh -i ~/.ssh/ember_deploy' git clone git@github.com:emin1731/ember.git /opt/ember
git clone https://github.com/emin1731/ember.git /opt/ember
cd /opt/ember
cp .env.example .env
chmod 600 .env
sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 32)/" .env
nano .env    # DOMAIN, MAIL_* (step 4), BACKUP_REMOTE (step 6), PRIVACY_CONTACT_EMAIL (optional)
docker compose up --detach --build --wait
```

The first build takes a few minutes. Then check:

```bash
docker compose ps                                  # every service "healthy" (Caddy: "Up")
curl -s https://ember.example.com/api/health       # {"status":"ok",…}
```

Open the site, register, and confirm the email (step 4).

### Updating

```bash
cd /opt/ember
git pull
./deploy/backup.sh               # always back up before a deploy that includes migrations
docker compose up --detach --build --wait
docker image prune --force       # removes the old images
```

Migrations run when the API starts. If one fails, the API container stops, `/api` returns `502` and the web pages keep loading; `docker compose logs api` shows why.

