# Ember — Development Roadmap

Derived from [ember-spec.md](ember-spec.md) (Revision 2). The spec says **what** to build; this file says **in what order** and **how we know each piece is done**. Section references like §4.1 point to the spec.

## How to use this file

- Work top to bottom. Each task (`M3.2`) is sized to be **one branch and one pull request**.
- Tick a task's checkbox when its PR is merged to `main` with CI green.
- Tasks inside a milestone run in order unless marked **∥** (can run in parallel with the previous task).
- If implementation shows the spec is wrong or incomplete, fix the spec in the same PR and add a row to the decision log (§15). The spec stays the source of truth.

**Sizes** are relative: **S** ≈ a few hours, **M** ≈ a day, **L** ≈ two to three days.

**Definition of done (every task)**

- Code, tests and types for the task's scope; `pnpm lint`, `pnpm typecheck` and `pnpm test` pass.
- Every new endpoint that takes an ID has an isolation test (user B gets `404`).
- Every new API error uses a problem `type` from §6.
- No secrets, tokens or passwords in logs or fixtures.
- Branch name `m<milestone>/<task>-<slug>`, e.g. `m3/2-food-schemas`.

## Overview

| Milestone | Outcome | Tasks | Depends on |
| --- | --- | --- | --- |
| M1 Foundation | Monorepo, both apps, database, CI and security headers working | 9 | — |
| M2 Authentication and account | Register, verify, log in, manage account | 12 | M1 |
| M3 Food library | Create, search, edit and archive foods | 6 | M2 |
| M4 Logging and dashboard | Log food and see daily totals | 10 | M3 |
| M5 Goals | Remaining calories and macro progress | 3 | M4 |
| M6 Recipes | Composite foods, logged by grams or servings | 5 | M3, M4 |
| M7 Statistics, import and export | Trends, JSON import/export, account export | 7 | M4, M5 (stats); M3 (import) |
| M8 Production | Live on HTTPS with backups and monitoring | 7 | All |

```mermaid
flowchart LR
  M1[M1 Foundation] --> M2[M2 Auth]
  M2 --> M3[M3 Foods]
  M3 --> M4[M4 Logging]
  M4 --> M5[M5 Goals]
  M4 --> M6[M6 Recipes]
  M5 --> M7[M7 Stats / Import]
  M6 --> M7
  M7 --> M8[M8 Production]
```

M5 and M6 are independent of each other and can be built in either order or in parallel. Import/export (M7.3–M7.5) only needs M3 and can be pulled forward if useful.

## Prerequisites (outside the code)

| Item | Needed by | Notes |
| --- | --- | --- |
| GitHub repository and Actions enabled | M1.9 | CI runs on every push |
| Domain name | M8 | A/AAAA records to the VPS |
| Contabo VPS | M8 | Ubuntu 24.04 or 26.04 LTS |
| SMTP provider with EU region and a DPA | M8 (dev uses Mailpit) | Verify the sender domain (SPF, DKIM, DMARC) |
| S3-compatible bucket for backups | M8 | Contabo Object Storage or similar |
| Uptime monitor account | M8 | e.g. UptimeRobot |

---

## M1 — Foundation

**Goal:** everything that every later task builds on, plus early checks on the riskiest technical choices (CSP nonce, shared package in both apps, Drizzle migration output, production Docker builds).

**Done when:** both apps start locally, `/api/health` is green, the web app loads with the CSP enabled and no violations, production Docker images build, and CI passes.

- [x] **M1.1 Monorepo scaffold** · S · §10
  - pnpm workspace (`apps/*`, `packages/*`), root `package.json` scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `format`.
  - Shared `tsconfig.base.json` (strict), ESLint flat config + Prettier, `.editorconfig`, `.nvmrc` (Node 26), `.gitignore`, README skeleton.
  - Done when: `pnpm install && pnpm lint && pnpm typecheck` pass on the empty workspace.

- [x] **M1.2 Shared package skeleton** · M · §4, §4.1, §10
  - `packages/shared` as an ESM package built with `tsc` (`.js` + `.d.ts`), Vitest configured, `exports` map.
  - `limits.ts` with every limit from §4.1.
  - `dates.ts`: `todayInTimeZone`, `isValidTimeZone`, `dateRange`, `weekBuckets`, date bounds (2000-01-01 to today + 365).
  - Tests: timezone edges (e.g. 23:30 in `Pacific/Auckland`), 91-day range → 13 buckets ending on the end date.
  - Done when: the package builds and both apps can import it.

