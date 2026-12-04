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
EMAIL_VERIFICATION=required RATE_LIMIT_MULTIPLIER=20 pnpm dev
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

### 4. Email (verification and password reset)

1. Pick a transactional email provider with an **EU region** and a **data processing agreement** (for example Brevo, Mailjet, Scaleway TEM, Mailgun's EU region or Amazon SES in an EU region). Choose the EU region when you create the account, and accept the DPA.
2. Add your domain as a sender domain in the provider. It gives you DNS records; add them at your DNS host:

   | Record | Name | Value (example) | Purpose |
   | --- | --- | --- | --- |
   | `TXT` | `example.com` | `v=spf1 include:<provider's SPF host> ~all` | SPF: which servers may send for the domain. **One** SPF record per name: if one exists, add the `include:` to it |
   | `CNAME` or `TXT` | as given, e.g. `xyz._domainkey.example.com` | as given | DKIM: signs each message |
   | `CNAME` | as given, e.g. `bounce.example.com` | as given | Return path, if the provider has one (aligns SPF with your domain) |
   | `TXT` | `_dmarc.example.com` | `v=DMARC1; p=none; rua=mailto:you@example.com` | DMARC: start with `p=none`, move to `p=quarantine` once reports look clean |

   Check them with `dig +short TXT example.com`, `dig +short TXT _dmarc.example.com`, and wait until the provider shows the domain as verified.
3. Fill in `MAIL_HOST`, `MAIL_PORT` (587 for STARTTLS, or 465), `MAIL_USERNAME`, `MAIL_PASSWORD` and `MAIL_FROM` (e.g. `Ember <no-reply@example.com>`, on the verified domain) in `.env`, then `docker compose up --detach --wait` to restart the API with them.
4. Send a test email to an inbox you can read (a Gmail or Outlook address shows the authentication results):

   ```bash
   docker compose exec api node dist/mail/send-test-email.js you@gmail.com
   ```

   It must land in the **inbox**, not spam. In Gmail, *Show original* must say `PASS` for SPF, DKIM and DMARC.
5. Email verification is **off** until you turn it on: any valid email can register. Once the test email arrives, set `EMAIL_VERIFICATION=required` in `.env`, run `docker compose up --detach --wait`, register on the site, and check that the confirmation email arrives the same way.

### 5. Backups

[`deploy/backup.sh`](deploy/backup.sh) dumps the database to `/opt/backups`, checks that the dump can be read back, keeps 14 days, and copies it to an rclone **crypt** remote, so backups are encrypted before they leave the server. The remote keeps 14 days too.

1. Create a bucket (e.g. `ember-backups` in Contabo Object Storage, EU region) and an access key for it.
2. Configure rclone as the `ember` user. The prompts keep the secrets out of your shell history. **Store the two crypt passphrases in your password manager**: without them the backups cannot be decrypted.

   ```bash
   read -rsp 'Access key: ' AK; echo; read -rsp 'Secret key: ' SK; echo
   rclone config create ember-s3 s3 provider Other endpoint https://eu2.contabostorage.com \
     access_key_id "$AK" secret_access_key "$SK"     # use the endpoint shown in your Contabo panel
   read -rsp 'Backup passphrase: ' P1; echo; read -rsp 'Second passphrase (salt): ' P2; echo
   rclone config create ember-crypt crypt remote ember-s3:ember-backups password "$P1" password2 "$P2"
   unset AK SK P1 P2
   ```

3. In `.env`: `BACKUP_REMOTE=ember-crypt:backups`. Optional: `BACKUP_PING_URL` with a heartbeat check URL (e.g. from healthchecks.io, set to expect one ping a day) to get an alert when backups stop.
4. Run it once and check the remote: `./deploy/backup.sh && rclone ls ember-crypt:backups`. The raw bucket (`rclone ls ember-s3:ember-backups`) shows only encrypted names.
5. Schedule it with `crontab -e` (the server clock is UTC):

   ```text
   0 3 * * * /opt/ember/deploy/backup.sh >> /opt/backups/backup.log 2>&1
   ```

**Restore test.** Restore a backup into a scratch database next to the live one, compare row counts, and drop it again. The live database is not touched. Do this once after setup, and after major migrations:

```bash
./deploy/restore-test.sh                                   # newest local dump
# or one fetched from the off-site copy (also proves decryption works):
rclone copy ember-crypt:backups/ember-2026-12-03-0300.dump /tmp/restore
./deploy/restore-test.sh /tmp/restore/ember-2026-12-03-0300.dump && rm -r /tmp/restore
```

| Restore test | Where | Result |
| --- | --- | --- |
| 2026-12-03 | Local production stack, with a dump fetched back from a test crypt remote | Row counts matched; full restore drill also passed |
| _not yet_ | Production server | |

**Restoring for real** (data loss, or moving to a new server). The site is down during this:

```bash
docker compose stop caddy web api
docker compose exec -T db sh -c 'dropdb -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --exit-on-error' < /opt/backups/ember-YYYY-MM-DD-HHMM.dump
docker compose up --detach --wait
```

### 6. Monitoring

- **Uptime:** in UptimeRobot (or similar), add an HTTP(S) *keyword* monitor for `https://ember.example.com/api/health`, keyword `ok`, every 5 minutes, alerting your email. The endpoint answers `200 {"status":"ok"}` only when the API is up and the database answers (`503` otherwise), and it goes through Caddy, so it also catches certificate and proxy problems.
- **Backups:** the optional `BACKUP_PING_URL` heartbeat (step 5) alerts when a nightly backup does not arrive.
- **Logs:** `docker compose logs --tail 100 api` (or `web`, `caddy`, `db`). Every container's log is rotated at 10 MB × 3 files. To confirm on the server:

  ```bash
  docker inspect --format '{{.Name}} {{.HostConfig.LogConfig.Config}}' $(docker compose ps -q)
  sudo sh -c 'ls -lh /var/lib/docker/containers/*/*-json.log*'   # no file above 10 MB, at most 3 per container
  ```

- **Disk:** `df -h /` now and then; old images are the usual cause of growth (`docker image prune --force` after updates). Backups take 14 days × the dump size in `/opt/backups`.

### 7. Launch checklist

Run these once the site is live, and again after big changes:

- [ ] `deploy/launch-check.sh ember.example.com --rate-limit` **(laptop)** passes. It checks the HTTPS redirect and certificate, `/api/health`, the page and API Content-Security-Policies, the security headers, that no API docs are exposed, the public privacy page, and that login is rate limited (this blocks logins from your IP for 15 minutes).
- [ ] A header scanner (e.g. [securityheaders.com](https://securityheaders.com)) gives no warnings for the domain.
- [ ] In the browser, after logging in: the session cookie is `__Host-ember_session`, *Secure*, *HttpOnly*, *SameSite=Lax* (DevTools → Application → Cookies).
- [ ] `.env` has no `RATE_LIMIT_MULTIPLIER` (it is only for test stacks).
- [ ] `EMAIL_VERIFICATION` is what you intend: `required` once email delivery works (step 4), `off` until then.
- [ ] A real verification email landed in the inbox, with SPF, DKIM and DMARC passing (step 4).
- [ ] A backup ran, reached the remote, and a restore test passed on the server (step 5); its date is in the table there.
- [ ] The uptime monitor is green, and the backup heartbeat (if used) has received a ping (step 6).

The automated tests already cover accessibility (`e2e/tests/a11y.spec.ts`: axe WCAG 2.2 AA on every page and dialog, 44 × 44 px touch targets, and logging a food with the keyboard alone with a visible focus ring), on desktop and mobile viewports.

### Updating

```bash
cd /opt/ember
git pull
./deploy/backup.sh               # always back up before a deploy that includes migrations
docker compose up --detach --build --wait
docker image prune --force       # removes the old images
```

Migrations run when the API starts. If one fails, the API container stops, `/api` returns `502` and the web pages keep loading; `docker compose logs api` shows why.


## Deploying on Dokploy

An alternative to steps 2, 3 and "Updating" above: [Dokploy](https://dokploy.com) builds the stack from the Git repository, and its Traefik handles HTTPS. It uses [`docker-compose.dokploy.yml`](docker-compose.dokploy.yml): the same web, API and Postgres services, with Caddy behind Traefik (no published ports, no certificates; [`deploy/dokploy/Caddyfile`](deploy/dokploy/Caddyfile)). Caddy still routes `/api`, adds the security headers, and passes on the visitor's IP address, so the per-IP rate limits keep working. Steps 1 and 4–7 above still apply; where they say `docker compose`, see [Running commands](#running-commands-on-the-server).

### D1. Server and Dokploy

1. Point the domain at the server (step 1 above). In Cloudflare, keep the record **DNS only** (grey cloud): through Cloudflare's proxy every visitor would arrive with a Cloudflare IP address, and the rate limits would treat them as one.
2. Optional but recommended: harden the server first with `deploy/setup-server.sh` (step 2 above: SSH keys only, firewall, automatic updates, rclone for backups). Dokploy uses the Docker it installs.
3. Install Dokploy as root (it needs ports 80, 443 and 3000 free):

   ```bash
   curl -sSL https://dokploy.com/install.sh | sudo sh
   ```

4. Open `http://SERVER_IP:3000` and create the admin account straight away, with a strong password. Docker publishes port 3000 past `ufw`, so the panel is reachable from the internet: give it its own domain with HTTPS in Dokploy's settings, and follow Dokploy's [production hardening guide](https://docs.dokploy.com/docs/core/guides/production-hardening).

### D2. Create the app

1. Dokploy builds from Git, so the repository must be on GitHub (or another Git host Dokploy supports). A private repository is fine. Connect it under Dokploy's Git settings.
2. Create a project, then **Create Service → Compose**:
   - Compose Type: **Docker Compose**. Not *Stack*, which cannot `build`.
   - Provider: GitHub (or Git), repository, branch `main`.
   - Compose Path: `./docker-compose.dokploy.yml`.
3. Turn on **Isolated Deployments** (in the compose service's advanced settings). Dokploy then puts all four services on their own network and connects Traefik to it.
4. **Environment** tab. Dokploy writes these to the `.env` next to the compose file. Generate the database password on your laptop with `openssl rand -hex 32`:

   ```bash
   DOMAIN=ember.example.com
   POSTGRES_DB=ember
   POSTGRES_USER=ember
   POSTGRES_PASSWORD=<openssl rand -hex 32>
   # Required for the API to start. Until you have an SMTP provider (step 4), placeholders work,
   # but password reset emails will not arrive.
   MAIL_HOST=smtp.invalid
   MAIL_PORT=587
   MAIL_USERNAME=
   MAIL_PASSWORD=
   MAIL_FROM=Ember <no-reply@example.com>
   EMAIL_VERIFICATION=off
   PRIVACY_CONTACT_EMAIL=
   # For deploy/backup.sh (D4)
   BACKUP_REMOTE=ember-crypt:backups
   BACKUP_PING_URL=
   ```

   Never set `RATE_LIMIT_MULTIPLIER` here; it is only for test stacks.
5. **Domains** tab → **Add Domain**. Only Caddy gets one; web, API and Postgres stay internal.

   | Field | Value |
   | --- | --- |
   | Service | `caddy` |
   | Host | `ember.example.com` |
   | Path | `/` |
   | Container Port | `80` |
   | HTTPS | on |
   | Certificate Provider | Let's Encrypt |

6. **Deploy.** The first build takes a few minutes; the deployment log shows progress. Then `curl -s https://ember.example.com/api/health` should answer `{"status":"ok",…}`. Domain changes only take effect after a redeploy.

### D3. Updates

Push to `main`, then click **Deploy**, or turn on Dokploy's auto-deploy webhook so each push deploys. Back up first when the update includes migrations (`./deploy/backup.sh`, see D4). Migrations run when the API starts; if one fails, the API container stops and its log in Dokploy shows why.

Don't delete the compose service in Dokploy with its volumes: the database lives in the `pgdata` volume.

### Running commands on the server

The runbook's `docker compose` commands work in Dokploy's checkout once Compose knows the project name and file. Dokploy's folders belong to root, so start with `sudo -i`, then find the folder and project name from the running API container:

```bash
API=$(docker ps -qf label=com.docker.compose.service=api | head -n 1)
cd "$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project.working_dir" }}' "$API")"
export COMPOSE_PROJECT_NAME="$(docker inspect -f '{{ index .Config.Labels "com.docker.compose.project" }}' "$API")"
export COMPOSE_FILE=docker-compose.dokploy.yml
docker compose ps                                                   # all four services
docker compose exec api node dist/mail/send-test-email.js you@gmail.com   # step 4
```

Dokploy re-clones this folder on each deploy, so keep nothing of your own in it.

### D4. Backups

Use `deploy/backup.sh` (step 5 above): it encrypts with rclone crypt before anything leaves the server, and it works unchanged with the two variables above. Configure rclone as in step 5, but **as root** (`sudo -i` first): the cron job runs as root, and rclone reads the configuration of the user running it. Then add a cron entry for root (`sudo crontab -e`), with your folder and project name from [Running commands](#running-commands-on-the-server):

```text
0 3 * * * cd /etc/dokploy/compose/APP/code && COMPOSE_PROJECT_NAME=APP COMPOSE_FILE=docker-compose.dokploy.yml ./deploy/backup.sh >> /opt/backups/backup.log 2>&1
```

`BACKUP_REMOTE` and `BACKUP_PING_URL` come from the Environment tab (D2). Run it once by hand, then do the restore test in the same folder with the same two variables: `./deploy/restore-test.sh`.

Dokploy's own **Backups** tab (Database Type PostgreSQL, Service Name `db`, Database `ember`, to an S3 destination) is simpler to set up, but its dumps are not encrypted before upload. If you use it anyway, use a private bucket.