- [x] **M1.3 Local infrastructure** · S · §10
  - `docker-compose.dev.yml`: `postgres:18` (volume at `/var/lib/postgresql`) and Mailpit.
  - `.env.example` with every variable from §11, plus dev values (`APP_BASE_URL=http://localhost:3000`).
  - Done when: `docker compose -f docker-compose.dev.yml up -d` gives a reachable database and the Mailpit UI.

- [x] **M1.4 API skeleton** · M · §2, §6, §9
  - NestJS 12 app (ESM): global prefix `/api`, `trust proxy` = 1, JSON body limit 1 MB, helmet (API CSP `default-src 'none'; frame-ancestors 'none'`), nestjs-pino with the redaction list from §9.
  - Config module: env validated with Zod at startup.
  - `ProblemDetailsFilter` (RFC 9457, problem `type` values from §6) and a global `ZodValidationPipe` (unknown fields → `400`).
  - `GET /api/health` with terminus (database check).
  - Vitest with `unplugin-swc` for decorator metadata.
  - Tests: health `200`; unknown route → `404` problem; invalid body → `400` with `errors`; 2 MB body → `413`.

- [x] **M1.5 Database layer** · L · §5
  - Drizzle schema for all seven tables in `apps/api/src/db/schema.ts`, `drizzle.config.ts`, first migration.
  - **Check the generated SQL against §5** line by line: `uuidv7()` defaults, the partial `lower(name)` unique index, every CHECK constraint. Hand-edit the migration where drizzle-kit falls short, and note it in the migration file.
  - `migrate.ts` (runs migrations, exits non-zero on failure) and the Drizzle provider. `DATE` columns read as strings, `NUMERIC` as strings.
  - Testcontainers helper: one Postgres 18 container per test run, migrations applied, tables truncated between tests.
  - Tests: migration applies on an empty database; a few constraints reject bad rows (food without macros, `piece` default unit without a piece size, quick entry with a `food_id`).

- [x] **M1.6 Request guards** · M · §6, §9
  - `CsrfGuard`: non-GET/HEAD requests need `X-Requested-With: ember`; `Origin`, if present, must equal `APP_BASE_URL`; `Sec-Fetch-Site`, if present, must be `same-origin`.
  - `@Public()` and `@AllowUnverified()` decorators; guard order wired as in §10 (the session and verified guards are filled in by M2.2).
  - Tests: missing header → `403 csrf`; foreign `Origin` → `403`; `GET` without header → allowed.

- [x] **M1.7 Web skeleton** · M · §8
  - Next.js 16 App Router, React 19, Tailwind v4 (`@import "tailwindcss"` + `@theme` tokens: accent, greys, red for over-goal), lucide-react, TanStack Query provider.
  - `next.config.ts`: `output: 'standalone'`, `outputFileTracingRoot` at the repository root, `/api/*` → `localhost:8080` rewrite in development only.
  - `src/proxy.ts`: per-request CSP nonce with the policy from §9 (`'unsafe-eval'` added in development only). The cookie redirect comes in M2.10.
  - `lib/api/client.ts`: relative URLs, `X-Requested-With` header, problem-detail parsing. `lib/format.ts`: display rounding (kcal whole, macros 1 decimal, half-up).
  - Vitest + React Testing Library configured.
  - Done when: `pnpm dev` serves a page that calls `/api/health` through the rewrite.

- [x] **M1.8 Production build check** · M · §11
  - Dockerfiles for API (`pnpm --filter @ember/api deploy --prod`, runs `migrate.js` then `main.js`) and web (standalone), both non-root on `node:26-alpine`.
  - `docker-compose.yml` and `deploy/Caddyfile` from §11, runnable locally with `DOMAIN=localhost`.
  - Playwright installed with one smoke test: open the home page against the production stack and fail on any CSP violation in the console.
  - Why now, not in M8: it proves that the monorepo packaging and the CSP nonce work in a production build before any feature depends on them. M8 then only finalizes the images.

- [x] **M1.9 CI pipeline** · S · §12
  - GitHub Actions on every push: pnpm install with cache, lint, typecheck, unit tests (shared, api, web), API integration tests (Testcontainers), production builds of both apps.
  - Playwright job on pushes to `main` (the M1.8 smoke test for now).
  - Done when: a PR shows all checks green.

---

## M2 — Authentication and account

**Goal:** a stranger can create an account, prove their email, log in, manage their account and delete it, with no way to probe other accounts.

**Done when:** a new user can register, verify via Mailpit, log in and reach an empty dashboard; settings changes work; deleting the account removes every row.

- [x] **M2.1 Password and token primitives** · M · §9
  - `PasswordService`: argon2id via `@node-rs/argon2` (19 MiB, 2 iterations, parallelism 1), `verify` with a dummy hash for unknown users, common-password check (the 10+ character entries of a top-100,000 list, bundled with the API), "not equal to email".
  - `TokenService`: 32 random bytes base64url, SHA-256 hash, issue (invalidating unused tokens of the same type), consume (single use, expiry, `400 invalid-token`).
  - Shared Zod schemas for every auth and account request (§6.1, §6.2).
  - Unit tests for each rule.

- [x] **M2.2 Sessions** · M · §9
  - `SessionService`: create, validate, slide expiry (at most once per day, re-send cookie), delete one, delete all, delete all except current.
  - Cookie: `__Host-ember_session` in production, `ember_session` in development; `HttpOnly`, `Secure` (production), `SameSite=Lax`, `Path=/`, `Max-Age` 30 days.
  - `SessionGuard` (global): attaches the user; unknown or expired token → `401 unauthenticated` with a clearing `Set-Cookie`.
  - `VerifiedGuard`: unverified user → `403 email-not-verified` unless `@AllowUnverified()`.
  - `@CurrentUser()` decorator.
  - Integration tests: expiry, sliding, cookie cleared on bad token.

- [x] **M2.3 Mail** · M · §3.1
  - `MailService` with Nodemailer; templates (HTML + text) for: verify email, account already exists, password reset, email-change confirmation, email-change notice to the old address.
  - Links built from `APP_BASE_URL`.
  - Integration tests use an in-memory transport; E2E uses Mailpit.

- [x] **M2.4 Rate limiting** · M · §9
  - `RateLimitGuard` with `@RateLimit(...)` rules keyed by IP, IP + email, email or user for every row of the §9 table, plus the global 300/min fallback.
  - `429 rate-limited` with `Retry-After`.
  - Counters reset between tests; `RATE_LIMIT_MULTIPLIER` for end-to-end runs; integration test for the login limit (M2.6).

- [x] **M2.5 Register, verify, resend** · M · §3.1, §6.1
  - `POST /auth/register`: always `202`; new email → unverified user + verification email; existing email → "account exists" email, no user created.
  - `POST /auth/verify-email`, `POST /auth/resend-verification`.
  - Tests: same response and status for new and existing emails; token single use and 24 h expiry; resend invalidates the old link.

- [x] **M2.6 Login, logout, me** · M · §3.1, §6.1
  - `POST /auth/login` (new session every time, generic `401 invalid-credentials`), `POST /auth/logout`, `POST /auth/logout-all`, `GET /auth/me`.
  - Tests: unverified user can log in and gets `403` on a protected endpoint; log out everywhere ends a second session.

- [x] **M2.7 Password reset** · S · §3.1, §6.1
  - `POST /auth/forgot-password` (always `204`), `POST /auth/reset-password` (ends all sessions, marks email verified, invalidates other reset tokens).
  - Tests: token works once, expires after 1 hour, old sessions are gone.

- [x] **M2.8 Account endpoints** · M · §3.1, §6.2
  - `PATCH /account` (display name, timezone validated with `isValidTimeZone`), `POST /account/password` (keeps only the current session), `POST /account/email` + `POST /account/email/confirm`, `DELETE /account`.
  - Tests: email change only applies after confirm and notifies the old address; a taken new address gets the same `202`; account deletion with data leaves no rows (extended in M6 with recipes).

- [x] **M2.9 Cleanup job** · S · §9 ∥
  - Daily `@nestjs/schedule` job: delete expired sessions, auth tokens older than 7 days, unverified users older than 7 days.
  - Test by calling the job method directly against seeded data.

- [x] **M2.10 Web: auth pages and gate** · L · §8.1
  - Pages: `/login`, `/register` (privacy notice link), `/forgot-password`, `/reset-password`, `/verify-email`, `/verify-pending`, `/confirm-email`.
  - Forms with React Hook Form + shared Zod schemas; problem `errors` mapped to fields.
  - `proxy.ts`: redirect app routes to `/login?next=…` when the cookie is missing; never redirect away from auth pages.
  - `(app)` layout: loads `/me`; `401` → `/login`, unverified → `/verify-pending`. `AppShell` with sidebar (desktop) and bottom tabs (mobile). `/` → `/day/<today>`. Empty dashboard placeholder.

- [x] **M2.11 Web: settings page** · M · §8.1
  - Profile, timezone (searchable IANA list), password change, email change, log out everywhere, delete account (password confirmation). Export button arrives in M7.6.

- [x] **M2.12 Auth end-to-end** · S · §12
  - Playwright: register → read link from Mailpit → verify → log in → empty dashboard; log out; forgot password → reset → log in.

---

## M3 — Food library

**Goal:** users can build their private food library.

**Done when:** foods can be created, searched, edited and archived, shared calculator tests pass, and isolation tests pass.

- [x] **M3.1 NutritionCalculator** · M · §4
  - In `@ember/shared/nutrition`: allowed units per food/recipe, base amount, per-100 scaling, recipe computation (effective cooked weight, per-100, serving size, per serving, total), kcal from macros, rounding helpers. decimal.js throughout.
  - `test-vectors.json` with cases for every unit, recipes (automatic and fixed weight, `ml` ingredients), and rounding (2 × 60 g egg at 143 kcal → exactly 171.6).
  - Recipe math is pure, so it is built and tested now even though recipes ship in M6.

- [x] **M3.2 Food schemas** · S · §3.2, §4.1, §6.3
  - Shared Zod schemas: food create/update, food response, list query (`q`, `kind`, `archived`, `page`, `size`), paginated list.
  - Rules: limits, macro sum ≤ 101 for `g` foods only, label requires size, default unit = base unit or `piece`, `calories100: null` → filled from macros.

- [x] **M3.3 Foods repository and service** · L · §3.2, §5
  - `FoodsRepository` (every method takes `userId`) and the ESLint `no-restricted-imports` rule that keeps the Drizzle client inside `*.repository.ts`.
  - `FoodsService`: create (limit 5,000 active), get, update (kind immutable), archive, restore (`409` if name taken), search (case-insensitive substring, `last_used_at DESC NULLS LAST`, then name, paginated).
  - `23505` → `409 duplicate-name` (shared namespace with recipes).
  - The food-in-use check (base-unit change, piece-size removal) is written here as a repository query; it is fully exercised in M6.2.

- [x] **M3.4 Foods controller and tests** · M · §6.3
  - `GET /foods`, `GET /foods/{id}`, `POST /foods`, `PUT /foods/{id}`, `DELETE /foods/{id}`, `POST /foods/{id}/restore`.
  - Integration and isolation tests for every route.

- [x] **M3.5 Web: UI primitives** · M · §8.2, §8.4 ∥
  - `Button`, `Input`, `Dialog` (modal on desktop), `Sheet` (full screen on mobile), `Toast`, `ProgressBar`; 44 px touch targets, visible focus, keyboard navigation in dialogs.

- [x] **M3.6 Web: foods page and food form** · L · §8.1
  - `/foods`: search (debounced 200 ms), filter (foods / recipes / archived), list, restore for archived items, create button.
  - `/foods/new`, `/foods/[id]`: `FoodForm` with kcal-from-macros hint, 15% mismatch warning, piece size and label, default unit selector.
  - Unit tests for form validation.

---

## M4 — Logging and dashboard

**Goal:** the core loop. Log a food in three taps and see the day's totals.

**Done when:** logging "2 eggs" to Breakfast updates totals instantly, editing the egg food does not change it, and undo works without a server round trip.

- [x] **M4.1 Entry creation** · L · §3.4, §4, §6.4
  - Shared schemas for entries and the day response.
  - `EntriesRepository`; `EntriesService.create` for foods: unit check, snapshot, totals via `NutritionCalculator`, base amount ≤ 100,000, date bounds in the user's timezone, 100 entries per day, `409 food-archived`, `position` = max + 1, update `last_used_at`.
  - `POST /entries/quick` (macros default to 0).
  - Recipe entries come in M6.3.

- [x] **M4.2 Day endpoint** · M · §6.4
  - `GET /entries/day/{date}`: all four meals always present, entries with `units`, meal and day totals summed from stored values, `goal: null` (filled in M5.1).

- [x] **M4.3 Edit and delete** · M · §3.4, §6.4
  - `PATCH /entries/{id}`: type-specific fields (`400` for fields not allowed for that entry type), recalculation from the snapshot, move between meals and dates.
  - `DELETE /entries/{id}`.
  - Test: editing the food after logging changes nothing in the entry or the day totals.

- [x] **M4.4 Copy** · M · §3.4, §6.4
  - `POST /entries/copy`: meal or whole day, appended, snapshots copied as-is, `last_used_at` updated for non-archived foods, same-source-and-target rejected, daily limit respected.

- [x] **M4.5 Recent foods** · S · §6.3 ∥
  - `GET /foods/recent`: non-archived foods and recipes by `last_used_at`, default 10, max 20.

- [x] **M4.6 Web: dashboard** · L · §3.5, §8.2
  - `/day/[date]`: `DateNavigator` (arrows, Today, calendar, date bounds), `DailySummary` and `MacroProgress` (consumed only until M5), `MealSection`, `EntryRow`.
  - Two columns from 768 px, single column below.

- [x] **M4.7 Web: add food flow** · L · §8.3
  - `AddFoodDialog`: autofocused search, recent foods, results with recipe badge, "Create '…'" with a compact food form that returns to the quantity step.
  - `QuantityInput`: unit selector limited to valid units, default unit pre-selected, `inputmode="decimal"`, live preview from the shared calculator.
  - Optimistic create in the `['day', date]` cache, replaced by the server response.

- [x] **M4.8 Web: edit, quick add and undo** · M · §8.3
  - Edit sheet for food entries (quantity, unit, meal, date) and `QuickEntryForm` for quick entries.
  - Deferred delete: remove from cache, `UndoToast` for 5 s, send `DELETE` on close, flush with `keepalive` on `visibilitychange` / `pagehide`, restore on failure.
  - Unit tests: undo sends no request; closing the toast sends exactly one.

- [x] **M4.9 Web: copy menus** · S · §8.3
  - Meal menu: "Copy from yesterday", "Copy from date…"; day menu: copy a whole day.

- [x] **M4.10 Logging end-to-end** · S · §12
  - Playwright: create Egg (60 g piece) → log 2 pieces to Breakfast → 172 kcal shown → edit the food → entry unchanged → delete and undo.

---

## M5 — Goals

**Goal:** the dashboard shows progress against date-effective goals.

**Done when:** the dashboard shows remaining calories and progress, and changing goals leaves past days unchanged.

- [x] **M5.1 Goals API** · M · §3.6, §6.5
  - Repository and service: goal for a date, replace on same `effectiveFrom`, date bounds, default effective date = today in the user's timezone.
  - `GET /goals`, `GET /goals/current`, `PUT /goals`, `DELETE /goals/{id}`; goal added to the day response.
  - Tests: changing goals effective today leaves yesterday's goal unchanged; isolation tests.

- [x] **M5.2 Web: goals page** · M · §3.6
  - `/goals`: form with effective date and the 4/4/9 consistency hint; history list with delete.

- [x] **M5.3 Web: dashboard progress and first-login prompt** · S · §3.5
  - Remaining calories (red + label when over), macro progress bars, prompt to set goals when the user has none.

---

## M6 — Recipes

**Goal:** composite foods that recalculate live and log by grams or servings.

**Done when:** a recipe logged as 1 serving matches the hand-calculated value, and a food edit that would break a recipe is rejected.

- [x] **M6.1 Recipe CRUD** · L · §3.3, §6.3
  - Shared recipe schemas (request, response with `computed`).
  - `RecipesService`: 1–50 ingredients, same user, `kind = FOOD`, allowed unit per food, archived food only if already in this recipe, `cookedWeightG: null` = automatic, servings ≤ 100.
  - `GET /foods/{id}` returns ingredients (with names and archived flags) and computed values.
  - Isolation tests: another user's food as an ingredient → `404`.

- [x] **M6.2 Food-in-use rules** · M · §3.2, §5
  - Enforce on `PUT /foods/{id}`: base-unit change or removing a piece size used in pieces → `409 food-in-use` with the recipe list; changing values is allowed.
  - Tests for both rules, including recipes that are archived.

- [x] **M6.3 Recipe entries** · M · §4, §6.4
  - Snapshot for recipes (computed per-100, serving size, base unit `g`); units `g` and `serving`.
  - Tests: 1 serving = cooked weight ÷ servings; with automatic weight, an ingredient edit changes new entries only.
  - Extend the account-deletion test with recipes.

- [x] **M6.4 Web: recipe form** · L · §8.1, §8.2
  - `/recipes/new`, `/recipes/[id]`: ingredient picker (non-archived foods), quantity and unit per line, automatic vs fixed cooked weight, servings, live totals per 100 g / per serving / total.
  - Show the `food-in-use` error on the food form with links to the affected recipes.

- [x] **M6.5 Web: logging recipes** · S · §3.4
  - `QuantityInput` offers `g` and `serving` for recipes; recipe badge in search and recents.

---

## M7 — Statistics, import and export

**Goal:** trends over time, moving food libraries between accounts, and full data export.

**Done when:** week, month and 3-month views render correctly, and an exported file re-imports cleanly into a new account.

- [x] **M7.1 Stats endpoint** · M · §3.7, §6.6
  - One SQL query: `generate_series`, `LEFT JOIN` on daily sums, `LATERAL` goal per day; summary per §3.7 definitions (`daysWithGoal`, nullable `averages` / `averageGoal`); max 366 days.
  - Tests: averages ignore empty days; days without a goal are left out of within-goal; quick adds without macros count as 0 g.

- [x] **M7.2 Web: statistics page** · L · §3.7, §8.2
  - `/stats`: Week / Month / 3 Months tabs, arrows by one period, `CaloriesBarChart` (bars + stepped goal line with gaps), weekly bars via `weekBuckets` for 3 months, summary ("18 of 21 days").
  - Tap a day bar → `/day/[date]`; tap a week bar → Week view ending on that week's last day.

- [x] **M7.3 Import format and preview** · L · §7 ∥ (needs only M3)
  - Shared `ImportFormatV1` schema reusing the food rules; unknown fields ignored.
  - `POST /foods/import/preview`: raw JSON body, `413` / `400` on oversize or malformed JSON; groups new / duplicates (side by side, recipe warnings) / invalid (index, name, reasons); recipe-name match and in-file duplicates are invalid; limit check.

- [x] **M7.4 Import commit and food export** · M · §7
  - `POST /foods/import?duplicateStrategy=`: re-validate, one transaction, Skip / Update (full replace, in-use violations reported as invalid), counts.
  - `GET /foods/export` with the filename date in the user's timezone.
  - Tests: Skip leaves existing foods; Update overwrites; a failed write saves nothing; export → import into a new account round-trips.

- [x] **M7.5 Web: import and export** · M · §8.1
  - `/foods/import`: upload or paste, `ImportPreview` (three collapsible groups with counts), strategy toggle, confirm, result counts. Export button on `/foods`.

- [x] **M7.6 Account export** · M · §7 ∥
  - `GET /account/export`: profile, all foods (archived too), recipes with ingredients, all entries, all goals. Settings button.

- [x] **M7.7 Privacy page** · S · §9 ∥
  - `/privacy`: what is stored, processors, retention, export and deletion. Linked from register and settings.

---

## M8 — Production

**Goal:** Ember is live, backed up and monitored.

**Done when:** the app is live on HTTPS, a backup restore has been tested, and the full E2E flow passes on desktop and mobile viewports.

- [x] **M8.1 Finalize images and compose** · S · §11
  - Review the M1.8 Dockerfiles and compose file: memory limits, healthchecks, log rotation, `start_period`.

- [ ] **M8.2 VPS setup** · M · §11
  - Non-root user, SSH keys only, `ufw` (22, 80, 443), `unattended-upgrades`, Docker Engine + Compose, clone to `/opt/ember`, `.env` with real secrets (hex database password).
  - Write the steps into `README.md` as a runbook.
  - Repo part done: `deploy/setup-server.sh` (tested twice in an Ubuntu 24.04 container) and the README runbook. **Waiting:** run it on the VPS and do the first deploy.

- [ ] **M8.3 Domain and email** · S · §11
  - DNS records; SMTP provider sender verification (SPF, DKIM, DMARC); send a real verification email and check it lands in the inbox.
  - Repo part done: DNS and email steps in the README runbook, and `node dist/mail/send-test-email.js` in the API image (tested against Mailpit in dev and in the production container). **Waiting:** an SMTP provider, the DNS records, and the inbox check.

- [ ] **M8.4 Backups** · M · §11
  - `deploy/backup.sh`, cron at 03:00, rclone `crypt` remote, 14-day retention locally and remotely.
  - **Restore test** into a scratch database; record the date in the README.
  - Repo part done: `deploy/backup.sh` (crypt copy, retention on both sides, failure cleanup, optional heartbeat ping) and `deploy/restore-test.sh`, tested on the local production stack with a test crypt remote, plus a full restore drill; runbook in README. **Waiting:** bucket, rclone remote and cron on the server, and the restore test there.

- [ ] **M8.5 Monitoring** · S · §11
  - Uptime monitor on `/api/health`; confirm log rotation works.
  - Repo part done: monitoring steps in the README runbook (keyword monitor on `/api/health`, backup heartbeat, log and disk checks); rotation settings (10 MB × 3) confirmed on every container with `docker inspect`. **Waiting:** the uptime monitor, and the log-file check on the server.

- [ ] **M8.6 Full end-to-end in CI** · M · §12
  - Playwright on `main` against the production compose stack with Mailpit: register → verify → goals → food → log 2 eggs → totals → undo → stats, on desktop and mobile viewports, failing on CSP violations.
  - Repo part done: `e2e/tests/journey.spec.ts` runs that journey through the UI only (passes locally on desktop and mobile against the production stack); the CI `e2e` job also runs `deploy/backup.sh` and `deploy/restore-test.sh` against the stack; workflow checked with actionlint. **Waiting:** a push to `main`, so the job runs on GitHub.

- [ ] **M8.7 Accessibility, responsive pass and launch** · M · §8.4
  - axe checks in Playwright, keyboard-only walkthrough, 44 px targets, colour not the only signal.
  - Launch checklist: Swagger/docs not exposed, rate limits on, `__Host-` cookie set, security headers present (check with a header scanner), backup restored once, first deploy done.
  - Repo part done: `e2e/tests/a11y.spec.ts` (axe on every page and dialog, touch targets, keyboard-only logging); fixes it found (accent contrast, dialog autofocus, three small targets); smoke tests for the `__Host-` cookie, hidden API docs and the HTTPS redirect; `deploy/launch-check.sh` for the live site; launch checklist in the README. **Waiting:** the first deploy, then the checklist on the live site.

---

## Must-have tests by task

Every must-have case from §12 has an owner task, so none is forgotten.

| Must-have test (§12) | Written in |
| --- | --- |
| Editing a food doesn't change logged entries or totals | M4.3 |
| 2 × 60 g egg at 143 kcal/100 g = exactly 171.6 kcal | M3.1 |
| Recipe by serving uses cooked weight ÷ servings; automatic weight changes only new entries | M6.3 |
| Food-in-use rules reject base-unit change and piece-size removal | M6.2 |
| Goals changed today leave yesterday unchanged | M5.1 |
| Stats ignore empty days; days without goal excluded from within-goal | M7.1 |
| "Today" follows the user's timezone | M1.2 (helper), M5.1 (API default) |
| Import Skip / Update / recipe-name / no partial writes | M7.3, M7.4 |
| Archived foods hidden from search and recents, kept in entries and recipes | M3.4, M4.5, M6.1 |
| Undo sends nothing; closing the page sends the pending delete | M4.8 |
| Registration gives the same response for existing emails | M2.5 |
| Unverified users get `403`; verify link unlocks | M2.6 |
| Reset token single use, 1 h expiry, ends sessions | M2.7 |
| Log out everywhere; password change keeps only current session | M2.6, M2.8 |
| CSRF header and `Origin` checks | M1.6 |
| Account deletion leaves no rows | M2.8, extended in M6.3 |

## Risks to watch

| Risk | Where it shows up | Mitigation |
| --- | --- | --- |
| CSP nonce breaks pages in production builds | M1.7, M1.8 | Playwright smoke test fails on any CSP violation from M1 onward |
| drizzle-kit doesn't emit the exact partial index or CHECKs | M1.5 | Compare with §5 and hand-edit the migration; integration tests on constraints |
| Shared package consumed differently by Nest and Next | M1.2, M1.8 | ESM everywhere; both apps import it in M1 |
| Floating-point drift in nutrition math | M3.1 | decimal.js only; test vectors with exact expected values |
| Timezone bugs around midnight | M1.2, M4.1, M5.1 | One `todayInTimeZone` helper; tests in far-ahead and far-behind zones |
| Rate limits keyed on Caddy's IP | M2.4 | `trust proxy` = 1 from M1.4; integration test with `X-Forwarded-For` |
| Email deliverability at launch | M8.3 | Verify SPF/DKIM/DMARC before inviting users |
