# Ember — Project Specification

Revision 2 · Dec 2, 2026

## 1. Overview

Ember is a public, minimalist, responsive web app that makes logging calories and macronutrients as fast as possible. Users build their own food library, log what they eat by weight, volume or pieces, and track progress against daily goals.

**Goals**

- Log a food in a few taps, without scales for most foods (pieces and portions are first-class units).
- See today's calories, macros and remaining budget at a glance.
- Review and edit any past day, and see trends over 1 week, 1 month and 3 months.
- Keep every user's data strictly private.

**Design principles**

- Simplicity over features: every screen answers one question.
- History never changes silently: logged entries keep the nutrition values they had when logged.
- Speed: recent foods first, copy previous meals, quick-add calories.
- One source of truth: validation rules, units and nutrition math are written once and shared by the frontend and backend.

**In scope for v1**

- Public registration with email verification, password reset and email change.
- Personal food library (per 100 g or 100 ml, optional piece size), recipes (composite foods).
- Daily log grouped into four meals, with editing and deleting.
- Date-effective calorie and macro goals.
- Dashboard, statistics with bar charts, and history.
- JSON import and export of food items; full account data export.
- Light theme only, responsive for desktop and mobile.

**Out of scope for v1**

- Predefined food database or external food APIs.
- Barcode scanning, photo recognition, social features.
- Dark theme, native mobile apps.
- Recipes in import/export (planned for format version 2).
- Weight/body tracking, micronutrients, water tracking.

## 2. Technology stack and architecture

The app is a Next.js frontend talking to a NestJS REST API over the same domain, with PostgreSQL for storage, all running in Docker Compose behind Caddy on a Contabo VPS. Both apps are TypeScript and live in one pnpm monorepo with a shared package.

```mermaid
flowchart LR
  Browser["Browser<br/>Desktop / mobile"] -->|HTTPS| Caddy
  subgraph VPS["Contabo VPS · Docker Compose"]
    Caddy["Caddy 2<br/>HTTPS, routing<br/>Ports 80, 443"] -->|all other routes| Web["Next.js web :3000<br/>Pages and UI"]
    Caddy -->|/api/*| API["NestJS API :8080<br/>REST, auth, sessions<br/>Nutrition math, import"]
    API -->|Drizzle ORM| DB[("PostgreSQL 18<br/>Data + sessions")]
  end
  API -->|emails| SMTP["SMTP provider<br/>EU region"]
```

Only Caddy is exposed to the internet; the web app, API and database talk over the internal Docker network, and the API sends email through an external SMTP provider.

| Layer | Technology | Notes |
| --- | --- | --- |
| Language | TypeScript everywhere | One language for web, API and shared code |
| Monorepo | pnpm workspaces | `apps/web`, `apps/api`, `packages/shared` |
| Shared code | `@ember/shared` | Zod schemas and types for every request and response, `NutritionCalculator`, unit rules, limits, date helpers |
| Frontend | Next.js 16 (App Router), React 19 | Pure frontend: no route handlers, no server-side data fetching |
| Styling | Tailwind CSS v4 | CSS-first config (`@theme` in `globals.css`), light theme only, mobile-first |
| Charts | Recharts 3 | Bar charts with a stepped goal line |
| Data fetching | TanStack Query v5 | Caching, optimistic updates for logging |
| Forms | React Hook Form + Zod 4 | Uses the same Zod schemas as the API |
| Dates | date-fns 4 + `@date-fns/tz` | Display and calendar math; "today" comes from the shared helper |
| Icons | lucide-react | Inline SVG, no icon fonts |
| Runtime | Node.js 26 LTS | API and web containers |
| Backend | NestJS 12 (Express adapter) | ESM-only; global prefix `/api` |
| Persistence | Drizzle ORM + node-postgres | Repositories per feature; SQL-like query builder |
| Migrations | drizzle-kit | Generated SQL files, committed and reviewed |
| Validation | Zod 4 via a global `ZodValidationPipe` | Every body, query and path parameter validated against the shared schemas |
| Decimal math | decimal.js | No floating-point arithmetic on nutrition values |
| Auth | Own session module | Opaque session token in an HttpOnly cookie, hashed in a `sessions` table |
| Password hashing | argon2id (`@node-rs/argon2`) | Prebuilt binaries, works on Alpine |
| Email | Nodemailer over SMTP | Verification, password reset, email change |
| Rate limiting | Own `RateLimitGuard` | `@RateLimit(...)` rules per endpoint, keyed by IP, IP + email, email or user; fixed windows in memory |
| Security headers | helmet (API), Next.js proxy (CSP nonce), Caddy (HSTS etc.) | See section 9 |
| Logging | nestjs-pino | JSON logs with redaction |
| Scheduled jobs | `@nestjs/schedule` | Daily cleanup of expired sessions, tokens and unverified accounts |
| Health | `@nestjs/terminus` | `GET /api/health` checks the database |
| Database | PostgreSQL 18 | Single database; native `uuidv7()` for primary keys |
| Reverse proxy | Caddy 2 | Automatic HTTPS, routes `/api/*` to the API |
| Hosting | Docker Compose on a Contabo VPS | Four containers |
| Tests | Vitest, Testcontainers, supertest, Playwright | See section 12 |

**Versions.** The majors above are the minimum. At project start, pin the latest stable release of each and commit the lockfile. TypeScript is pinned to 6.0.x: typescript-eslint supports only `<6.1`, and TypeScript 7 (the native compiler) has no classic compiler API for linters and the Nest CLI yet.

**Request routing.** Caddy serves everything on one domain. Requests to `/api/*` go to the API container (port 8080); all other requests go to the Next.js container (port 3000). Because both share one origin, the session cookie works without CORS and can be `SameSite=Lax`. The API never sends CORS headers.

**Type sync.** Request and response shapes are Zod schemas in `@ember/shared`. The API validates requests with them and types its responses with them; the frontend uses the same types and schemas. Any contract change is a compile error on both sides, with no code generation step.

**Where the math runs.** The API is the source of truth: it computes and stores every entry's totals. The frontend imports the same `NutritionCalculator` from `@ember/shared` only for live previews (quantity input, recipe form, optimistic updates); server responses always replace preview values.

## 3. Features

### 3.1 Authentication and accounts

- **Registration** with email, password, display name and timezone (detected from the browser, editable later). Password 10–128 characters, not on the common-password list and not equal to the email. Emails are trimmed, lowercased and unique.
- **Registration never reveals whether an email is taken.** The response is always "Check your email". For a new email, an unverified account is created and a verification link is sent. For an existing email, no account is created and the address receives a "You already have an account" email with login and password-reset links. Registration does not log the user in.
- **Email verification.** The link is valid for 24 hours and works once; requesting a new link invalidates the previous one. Unverified users can log in, but only see a "Verify your email" screen (resend link, log out, delete account); every other API call returns `403`. Resending is rate limited.
- **Unverified accounts** are deleted automatically 7 days after registration.
- **Verification can be switched off** with `EMAIL_VERIFICATION=off` (the default until an email provider is set up). Then any valid email is enough: the account is created verified, no confirmation email is sent, and the web app logs the user in right after registering. Registration still answers the same way for a taken email (the existing account keeps its password, so the automatic login fails and the page points to login). Accounts made while verification was required are marked verified when they log in. `EMAIL_VERIFICATION=required` restores the flow above.
- **Login** with email and password. Every login creates a new session (any previous session cookie in that browser is replaced). The browser gets an HttpOnly, Secure, SameSite=Lax cookie with a 30-day lifetime; the session expires after 30 days without activity and is extended on use (at most once per day).
- **Logout** ends the current session. **Log out everywhere** ends all of the user's sessions.
- **Password reset.** "Forgot password" sends a link valid for 1 hour. The response is always the same whether or not the email exists. Resetting ends all sessions and also marks the email as verified (the user proved they own it).
- **Account settings:**
  - Change display name and timezone.
  - Change password (requires current password; ends all other sessions).
  - Change email (requires password). A confirmation link valid for 24 hours goes to the new address, and the old address is notified. The email changes only when the link is confirmed. If the new address already belongs to an account, the response is the same and that address is told it already has an account.
  - Export all my data (JSON download, section 7).
  - Delete account (requires password; deletes all data permanently and ends all sessions).

### 3.2 Food library

Each user has a private library of food items.

- **Fields:** name (required, 1–100 characters, trimmed), optional note (up to 200), base unit (`g` or `ml`), calories, protein, carbohydrates and fat per 100 of the base unit, up to 2 decimals.
- **Value limits:** calories 0–1,000; each macro 0–100 per 100 g, or 0–200 per 100 ml. For `g` foods, protein + carbs + fat must not exceed 101 g per 100 g (1 g of tolerance for label rounding). The combined limit does not apply to `ml` foods, because dense liquids such as honey exceed 100 g per 100 ml.
- **Piece size (optional).** Any food can define one piece or portion: a label ("egg", "slice", "can") and its size in the base unit, greater than 0 and up to 10,000 ("1 egg = 60 g", "1 can = 330 ml"). A label requires a size.
- **Default log unit:** the base unit, or `piece` if the food has a piece size. It defaults to the base unit. Foods you always count (eggs, fruit) should use `piece`.
- **Calories** are entered manually, matching the label. The form shows the value calculated from macros (4/4/9 kcal per g) next to the input and warns when they differ by more than 15%. If calories are left blank, they are filled from the macros.
- **Search** by name, case-insensitive, matching anywhere in the name, over foods and recipes. Results are ranked by most recently used, then alphabetically.
- **Names** are unique per user among non-archived foods and recipes together (case-insensitive): a food and a recipe cannot share a name.
- **Edit** any food, archived ones included. Edits never change past log entries (see snapshotting, section 4). The kind (food or recipe) cannot change.
- **Foods used in recipes.** If a food is an ingredient of any recipe (active or archived), its base unit cannot change, and its piece size cannot be removed while any recipe uses it in pieces. The error lists the affected recipes. Changing nutrition values or the piece size value is allowed; those recipes recalculate.
- **Delete** archives the food: hidden from search, lists and recent foods, kept for history and for existing recipes. Archived foods can be viewed and restored from a filter on the Foods page. Restoring fails if an active food or recipe now has the same name.
- **Limit:** 5,000 active foods and recipes per user.

### 3.3 Recipes (composite foods)

- A recipe has a name, an optional note, 1–50 ingredients (food + quantity in the food's base unit or in pieces), an optional **total cooked weight** in grams, and a **number of servings** (greater than 0, up to 100).
- **Cooked weight.** If left empty, the recipe uses the automatic weight: the sum of the ingredient weights, recalculated whenever the ingredients or their foods change. The user enters a fixed weight when cooking changes the weight (water loss or gain); clearing it returns to automatic.
- The app calculates the recipe's nutrition per 100 g of cooked dish, per serving and in total.
- Recipes appear in food search alongside foods (marked with a recipe badge) and can be logged in grams or servings. The default log unit is `serving` or `g`.
- Ingredients must be foods, not other recipes (no nesting). The same food may appear more than once.
- Recipe nutrition recalculates live when an ingredient food is edited. Past log entries keep their snapshotted values.
- Deleting a recipe archives it.
- **Archived ingredients.** An archived food cannot be added to a recipe but stays in recipes that already use it. When editing a recipe, an ingredient that references an archived food can be kept (and its quantity changed) only if that food was already an ingredient of this recipe.

### 3.4 Food logging

- Each day has four meals: **Breakfast, Lunch, Dinner, Snacks**.
- **Add entry:** pick a meal, search a food or recipe, enter a quantity and unit, confirm. Nutrition preview updates live as the quantity changes. Archived foods cannot be logged.
- **Units.** A food can be logged in its own base unit (`g` or `ml`; there is no conversion between them) and in `piece` if it has a piece size. A recipe can be logged in `g` or `serving`.
- **Quantities:** greater than 0, up to 3 decimals (so ⅓ serving is 0.333); the resulting amount must not exceed 100,000 g or ml.
- **Edit entry.** Food and recipe entries: change quantity, unit (among the units the snapshot allows), meal or date; nutrition is recalculated from the entry's own snapshot, not the current food. Quick-add entries: change label, calories, macros, meal or date.
- **Delete entry** with an undo option for 5 seconds. The entry disappears immediately; the delete request is sent only when the undo window closes (or earlier, if the page is being hidden or closed). Undo simply cancels the pending request, so nothing has to be re-created.
- **Quick add:** log raw calories (0–10,000) and optionally macros with a short label (1–100 characters), without creating a food. Macros left blank are stored as 0. Quick adds don't appear in recent foods.
- **Copy:** copy a meal or a whole day from another date into the selected date. Copied entries are added after the existing entries of the target meal, with their snapshots unchanged. Copying a meal onto itself, or a day onto the same date, is rejected. Copying twice creates duplicates; the user can delete them.
- **Recent foods:** the add dialog shows the 10 most recently logged non-archived foods and recipes before the user types anything. Logging and copying both count as use.
- **Dates:** entries can be logged from 2000-01-01 up to one year after today (in the user's timezone).
- **Limit:** 100 entries per day.

### 3.5 Dashboard (daily view)

- Date selector with previous/next arrows, a "Today" button and a calendar picker. Any date in the allowed range can be opened and edited.
- **Summary card:** calories consumed, calorie goal, remaining (shown in red, with a label, if over). Without a goal, only consumed calories are shown.
- **Macro bars:** protein, carbs and fat consumed versus goal, in grams, with a progress bar each (grams only, without a goal).
- **Meals list:** each meal with its entries and meal subtotal; an add button per meal.

### 3.6 Goals

- Goals: daily calories (500–10,000), protein (0–1,000 g), carbs (0–2,000 g), fat (0–1,000 g), whole numbers.
- Goals are **date-effective**: saving new goals creates a record effective from a chosen date (default today in the user's timezone, allowed range as for entries). Each day uses the latest goal whose effective date is on or before it. Saving a goal for a date that already has one replaces it.
- The goals page shows the current goal and a list of past and future goal changes, each deletable.
- The form shows how many calories the macro goals add up to (4/4/9) next to the calorie goal, as a consistency hint.
- New users are prompted to set goals on first login; until then the dashboard shows totals without remaining/progress.

### 3.7 Statistics and history

- Period tabs: **Week** (7 days), **Month** (30 days), **3 Months** (91 days, exactly 13 weeks), each ending on the selected date (default today), with arrows to move back or forward by one period.
- **Bar chart** of daily calories, with that day's goal drawn as a stepped line (it changes where the goal changes, and has gaps on days without a goal).
- **3 Months** shows 13 weekly bars. Each week is 7 consecutive days, counted back from the period's end date. A bar's value is the average calories over the logged days in that week (no bar if none). The goal line shows the average goal over the days in that week that have a goal.
- **Summary:** average daily calories, protein, carbs and fat; the average goal; the number of days logged; and days within goal, shown as "18 of 21 days".
- **Definitions:**
  - A day is **logged** if it has at least one entry, including quick adds.
  - Averages count only logged days. The average goal counts only logged days that have a goal.
  - A day is **within goal** when it is logged, has a goal, and its calories are within ±10% of that goal. Days without a goal are left out of the within-goal count and its total.
  - Quick adds without macros count as 0 g.
- **History:** tapping a daily bar opens that day's dashboard; tapping a weekly bar opens the Week view ending on that week's last day.

### 3.8 Import and export

- Import food items from a JSON file or pasted JSON, with a preview step before anything is saved.
- Export the food library (non-archived foods) to the same JSON format.
- Export all account data (profile, foods, recipes, entries, goals) from Settings.
- Formats and flow are specified in section 7.

## 4. Calculation rules

All nutrition math lives in one module, `NutritionCalculator` in `@ember/shared`. The API uses it to compute stored values; the web app uses it only for previews. Shared test vectors (section 12) run against it.

**Numbers.** Calculations use decimal.js, never JavaScript floating point. The database returns `NUMERIC` values as strings, and they are parsed straight into decimals. Rounding is half-up and happens only when a value is stored or displayed, never in between. Stored values have 2 decimals; quantities have 3.

**Step 1: convert the logged quantity to an amount in the base unit.**

| Logged unit | Allowed for | Base amount |
| --- | --- | --- |
| `g` | Foods with base unit `g`; all recipes | quantity |
| `ml` | Foods with base unit `ml` | quantity |
| `piece` | Foods with a piece size | quantity × piece size |
| `serving` | Recipes | quantity × serving size (= cooked weight ÷ servings) |

There is no conversion between `g` and `ml` for foods.

**Step 2: scale each nutrient from its per-100 value.**

```
nutrient = nutrient_per_100 × (base amount / 100)
```

Example: an egg food has 143 kcal per 100 g and a piece size of 60 g. Logging 2 pieces gives a base amount of 120 g and 143 × 1.2 = 171.6 kcal.

**Recipes.**

```
effective cooked weight = cooked_weight_g if set, else the sum of the ingredient base amounts
recipe_per_100          = (sum of ingredient nutrients / effective cooked weight) × 100
serving size            = effective cooked weight / servings
```

Ingredient base amounts and nutrients use steps 1 and 2 with the current ingredient food (archived foods included). The automatic cooked weight treats 1 ml as 1 g. Recipe values are computed on read and never stored.

**Snapshotting.** When an entry is created, it copies the food's name, base unit, per-100 values, piece size and piece label. For a recipe it copies the name, the computed per-100 g values and the serving size (base unit `g`), with 6 decimals so that re-calculating from the snapshot gives the same totals as logging did. The entry's totals are computed from that snapshot and stored, rounded to 2 decimals. Editing an entry's quantity or unit recalculates from the snapshot. Later changes to the food or recipe never touch existing entries. Copying an entry copies its snapshot and totals as they are.

**Quick-add entries** store their calories and macros directly as totals, with no per-100 values.

**Calories from macros** (hint and fallback only):

```
kcal = 4 × protein + 4 × carbs + 9 × fat
```

**Daily and meal totals** are the sum of the stored entry totals, so a total always equals the sum of its rows. **Remaining calories** = goal − consumed (may be negative).

**Display.** Calories are shown as whole numbers and macros with one decimal, rounded half-up. A displayed total is the rounded sum, so it can differ by 1 from the sum of the rounded rows.

**Goal for a date** is the goal record with the latest `effective_from` on or before that date. No record means no goal.

**Statistics** follow the definitions in section 3.7. The API returns per-day values; weekly grouping for the 3-month view uses the shared helper `weekBuckets(from, to)`, so the frontend and the tests use the same grouping.

**Dates and "today".** Every entry has a `log_date` (calendar date, no time). "Today" always means today in the user's timezone setting, computed by the shared helper `todayInTimeZone(tz)`. The web app uses it for navigation; the API uses it for defaults and limits (current goal, default effective date, the allowed date range, export file names). Changing the timezone never moves existing entries. The database driver reads `DATE` columns as `YYYY-MM-DD` strings, never as JavaScript `Date` objects, to avoid timezone shifts.

### 4.1 Validation rules and limits

All limits live in `@ember/shared/limits.ts`; the Zod schemas and the API services read them from there.

| Item | Rule |
| --- | --- |
| Password | 10–128 characters; not one of the ~9,000 passwords of 10+ characters in a top-100,000 leaked-password list (SecLists, compared case-insensitively); not equal to the email |
| Display name | 1–60 characters, trimmed |
| Timezone | A valid IANA timezone name |
| Food name | 1–100 characters, trimmed; unique among active foods and recipes (case-insensitive) |
| Note | Up to 200 characters |
| Calories per 100 | 0–1,000 |
| Each macro per 100 | 0–100 (`g` foods), 0–200 (`ml` foods) |
| Macros combined | ≤ 101 g per 100 g (`g` foods only) |
| Piece size | > 0 and ≤ 10,000 in the base unit; label up to 30 characters, requires a size |
| Recipe | 1–50 ingredients; servings > 0 and ≤ 100; cooked weight > 0 and ≤ 100,000 g if set |
| Entry quantity | > 0, up to 3 decimals; base amount ≤ 100,000 |
| Quick add | Label 1–100 characters; calories 0–10,000; macros 0–1,000 g each |
| Log and goal dates | From 2000-01-01 to today + 365 days |
| Goals | Calories 500–10,000; protein 0–1,000; carbs 0–2,000; fat 0–1,000 |
| Per user | 5,000 active foods and recipes; 100 entries per day |
| Import | File ≤ 1 MB; 1–1,000 foods |
| Statistics range | ≤ 366 days |

## 5. Database schema

Seven tables, all owned by a user. Every query on user data filters by `user_id`. Primary keys are UUIDv7 (`uuidv7()` in PostgreSQL 18, which keeps them time-ordered); timestamps are `TIMESTAMPTZ`.

| Table | Purpose | Key relationships |
| --- | --- | --- |
| `users` | Accounts and settings | Parent of everything else (`ON DELETE CASCADE`) |
| `sessions` | Login sessions | `user_id` → `users` |
| `auth_tokens` | Email verification, password reset and email change tokens | `user_id` → `users` |
| `foods` | Food items and recipes (`kind` = `FOOD` or `RECIPE`) | `user_id` → `users` |
| `recipe_ingredients` | Ingredients of a recipe | `recipe_id` → `foods`, `food_id` → `foods` |
| `food_entries` | Daily log entries with nutrition snapshot | `user_id` → `users`, `food_id` → `foods` (nullable) |
| `goals` | Date-effective daily goals | `user_id` → `users` |

The schema is defined with Drizzle in `apps/api/src/db/schema.ts`. `drizzle-kit generate` writes SQL migrations to `apps/api/drizzle/`; they are committed and reviewed like code. The first migration must produce the SQL below. Migrations run in a separate step before the API starts (section 11).

```sql
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuidv7(),
  email           VARCHAR(254) NOT NULL,               -- stored trimmed and lowercased
  password_hash   VARCHAR(255) NOT NULL,               -- argon2id encoded string
  display_name    VARCHAR(60)  NOT NULL,
  timezone        VARCHAR(64)  NOT NULL DEFAULT 'UTC', -- IANA name, validated by the API
  email_verified  BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX ux_users_email ON users (lower(email));

CREATE TABLE sessions (
  id            VARCHAR(64) PRIMARY KEY,               -- SHA-256 (hex) of the cookie token
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL
);
CREATE INDEX ix_sessions_user ON sessions (user_id);
CREATE INDEX ix_sessions_expires ON sessions (expires_at);

CREATE TABLE auth_tokens (
  id          UUID PRIMARY KEY DEFAULT uuidv7(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        VARCHAR(20) NOT NULL CHECK (type IN ('VERIFY_EMAIL','RESET_PASSWORD','CHANGE_EMAIL')),
  token_hash  VARCHAR(64) NOT NULL,                    -- SHA-256 of the token, never the token itself
  new_email   VARCHAR(254),                            -- CHANGE_EMAIL only
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((type = 'CHANGE_EMAIL') = (new_email IS NOT NULL))
);
CREATE UNIQUE INDEX ux_auth_tokens_hash ON auth_tokens (token_hash);
CREATE INDEX ix_auth_tokens_user_type ON auth_tokens (user_id, type);

CREATE TABLE foods (
  id              UUID PRIMARY KEY DEFAULT uuidv7(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind            VARCHAR(10) NOT NULL CHECK (kind IN ('FOOD','RECIPE')),
  name            VARCHAR(100) NOT NULL,
  note            VARCHAR(200),
  base_unit       VARCHAR(2) NOT NULL CHECK (base_unit IN ('g','ml')),
  -- per-100 values: required for FOOD, NULL for RECIPE (computed from ingredients)
  calories_100    NUMERIC(9,2) CHECK (calories_100 BETWEEN 0 AND 1000),
  protein_100     NUMERIC(9,2) CHECK (protein_100 BETWEEN 0 AND 200),
  carbs_100       NUMERIC(9,2) CHECK (carbs_100 BETWEEN 0 AND 200),
  fat_100         NUMERIC(9,2) CHECK (fat_100 BETWEEN 0 AND 200),
  piece_size      NUMERIC(9,2) CHECK (piece_size > 0 AND piece_size <= 10000),
  piece_label     VARCHAR(30),
  default_unit    VARCHAR(10) NOT NULL CHECK (default_unit IN ('g','ml','piece','serving')),
  cooked_weight_g NUMERIC(9,2) CHECK (cooked_weight_g > 0 AND cooked_weight_g <= 100000), -- RECIPE only; NULL = automatic
  servings        NUMERIC(6,2) CHECK (servings > 0 AND servings <= 100),                  -- RECIPE only
  last_used_at    TIMESTAMPTZ,
  archived_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_foods_food_shape CHECK (kind = 'RECIPE' OR (
    calories_100 IS NOT NULL AND protein_100 IS NOT NULL AND carbs_100 IS NOT NULL AND fat_100 IS NOT NULL
    AND cooked_weight_g IS NULL AND servings IS NULL
    AND (default_unit = base_unit OR (default_unit = 'piece' AND piece_size IS NOT NULL)))),
  CONSTRAINT ck_foods_recipe_shape CHECK (kind = 'FOOD' OR (
    base_unit = 'g' AND servings IS NOT NULL
    AND calories_100 IS NULL AND protein_100 IS NULL AND carbs_100 IS NULL AND fat_100 IS NULL
    AND piece_size IS NULL AND piece_label IS NULL
    AND default_unit IN ('g','serving'))),
  CONSTRAINT ck_foods_piece_label CHECK (piece_label IS NULL OR piece_size IS NOT NULL),
  CONSTRAINT ck_foods_macro_sum CHECK (kind = 'RECIPE' OR base_unit = 'ml'
    OR protein_100 + carbs_100 + fat_100 <= 101)
);
CREATE UNIQUE INDEX ux_foods_user_name_active ON foods (user_id, lower(name)) WHERE archived_at IS NULL;
CREATE INDEX ix_foods_user_recent ON foods (user_id, last_used_at DESC NULLS LAST);

CREATE TABLE recipe_ingredients (
  id          UUID PRIMARY KEY DEFAULT uuidv7(),
  recipe_id   UUID NOT NULL REFERENCES foods(id) ON DELETE CASCADE,
  food_id     UUID NOT NULL REFERENCES foods(id) ON DELETE CASCADE,  -- see note below
  quantity    NUMERIC(9,3) NOT NULL CHECK (quantity > 0),
  unit        VARCHAR(10) NOT NULL CHECK (unit IN ('g','ml','piece')),
  position    SMALLINT NOT NULL,
  UNIQUE (recipe_id, position)
);
CREATE INDEX ix_recipe_ingredients_food ON recipe_ingredients (food_id);

CREATE TABLE food_entries (
  id            UUID PRIMARY KEY DEFAULT uuidv7(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date      DATE NOT NULL CHECK (log_date >= DATE '2000-01-01'),
  meal          VARCHAR(10) NOT NULL CHECK (meal IN ('BREAKFAST','LUNCH','DINNER','SNACKS')),
  entry_type    VARCHAR(10) NOT NULL CHECK (entry_type IN ('FOOD','RECIPE','QUICK')),
  food_id       UUID REFERENCES foods(id) ON DELETE SET NULL,  -- NULL for QUICK
  -- snapshot (copied at creation; NULL for QUICK)
  name          VARCHAR(100) NOT NULL,
  base_unit     VARCHAR(2) CHECK (base_unit IN ('g','ml')),
  calories_100  NUMERIC(14,6),         -- 6 decimals: recipe values are long decimals
  protein_100   NUMERIC(14,6),
  carbs_100     NUMERIC(14,6),
  fat_100       NUMERIC(14,6),
  piece_size    NUMERIC(9,2),
  piece_label   VARCHAR(30),
  serving_size  NUMERIC(14,6),         -- recipes: effective cooked weight / servings
  -- what was logged (NULL for QUICK)
  quantity      NUMERIC(9,3) CHECK (quantity > 0),
  unit          VARCHAR(10) CHECK (unit IN ('g','ml','piece','serving')),
  base_amount   NUMERIC(9,2) CHECK (base_amount <= 100000),
  -- computed totals
  calories      NUMERIC(9,2) NOT NULL CHECK (calories >= 0),
  protein       NUMERIC(9,2) NOT NULL CHECK (protein >= 0),
  carbs         NUMERIC(9,2) NOT NULL CHECK (carbs >= 0),
  fat           NUMERIC(9,2) NOT NULL CHECK (fat >= 0),
  position      SMALLINT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_entries_food CHECK (entry_type <> 'FOOD' OR (
    base_unit IS NOT NULL AND calories_100 IS NOT NULL AND protein_100 IS NOT NULL
    AND carbs_100 IS NOT NULL AND fat_100 IS NOT NULL AND serving_size IS NULL
    AND quantity IS NOT NULL AND base_amount IS NOT NULL
    AND (unit = base_unit OR (unit = 'piece' AND piece_size IS NOT NULL)))),
  CONSTRAINT ck_entries_recipe CHECK (entry_type <> 'RECIPE' OR (
    base_unit = 'g' AND calories_100 IS NOT NULL AND protein_100 IS NOT NULL
    AND carbs_100 IS NOT NULL AND fat_100 IS NOT NULL AND serving_size IS NOT NULL
    AND piece_size IS NULL AND piece_label IS NULL
    AND quantity IS NOT NULL AND base_amount IS NOT NULL AND unit IN ('g','serving'))),
  CONSTRAINT ck_entries_quick CHECK (entry_type <> 'QUICK' OR (
    food_id IS NULL AND base_unit IS NULL AND calories_100 IS NULL AND protein_100 IS NULL
    AND carbs_100 IS NULL AND fat_100 IS NULL AND piece_size IS NULL AND piece_label IS NULL
    AND serving_size IS NULL AND quantity IS NULL AND unit IS NULL AND base_amount IS NULL))
);
CREATE INDEX ix_entries_user_date ON food_entries (user_id, log_date);

CREATE TABLE goals (
  id              UUID PRIMARY KEY DEFAULT uuidv7(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  effective_from  DATE NOT NULL CHECK (effective_from >= DATE '2000-01-01'),
  calories        INTEGER NOT NULL CHECK (calories BETWEEN 500 AND 10000),
  protein         INTEGER NOT NULL CHECK (protein BETWEEN 0 AND 1000),
  carbs           INTEGER NOT NULL CHECK (carbs BETWEEN 0 AND 2000),
  fat             INTEGER NOT NULL CHECK (fat BETWEEN 0 AND 1000),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, effective_from)
);
```

Database constraints are a safety net. The exact rules (for example the 100 g macro limit for `g` foods) live in the shared Zod schemas and the services.

**Rules enforced in the service layer** (not expressible as simple constraints):

- A recipe's ingredients must belong to the same user, have `kind = 'FOOD'`, and use a unit the food allows (its base unit, or `piece` if it has a piece size). An archived ingredient food is accepted only if it was already in that recipe.
- A food used as an ingredient cannot change its base unit, and cannot lose its piece size while an ingredient uses it in pieces (`409 food-in-use`).
- `piece` is only allowed when the food has a piece size; `serving` only for recipes; there is no `g`/`ml` conversion. Archived foods cannot be logged.
- Name uniqueness: a unique-index violation (Postgres error `23505`) becomes `409 duplicate-name`.
- Saving goals with an `effective_from` that already exists replaces that record.
- Per-user limits (section 4.1) are checked before inserts, inside the same transaction.
- Copy operations and ingredient lists verify that every referenced ID belongs to the user.
- New entries get `position` = current maximum in that date and meal + 1.

**Deleting a user.** `ON DELETE CASCADE` removes everything, including sessions and tokens. `recipe_ingredients.food_id` also cascades. The app never hard-deletes a food (deleting archives it), so that cascade only runs when an account is deleted. `NO ACTION` would not work: Postgres checks it inside the nested cascade from `users` to `foods`, while the ingredient rows still exist, so account deletion would fail. A dedicated test covers account deletion.

## 6. REST API

All endpoints live under `/api` (the NestJS global prefix), exchange JSON, and require a valid session unless marked public. The user is always taken from the session, never from the request, so a user can only reach their own data. Requests for another user's resource return `404`, not `403`, so IDs can't be probed.

**Conventions**

- Dates as `YYYY-MM-DD`; IDs as UUID strings; numbers as JSON numbers (stored precision: 2 decimals, quantities 3; not rounded for display).
- Every request and response body is a Zod schema in `@ember/shared`. Unknown fields in requests are rejected with `400` (the import file format is the exception: it ignores them).
- Errors use RFC 9457 problem details: `{ "type", "title", "status", "detail", "errors": [{ "field", "message" }] }`. The `type` values are stable, and the frontend switches on them:

| `type` | Status | When |
| --- | --- | --- |
| `/problems/validation` | 400 | Invalid body, query or path; `errors` lists the fields |
| `/problems/invalid-token` | 400 | Verification, reset or email-change token is unknown, used or expired |
| `/problems/unauthenticated` | 401 | No valid session; also clears the session cookie |
| `/problems/invalid-credentials` | 401 | Login failed ("Invalid email or password") |
| `/problems/email-not-verified` | 403 | Unverified user calling a protected endpoint |
| `/problems/csrf` | 403 | CSRF check failed |
| `/problems/not-found` | 404 | Missing, or owned by another user |
| `/problems/duplicate-name` | 409 | Name taken by an active food or recipe |
| `/problems/food-in-use` | 409 | Food edit would break recipes; includes `recipes: [{ id, name }]` |
| `/problems/food-archived` | 409 | Logging an archived food |
| `/problems/limit-reached` | 409 | A per-user limit from section 4.1 |
| `/problems/payload-too-large` | 413 | Body over 1 MB |
| `/problems/rate-limited` | 429 | Rate limit hit; `Retry-After` header set |
| `/problems/internal` | 500 | Unexpected error; details are logged, never returned |

- Status codes: `200` read/update, `201` create, `202` accepted (registration, email change), `204` no content, plus the error codes above.
- **CSRF.** Every request other than `GET`/`HEAD` must carry the header `X-Requested-With: ember`. If the browser sends `Origin`, it must equal `APP_BASE_URL`; if it sends `Sec-Fetch-Site`, it must be `same-origin`. Because the API never allows CORS, other sites cannot send the custom header. Failures return `403 csrf`.
- **Unverified users** get `403 email-not-verified` on every endpoint except `/api/auth/*`, `DELETE /api/account` and `/api/health`.
- **Pagination.** `page` starts at 1 (default 1), `size` defaults to 20 (max 100). Paginated lists return `{ "items": [...], "page", "size", "total" }`.

### 6.1 Auth (`/api/auth`)

| Method | Path | Body / params | Notes |
| --- | --- | --- | --- |
| POST | `/register` | `email, password, displayName, timezone` | Public, rate limited. Always `202 { verificationRequired }`; sends a verification (only when required) or "account exists" email |
| POST | `/verify-email` | `token` | Public. `204`; marks email verified |
| POST | `/resend-verification` | — | Session (unverified allowed), rate limited. `204` |
| POST | `/login` | `email, password` | Public, rate limited. `200` with the current user; sets session cookie |
| POST | `/logout` | — | `204`; ends current session, clears cookie |
| POST | `/logout-all` | — | `204`; ends all sessions |
| POST | `/forgot-password` | `email` | Public, rate limited. Always `204` |
| POST | `/reset-password` | `token, newPassword` | Public. `204`; ends all sessions, marks email verified |
| GET | `/me` | — | `{ id, email, displayName, timezone, emailVerified }`, or `401` |

### 6.2 Account (`/api/account`)

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| PATCH | `/` | `displayName?, timezone?` | Update profile |
| POST | `/password` | `currentPassword, newPassword` | `204`; ends other sessions. Wrong current password is a `400` on that field |
| POST | `/email` | `newEmail, password` | `202`; sends confirmation to the new address and a notice to the old one |
| POST | `/email/confirm` | `token` | Public. `204`; changes the email |
| GET | `/export` | — | Downloads `ember-account-YYYY-MM-DD.json` (section 7) |
| DELETE | `/` | `password` | `204`; deletes account and all data, clears cookie |

### 6.3 Foods and recipes (`/api/foods`)

| Method | Path | Body / params | Notes |
| --- | --- | --- | --- |
| GET | `/` | `q?, kind?, archived? (default false), page, size` | Search; ranked by `last_used_at`, then name |
| GET | `/recent` | `limit` (default 10, max 20) | `{ items }`: most recently logged, non-archived foods and recipes |
| GET | `/{id}` | — | Food, or recipe with ingredients and computed values (works for archived items) |
| POST | `/` | Food or recipe fields | `201`; `409` on duplicate name or limit |
| PUT | `/{id}` | Full food or recipe | Never affects existing entries; `kind` cannot change; `409 food-in-use` |
| DELETE | `/{id}` | — | `204`; archives |
| POST | `/{id}/restore` | — | Unarchives; `409` if name now taken |

Food request body:

```json
{
  "kind": "FOOD",
  "name": "Egg",
  "note": null,
  "baseUnit": "g",
  "calories100": 143,
  "protein100": 12.6,
  "carbs100": 0.7,
  "fat100": 9.5,
  "pieceSize": 60,
  "pieceLabel": "egg",
  "defaultUnit": "piece"
}
```

`calories100` may be `null`, in which case it is calculated from the macros. `defaultUnit` defaults to `baseUnit`.

Recipe request body:

```json
{
  "kind": "RECIPE",
  "name": "Morning oatmeal",
  "note": null,
  "cookedWeightG": 420,
  "servings": 2,
  "defaultUnit": "serving",
  "ingredients": [
    { "foodId": "…", "quantity": 80, "unit": "g" },
    { "foodId": "…", "quantity": 250, "unit": "ml" },
    { "foodId": "…", "quantity": 1, "unit": "piece" }
  ]
}
```

`cookedWeightG: null` means automatic. Every food response has `recipe: { servings, servingSize, cookedWeightG, cookedWeightAuto }` (`null` for foods); for recipes, `calories100…fat100` are the computed values per 100 g with 6 decimals, so previews match stored entries. `GET /foods/{id}` for a recipe adds `cookedWeightInput` (the weighed weight, `null` = automatic), `ingredients` (each with the food's name, unit, current per-100 values and whether it is archived) and `computed: { cookedWeightG, cookedWeightAuto, servingSize, per100, perServing, total }`.

### 6.4 Log entries (`/api/entries`)

| Method | Path | Body / params | Notes |
| --- | --- | --- | --- |
| GET | `/day/{date}` | — | Entries grouped by meal, meal subtotals, day totals, goal for that date |
| POST | `/` | `date, meal, foodId, quantity, unit` | `201`; snapshots the food; updates `last_used_at`; `409 food-archived` |
| POST | `/quick` | `date, meal, name, calories, protein?, carbs?, fat?` | `201`; quick add |
| PATCH | `/{id}` | Food/recipe entries: `quantity?, unit?, meal?, date?`. Quick entries: `name?, calories?, protein?, carbs?, fat?, meal?, date?` | Recalculates from snapshot; fields not allowed for the entry's type are a `400` |
| DELETE | `/{id}` | — | `204`; hard delete (the client delays it for undo) |
| POST | `/copy` | `fromDate, toDate, fromMeal?, toMeal?` | `201`; with `fromMeal`, copies that meal into `toMeal` (default: the same meal); without it, copies the whole day into the same meals. Appends; copies snapshots as-is; returns the created entries |

Day response:

```json
{
  "date": "2026-12-02",
  "meals": [
    {
      "meal": "BREAKFAST",
      "entries": [
        { "id": "…", "entryType": "FOOD", "foodId": "…", "name": "Egg", "quantity": 2, "unit": "piece",
          "pieceLabel": "egg", "baseAmount": 120, "units": ["g", "piece"],
          "calories": 171.6, "protein": 15.12, "carbs": 0.84, "fat": 11.4 }
      ],
      "totals": { "calories": 171.6, "protein": 15.12, "carbs": 0.84, "fat": 11.4 }
    }
  ],
  "totals": { "calories": 171.6, "protein": 15.12, "carbs": 0.84, "fat": 11.4 },
  "goal": { "effectiveFrom": "2026-11-01", "calories": 2200, "protein": 150, "carbs": 220, "fat": 70 }
}
```

All four meals are always present. `units` lists the units the entry can be changed to; `goal` is `null` without a goal. Each entry also carries its `meal`, `date`, `position` and `snapshot` (`{ baseUnit, per100, pieceSize, servingSize }`, `null` for quick adds), which the edit sheet uses to preview changes with the shared calculator.

### 6.5 Goals (`/api/goals`)

| Method | Path | Body / params | Notes |
| --- | --- | --- | --- |
| GET | `/` | — | `{ items }`: all goal records, newest `effectiveFrom` first |
| GET | `/current` | `date?` | `{ goal }`: the goal in effect on a date (default today in the user's timezone), or `null` |
| PUT | `/` | `effectiveFrom?, calories, protein, carbs, fat` | `200`; creates or replaces the record for that date (`effectiveFrom` defaults to today in the user's timezone) |
| DELETE | `/{id}` | — | `204`; removes a goal record |

### 6.6 Statistics (`/api/stats`)

| Method | Path | Params | Notes |
| --- | --- | --- | --- |
| GET | `/` | `from, to` (max 366 days) | Per-day totals with that day's goal, plus the summary from section 3.7 |

Response shape:

```json
{
  "from": "2026-11-03",
  "to": "2026-12-02",
  "days": [
    { "date": "2026-11-03", "calories": 2140.5, "protein": 151.2, "carbs": 210, "fat": 72.3, "goalCalories": 2200, "logged": true },
    { "date": "2026-11-04", "calories": 0, "protein": 0, "carbs": 0, "fat": 0, "goalCalories": null, "logged": false }
  ],
  "averages": { "calories": 2085.4, "protein": 146.1, "carbs": 205, "fat": 70.2 },
  "averageGoal": { "calories": 2200, "protein": 150, "carbs": 220, "fat": 70 },
  "daysLogged": 27,
  "daysWithGoal": 25,
  "daysWithinGoal": 21
}
```

`days` contains every date in the range. Averages are rounded to 1 decimal. `from` after `to`, more than 366 days, or a date outside the allowed range (section 4.1) gives `400`. `averages` is `null` when no day is logged; `averageGoal` is `null` when no logged day has a goal. `daysWithGoal` counts logged days with a goal; `daysWithinGoal` is out of `daysWithGoal`. The API always returns days; the frontend groups the 3-month view into weeks with the shared `weekBuckets` helper.

`StatsService` uses one SQL query: `generate_series(from, to)` for the dates, a `LEFT JOIN` on per-day sums of `food_entries`, and a `LATERAL` subquery for each day's goal.

### 6.7 Import and export (`/api/foods`)

| Method | Path | Body / params | Notes |
| --- | --- | --- | --- |
| POST | `/import/preview` | The import file as the raw JSON body (max 1 MB) | Validates; returns new, duplicate and invalid items. Saves nothing |
| POST | `/import` | Same raw JSON body; query `duplicateStrategy=SKIP\|UPDATE` (default `SKIP`) | Re-validates, saves valid items in one transaction; returns counts |
| GET | `/export` | — | Downloads the library as `ember-foods-YYYY-MM-DD.json` (date in the user's timezone) |

### 6.8 Health (`/api/health`)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/health` | Public. `200 { "status": "ok" }` when the database answers, otherwise `503` |

## 7. JSON import and export

Food import and export share one versioned format (version 1, foods only), so any exported file can be imported back into the same or another account.

**Format**

```json
{
  "version": 1,
  "exportedAt": "2026-12-02T10:15:00Z",
  "foods": [
    {
      "name": "Greek yogurt 2%",
      "per": "100g",
      "calories": 73,
      "protein": 10,
      "carbs": 3.6,
      "fat": 2
    },
    {
      "name": "Egg",
      "per": "100g",
      "calories": 143,
      "protein": 12.6,
      "carbs": 0.7,
      "fat": 9.5,
      "pieceSize": 60,
      "pieceLabel": "egg",
      "defaultUnit": "piece"
    }
  ]
}
```

| Field | Required | Rules |
| --- | --- | --- |
| `version` | Yes | Must be `1` |
| `exportedAt` | No | Ignored on import |
| `foods` | Yes | Array, 1 to 1,000 items |
| `name` | Yes | 1–100 characters, trimmed |
| `note` | No | Up to 200 characters |
| `per` | Yes | `"100g"` or `"100ml"`; maps to base unit `g` or `ml` |
| `calories` | No | 0–1,000, up to 2 decimals; calculated from macros (4/4/9) if missing |
| `protein`, `carbs`, `fat` | Yes | Same limits as the food form (section 4.1), up to 2 decimals |
| `pieceSize` | No | > 0 and ≤ 10,000, in the base unit |
| `pieceLabel` | No | Up to 30 characters; requires `pieceSize` |
| `defaultUnit` | No | The base unit (`g` for `100g`, `ml` for `100ml`) or `piece` (requires `pieceSize`); defaults to the base unit |

Unknown fields are ignored. Each item is validated with the same shared Zod schema as the food form, so the rules (including the combined-macro limit for `g` foods) are identical.

**Import flow**

1. The user opens Foods → Import, then uploads a `.json` file or pastes JSON.
2. The frontend sends the JSON as the request body to `POST /api/foods/import/preview`. Files over 1 MB (`413`) or with malformed JSON (`400`) are rejected immediately.
3. The backend validates every item and matches names case-insensitively against the user's active foods and recipes, and against other items in the same file. It returns three groups:
   - **new**;
   - **duplicates**, with existing and imported values side by side, and a warning when updating would break a recipe (`food-in-use` rules);
   - **invalid**, each with its index, name and the exact reasons.
   A name that matches an active **recipe** is invalid ("name is used by a recipe"). Duplicates within the same file: the first valid occurrence wins; later ones are invalid. Archived foods do not count as duplicates.

   Response: `{ new: [{ index, food }], duplicates: [{ index, existing: { id, …food }, imported: food, warning: { message, recipes: [{ id, name }] } | null }], invalid: [{ index, name, reasons: [{ field, message }] }], limit: { active, max, adding, exceeded } }`. `index` is the item's position in `foods`, counted from 0; `food` uses the food request fields (`baseUnit`, `calories100`, …) after normalization; `reasons` use the file's field names (`per`, `calories`, …). A file that is not an object with `version: 1` and 1–1,000 `foods` is rejected with `400`.
4. The user reviews the preview and picks a duplicate strategy: **Skip** (default) or **Update existing**.
5. On confirm, the frontend sends the same JSON to `POST /api/foods/import?duplicateStrategy=…`. The backend re-validates everything (it never trusts the preview) and writes all valid items in a single transaction. Invalid items are skipped; if the write fails, nothing is saved.
6. The result shows counts: `{ created, updated, skipped, invalid }`. `invalid` includes duplicates that "Update existing" could not update because of a recipe.

**Update existing** replaces all import-format fields of the matching food: name (taking the imported spelling), note, base unit, nutrition values, piece size and label, and default unit. Optional fields missing from the item are cleared or reset to their defaults. If an update would break a recipe (base unit change, or removing a piece size used in pieces), that item is reported as invalid and the existing food is left unchanged.

**Limits.** If the import would take the user over 5,000 active foods and recipes, the preview says so and the import is rejected with `409 limit-reached`.

**Food export.** `GET /api/foods/export` returns all active foods (kind `FOOD`) in the format above, sorted by name, as a file download (`Content-Disposition: attachment`, `Cache-Control: no-store`). Empty optional fields (`note`, `pieceSize`, `pieceLabel`) are left out; `defaultUnit` is always written. Archived foods and recipes are not exported in version 1.

**Account export.** `GET /api/account/export` downloads `ember-account-YYYY-MM-DD.json` with everything stored about the user: profile (email, display name, timezone, created date), all foods including archived ones, recipes with their ingredients, all log entries with their snapshots, and all goals. It exists so users can see and take their data; it cannot be imported in v1. Shape (`accountExportSchema` in `@ember/shared`): `{ format: "ember-account", version: 1, exportedAt, profile: { email, displayName, timezone, emailVerified, createdAt }, foods: [{ id, name, note, baseUnit, per100, pieceSize, pieceLabel, defaultUnit, archivedAt, lastUsedAt, createdAt, updatedAt }], recipes: [{ …, servings, cookedWeightG, ingredients: [{ foodId, foodName, quantity, unit }] }], entries: [{ id, date, meal, position, entryType, foodId, name, quantity, unit, baseAmount, snapshot, totals, createdAt, updatedAt }], goals: [{ effectiveFrom, calories, protein, carbs, fat, createdAt }] }`. Entries are ordered by date, meal and position; goals oldest first. Security data (password hash, sessions, tokens) is not included.

**Version 2 (later).** Adds a `recipes` array whose ingredients reference foods by name, with a preview showing unmatched ingredients.

## 8. Frontend

Five main screens behind login, reachable from a bottom tab bar on mobile and a top navigation bar on desktop. Logging food from the dashboard should take three interactions: tap "+" on a meal, pick a food, confirm the quantity.

### 8.1 Pages and routes

| Route | Screen | Contents |
| --- | --- | --- |
| `/login`, `/register` | Auth | Forms; link to forgot password; register links to the privacy page |
| `/forgot-password`, `/reset-password?token=` | Password reset | Request and set new password |
| `/verify-email?token=` | Verification | Confirms; goes to the dashboard if logged in, otherwise to login with a confirmation message |
| `/verify-pending` | Verify gate | Shown to logged-in unverified users: resend link, log out, delete account |
| `/confirm-email?token=` | Email change | Confirms the new email address |
| `/` | Redirect | Client-side: loads `/me`, then goes to `/day/<today in the user's timezone>` |
| `/day/[date]` | Dashboard | Date bar, summary card, macro bars, four meal sections |
| `/foods` | Food library | Search, filter (foods / recipes / archived), list, create button, import/export |
| `/foods/new`, `/foods/[id]` | Food form | Create/edit food |
| `/recipes/new`, `/recipes/[id]` | Recipe form | Ingredients list, cooked weight (automatic or fixed), servings, live totals |
| `/foods/import` | Import | Upload/paste, preview groups, duplicate strategy, confirm |
| `/stats` | Statistics | Period tabs, bar chart, averages, logged-days count |
| `/goals` | Goals | Current goal form with effective date, goal history |
| `/settings` | Settings | Profile, timezone, password, email, export my data, log out everywhere, delete account |
| `/privacy` | Privacy | What is stored, who processes it, how to export or delete it (public) |

**Access control in the browser.** The app shell is shown only to logged-in, verified users. Two layers handle this:

- `src/proxy.ts` (Next.js 16's replacement for `middleware.ts`) redirects app routes to `/login?next=…` when the session cookie is missing. It does not call the API, and it never redirects away from auth pages, so a stale cookie cannot cause a redirect loop.
- The `(app)` layout loads `/api/auth/me`. A `401` goes to `/login` (the API also clears the invalid cookie); an unverified user goes to `/verify-pending`.

The proxy also sets the per-request Content-Security-Policy nonce (section 9).

### 8.2 Key components

- `AppShell` — sticky top navigation bar (desktop: wordmark left, links in the middle, the user right) / bottom tabs (mobile): Today, Foods, Stats, Goals, Settings.
- `DateNavigator` — previous/next arrows, date label, "Today" button, calendar popover; limited to the allowed date range.
- `DailySummary` — calories consumed, goal, remaining; a ring or bar for progress.
- `MacroProgress` — three progress bars (protein, carbs, fat), grams versus goal.
- `MealSection` — meal title, subtotal, list of `EntryRow`s, "+" button, overflow menu (copy meal from yesterday / from date…).
- `EntryRow` — name, quantity and unit, calories; tap to edit, swipe or menu to delete.
- `AddFoodDialog` — full-screen sheet on mobile, modal on desktop: search box with autofocus, recent foods, results list, quick-add tab.
- `QuantityInput` — number field with unit selector limited to the food's valid units, live nutrition preview from the shared calculator.
- `QuickEntryForm` — label, calories and optional macros; used for adding and editing quick entries.
- `FoodForm`, `RecipeForm` — validated with the shared Zod schemas; calories-from-macros hint; recipe form shows automatic vs fixed cooked weight.
- `ImportPreview` — three collapsible groups with counts, duplicate comparison, recipe warnings, strategy toggle.
- `CaloriesBarChart` — Recharts `ComposedChart`: bars for calories (red and labelled when more than 10% over the goal), the goal as a stepped dashed line (a mark across each day's full slot on an overlaid axis, so equal goals join up, a change shows as a step, and days without a goal leave a gap); tap a bar to open that day or week. A "Show as a table" disclosure lists the same values with links, for keyboard and screen reader users.
- `UndoToast` — shown after deleting an entry; owns the pending delete (see 8.3).
- `VerifyPendingNotice` — resend link and log out, on `/verify-pending`.

### 8.3 Core flows

**Log a food**

1. On the dashboard, tap "+" on a meal. `AddFoodDialog` opens with recent foods listed.
2. Type to search (debounced 200 ms) or tap a recent food.
3. `QuantityInput` opens with the food's default unit pre-selected (e.g. `1 piece` for eggs, `100 g` otherwise) and a live preview.
4. Confirm. The entry appears immediately (optimistic update using the shared calculator) and the totals refresh; the server's values replace the preview when the response arrives.

**Create a food from search.** If the search has no match, the dialog offers "Create '&lt;query&gt;'", opening a compact food form; after saving, it returns to step 3 with the new food selected.

**Copy.** Each meal's menu offers "Copy from yesterday" and "Copy from date…"; the day menu offers copying a whole day. "Yesterday" is relative to the selected date.

**Delete with undo**

1. The user deletes an entry. It is removed from the cached day data at once, and `UndoToast` appears for 5 seconds.
2. Undo puts the entry back in the cache; no request is sent.
3. When the toast closes, the `DELETE` request is sent and the day and stats queries are invalidated. If the page is hidden or closed before then (`visibilitychange` / `pagehide`), pending deletes are sent immediately with `fetch(..., { keepalive: true })`.
4. If the request fails, the entry reappears with an error message.

### 8.4 Design and responsiveness

- Light theme only. Colours, fonts and radii are Tailwind v4 theme tokens in `globals.css` (`@theme`):
  - **Surfaces:** a soft grey-green canvas (`#e9edeb`), flat light cards on it (`#f7f9f8`, 28 px radius), white controls on cards with a thin `#dfe4e1` line (fields, pills, round buttons, inner lists), and black "night" tiles for the most important number on a page (calories eaten, days within goal, the calorie goal). Nothing has a shadow, including dialogs, menus and toasts. The flame logo (white on a black rounded tile) is used only as the favicon (`app/icon.svg`).
  - **Colour:** black (`ink`) for primary actions and the current navigation item; a bright orange-red accent (`#f24f1c`) for data only (calorie bars, progress), never for text; protein purple, carbs yellow and fat green for macros; light green badges for positive states. Over-goal values are drawn in black (the accent is already orange-red) and always labelled in words, with red only for text and badges. Every text colour meets WCAG AA on the surfaces it is used on.
  - **Type:** Inter for text and Bebas Neue (a condensed display face, uppercase) for page titles and big numbers, both self-hosted by `next/font` at build time (no requests to Google).
  - **Shape:** pill buttons, pill navigation and segmented controls, round icon buttons, 16 px rounded fields.
- Layout: on desktop a top bar with the "EMBER" wordmark (text only, in the display face), pill navigation and the user (a white initials avatar, name, email); on mobile a small top bar with the wordmark and avatar, and a floating dark tab bar at the bottom.
- Mobile-first layout, single column below 768 px; two columns on desktop (meals left, summary and macros right). Lists stack their details under the name on phones (name, note, then nutrition, each fact kept on one line) instead of squeezing them into one row; nothing scrolls sideways at 320 px.
- Inputs use 16 px text on phones, so iOS Safari doesn't zoom in when a field is focused.
- Add to Home Screen: a web app manifest (`app/manifest.ts`: `display: standalone`, canvas colours, 192/512 px icons, also maskable), an `apple-touch-icon` (`app/apple-icon.png`, 180 px) and Apple's web-app meta tags (title "Ember", default status bar). The flame logo is the icon. `viewport-fit=cover` with `env(safe-area-inset-*)` keeps the header, tab bar, toasts and full-screen sheets clear of the notch and home indicator. The proxy lets the manifest and icons through without a session. Not a full PWA: there is no service worker or offline mode.
- Touch targets at least 44 × 44 px; numeric keypad (`inputmode="decimal"`) for quantities.
- No icon fonts (inline SVG icons from lucide-react).
- Accessible: labelled inputs, keyboard navigation in dialogs, visible focus states, colour never the only signal (over-goal values also get a text label). Dialogs focus their main field when they open (`data-autofocus`). `e2e/tests/a11y.spec.ts` enforces this: axe (WCAG 2.2 A/AA) on every page and dialog, 44 × 44 px targets (links inside sentences excepted; a radio or checkbox counts its label), and a keyboard-only logging flow.

### 8.5 State and data fetching

- TanStack Query for all server data, keyed by resource and date (`['me']`, `['day', date]`, `['foods', q, filter]`, `['recent']`, `['goals']`, `['stats', from, to]`).
- Mutations invalidate the affected day(s) and stats queries; food edits also invalidate food searches and recents.
- No global state library; local component state for forms and dialogs.
- An `api` client wraps `fetch` with relative `/api` URLs. It adds `X-Requested-With: ember`, parses responses with the shared schemas' types, redirects to `/login` on `401` and to `/verify-pending` on `403 email-not-verified`, and maps problem-detail `errors` to form fields.
- "Today" comes from `todayInTimeZone(me.timezone)`, never from the browser's clock zone.

## 9. Security and privacy

Every user's data is isolated by scoping each database query to the session's user ID; this is the most important rule in the codebase and is covered by dedicated tests.

**Data isolation**

- All database access goes through one repository class per feature (`FoodsRepository`, `EntriesRepository`, …). Every repository method for user data takes `userId` as its first argument and includes it in the `WHERE` clause. There are no unscoped lookups of user data.
- An ESLint `no-restricted-imports` rule forbids importing the Drizzle client outside `*.repository.ts` files, so services and controllers cannot bypass the repositories.
- The current user comes from a `@CurrentUser()` parameter decorator that reads what `SessionGuard` attached to the request, never from request bodies or paths.
- Cross-user access returns `404`. Recipe ingredients and copy operations verify that every referenced ID belongs to the user.

**Authentication**

- Passwords are hashed with argon2id (OWASP parameters: 19 MiB memory, 2 iterations, parallelism 1). There is no 72-byte truncation as with BCrypt; passwords are limited to 128 characters to bound hashing cost.
- **Sessions.**
  - The token is 32 random bytes, base64url-encoded. The cookie holds the token; the `sessions` table stores only its SHA-256.
  - Cookie: `__Host-ember_session` in production (`ember_session` in development), with `HttpOnly`, `Secure` (production), `SameSite=Lax`, `Path=/` and `Max-Age` of 30 days.
  - Each authenticated request checks `expires_at`. If the session was last extended more than a day ago, `expires_at` moves to now + 30 days and the cookie is re-sent.
  - Login always creates a new session (no session fixation). Logout deletes the row. Log out everywhere, password reset and account deletion delete all the user's rows; a password change deletes all rows except the current one.
  - An unknown or expired token gets `401` with a `Set-Cookie` that clears the cookie.
- **Tokens** (verification, reset, email change): 32 random bytes, URL-safe; only the SHA-256 hash is stored; single use. Expiry: verification 24 h, reset 1 h, email change 24 h. Issuing a token invalidates the user's unused tokens of the same type; changing the password also invalidates unused reset tokens.
- **No account enumeration.**
  - Login errors are generic. For an unknown email, the API still runs an argon2 verify against a dummy hash so the response time is similar.
  - Registration always returns `202`; forgot-password always returns `204`; email change always returns `202`.

**Request protection**

- CSRF: custom header plus `Origin` / `Sec-Fetch-Site` checks (section 6), and `SameSite=Lax` cookies. No CORS anywhere.
- Express runs with `trust proxy` set to 1 (exactly one proxy: Caddy), so client IPs come from Caddy's `X-Forwarded-For` and cannot be spoofed by clients. In development the Next.js rewrite is that one proxy.
- Rate limits with a small `RateLimitGuard` and `@RateLimit(...)` rules, counted in fixed windows in memory (fine for one API instance; counters reset on restart). Each limit has its own key:

| Endpoint | Limit |
| --- | --- |
| `POST /auth/login` | 5 per 15 min per IP + email; 20 per 15 min per IP |
| `POST /auth/register` | 5 per hour per IP; 3 per day per email |
| `POST /auth/forgot-password` | 3 per hour per email; 10 per hour per IP |
| `POST /auth/resend-verification` | 3 per hour per user |
| Token endpoints (`verify-email`, `reset-password`, `email/confirm`) | 20 per hour per IP |
| `POST /account/email` | 3 per hour per user |
| `POST /account/password`, `DELETE /account` (check the current password) | 10 per 15 min per user |
| `POST /foods/import/preview` | 30 per hour per user |
| `POST /foods/import` | 10 per hour per user |
| `GET /account/export` | 5 per hour per user |
| Everything else | 300 per minute per user (or per IP when not logged in) |

  Integration tests reset the counters between tests and use test-only endpoints with small limits. `RATE_LIMIT_MULTIPLIER` (default 1) scales every limit up for end-to-end runs.
- **Size limits:** the JSON body parser accepts up to 1 MB (`413` above that); Caddy rejects bodies over 2 MB.
- Every request is validated with Zod. SQL goes only through Drizzle's query builder or its parameterized `sql` template, never string concatenation.
- **Security headers:**
  - **Caddy** (all responses): HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a restrictive `Permissions-Policy`.
  - **Next.js proxy** (pages): a Content-Security-Policy with a fresh nonce per request:
    `default-src 'self'; script-src 'self' 'nonce-…' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`.
    A nonce is required because the App Router puts inline scripts in every page; a plain `script-src 'self'` would stop the app from loading. In browsers, Zod runs with `jitless: true` (set in `@ember/shared`), because its `new Function` capability probe would otherwise be reported as a CSP violation. `'unsafe-inline'` for styles covers inline styles set by React and Recharts. Development adds `'unsafe-eval'` for hot reload. Pages are rendered per request, which suits a fully logged-in app.
  - **API** (helmet): `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, plus helmet's defaults.

**Abuse controls**

- The rate limits above, including per-email limits on registration and forgot-password, which cap how many emails one address can receive.
- Per-user data limits (section 4.1).
- Unverified accounts are deleted after 7 days, so a mistyped or hostile registration doesn't hold an email address.

**Operations**

- Secrets (database password, SMTP credentials) live in a `.env` file on the server, never in the repository. The environment is validated with Zod at startup; the API refuses to start on missing or malformed values.
- The database password must be URL-safe (e.g. `openssl rand -hex 32`) because it is part of `DATABASE_URL`.
- Postgres is not exposed outside the Docker network; only Caddy's ports 80 and 443 are public. SSH by key only; `ufw` allows 22, 80, 443.
- Logs never contain passwords, tokens, cookies or request bodies: pino redacts `password`, `newPassword`, `currentPassword`, `token`, `cookie`, `set-cookie` and `authorization`, and request bodies are never logged.
- A daily job (`@nestjs/schedule`) deletes expired sessions, auth tokens older than 7 days, and unverified accounts older than 7 days.
- Account deletion removes all user rows via `ON DELETE CASCADE`, sessions included.

**Privacy**

- The `/privacy` page (linked from registration and settings) states:
  - **What is stored:** email, display name, timezone, food data, and the session cookie. There is no analytics and there are no third-party scripts.
  - **Who processes it:** the VPS host (Contabo, EU) and the transactional email provider.
  - **How long it is kept:** data is deleted immediately on account deletion, and backups age out after 14 days.
  - **How to export or delete it:** from Settings.
  - **Contact:** the address in `PRIVACY_CONTACT_EMAIL`, when set (section 11).
  - It also says what the server logs record (time, path, status, IP address, browser; no bodies, passwords or cookies) and that they are rotated by size.
- Choose an SMTP provider that offers an EU region and a data processing agreement.
- Off-site backups are encrypted (section 11).

## 10. Project structure

One Git repository, a pnpm workspace with two apps and one shared package, and the deployment config at the root. The API is organized by feature (each module holds its controller, service, repository and mappers), so a feature can be read in one place.

```text
ember/
├── apps/
│   ├── api/
│   │   ├── package.json
│   │   ├── Dockerfile
│   │   ├── nest-cli.json
│   │   ├── drizzle.config.ts
│   │   ├── drizzle/                  # generated SQL migrations (committed)
│   │   ├── src/
│   │   │   ├── main.ts               # bootstrap: /api prefix, trust proxy, 1 MB body limit, helmet, pino
│   │   │   ├── app.module.ts
│   │   │   ├── config/               # env schema (Zod), typed config
│   │   │   ├── db/                   # schema.ts, Drizzle provider, migrate.ts
│   │   │   ├── common/               # SessionGuard, VerifiedGuard, CsrfGuard, @CurrentUser, @Public,
│   │   │   │                         # @AllowUnverified, ZodValidationPipe, ProblemDetailsFilter
│   │   │   ├── auth/                 # AuthController, AuthService, SessionService, TokenService, PasswordService
│   │   │   ├── account/              # AccountController, AccountService, AccountExportService
│   │   │   ├── users/                # UsersRepository
│   │   │   ├── foods/                # FoodsController, FoodsService, RecipesService, FoodsRepository
│   │   │   ├── entries/              # EntriesController, EntriesService, EntriesRepository
│   │   │   ├── goals/                # GoalsController, GoalsService, GoalsRepository
│   │   │   ├── stats/                # StatsController, StatsService (SQL aggregation)
│   │   │   ├── import-export/        # ImportController, ImportService, ImportFormatV1
│   │   │   ├── mail/                 # MailService (Nodemailer), templates (HTML + text)
│   │   │   ├── jobs/                 # CleanupJob
│   │   │   └── health/               # HealthController (terminus)
│   │   └── test/                     # integration and isolation tests (Testcontainers)
│   └── web/
│       ├── package.json
│       ├── Dockerfile
│       ├── next.config.ts            # standalone output, dev-only /api rewrite
│       ├── postcss.config.mjs        # @tailwindcss/postcss
│       └── src/
│           ├── app/
│           │   ├── globals.css       # @import "tailwindcss"; @theme tokens
│           │   ├── (auth)/           # login, register, forgot-password, reset-password, verify-email,
│           │   │                     # verify-pending, confirm-email
│           │   ├── (app)/            # layout with AppShell; day/[date], foods, recipes, stats, goals, settings
│           │   └── privacy/
│           ├── components/
│           │   ├── ui/               # Button, Input, Dialog, Sheet, ProgressBar, Toast
│           │   ├── dashboard/        # DateNavigator, DailySummary, MacroProgress, MealSection, EntryRow
│           │   ├── foods/            # FoodForm, RecipeForm, AddFoodDialog, QuantityInput, QuickEntryForm, ImportPreview
│           │   └── stats/            # CaloriesBarChart, StatsSummary
│           ├── lib/
│           │   ├── api/              # client.ts, typed query and mutation hooks
│           │   └── format.ts         # display rounding and number formatting
│           └── proxy.ts              # session-cookie redirect, CSP nonce
├── packages/
│   └── shared/
│       ├── package.json              # @ember/shared; depends only on zod and decimal.js
│       └── src/
│           ├── schemas/              # Zod request/response schemas per feature
│           ├── nutrition/            # NutritionCalculator, unit rules, test-vectors.json
│           ├── dates.ts              # todayInTimeZone, isValidTimeZone, dateRange, weekBuckets
│           └── limits.ts             # every limit from section 4.1
├── deploy/
│   ├── Caddyfile
│   ├── setup-server.sh               # one-time VPS setup (user, SSH, ufw, updates, Docker)
│   ├── backup.sh                     # nightly pg_dump → rclone crypt remote
│   ├── restore-test.sh               # restore a dump into a scratch database
│   └── launch-check.sh               # HTTPS, headers, CSP, hidden docs, rate limits on the live site
├── docker-compose.yml
├── docker-compose.dev.yml            # local Postgres 18 + Mailpit for dev email
├── pnpm-workspace.yaml
├── package.json                      # root scripts: dev, build, lint, typecheck, test
├── .env.example
└── README.md
```

**Conventions**

- **API:**
  - Controllers are thin, and request types are the shared Zod schemas.
  - Database rows are never returned directly; each feature maps them to its response schema.
  - One global `ProblemDetailsFilter` turns every error into problem details.
  - Global guards run in order (`SessionGuard`, `VerifiedGuard`, `CsrfGuard`, `RateLimitGuard`), with `@Public()` and `@AllowUnverified()` as explicit opt-outs.
- **Shared package:** ESM-only, built with `tsc` (JavaScript + type declarations), since both apps are ESM; no Node- or browser-specific APIs; it runs in both apps and in tests.
- **Web:** Server Components for static layout only; data-driven screens are Client Components using TanStack Query. Standalone output sets `outputFileTracingRoot` to the repository root so the workspace package is included.
- **Formatting:** ESLint + Prettier for the whole repository.
- **Local development:**
  1. Run `docker compose -f docker-compose.dev.yml up -d` (Postgres, Mailpit), then `pnpm install`.
  2. Run `pnpm dev`. It starts the shared package in watch mode, the API on `:8080` and the web app on `:3000`.
  3. The Next.js dev server rewrites `/api/*` to `localhost:8080` (development only; in production Caddy routes `/api`), so cookies and CSRF checks work as in production with `APP_BASE_URL=http://localhost:3000`.

## 11. Deployment (Contabo VPS)

Four containers run with Docker Compose: Caddy (public), web, API and Postgres (internal only). Typical use is well under 1 GB of RAM; the memory limits add up to about 2 GB, comfortably within any Contabo VPS plan.

**Server setup (one time)**

`deploy/setup-server.sh` does steps 1–3 (see the README runbook): `ssh root@SERVER_IP 'DEPLOY_USER=ember bash -s' < deploy/setup-server.sh`.

1. Ubuntu 24.04 LTS or 26.04 LTS; create a non-root user with sudo; SSH key login only; disable password and root login.
2. `ufw` allows 22/tcp, 80/tcp, 443/tcp and 443/udp (HTTP/3); install `unattended-upgrades`.
3. Install Docker Engine and the Compose plugin.
4. Point the domain's A record (and AAAA if using IPv6) to the VPS IP.
5. Clone the repository to `/opt/ember`, copy `.env.example` to `.env`, fill in secrets.

**docker-compose.yml** (in the repository root; the source of truth)

| Service | Image | Exposed | Memory | Healthcheck | Notes |
| --- | --- | --- | --- | --- | --- |
| `caddy` | `caddy:2` | 80, 443 (TCP and UDP for HTTP/3) | 256 MB | — | Starts after web and API are healthy; certificates in the `caddy_data` volume |
| `web` | built from `apps/web/Dockerfile` | internal :3000 | 384 MB | `GET /login` every 30 s | `PRIVACY_CONTACT_EMAIL` |
| `api` | built from `apps/api/Dockerfile` | internal :8080 | 512 MB (`--max-old-space-size=384`) | `GET /api/health` every 30 s, 60 s start period (migrations) | Starts after the database is healthy |
| `db` | `postgres:18` | internal only | 1 GB, `shm_size` 256 MB | `pg_isready` every 10 s, 30 s start period | Data in the `pgdata` volume at `/var/lib/postgresql` |

- Every service: `restart: unless-stopped` and `json-file` logs rotated at `max-size: 10m`, `max-file: 3`.
- Caddy, web and API run with `no-new-privileges`; web and API run as the non-root `node` user.
- Healthchecks use `start_interval: 2s` (Docker Engine 25 or newer), so a fresh start is healthy within seconds.
- `docker-compose.e2e.yml` is an overlay for tests of this stack: it adds Mailpit and raises rate limits.
- `docker-compose.dokploy.yml` runs the same stack under [Dokploy](https://dokploy.com) (README "Deploying on Dokploy"): web, API and Postgres are extended unchanged from `docker-compose.yml`; Caddy is built with `deploy/dokploy/Caddyfile`, publishes no ports and gets no certificates, because Dokploy's Traefik terminates HTTPS and forwards the domain to `caddy:80`. Caddy trusts `X-Forwarded-For` from private addresses (Traefik drops it when a visitor sends it) and passes only the client IP on, so the API's `trust proxy 1` and per-IP rate limits work unchanged.

**Caddyfile**

```text
{$DOMAIN} {
  encode zstd gzip
  request_body {
    max_size 2MB
  }
  header {
    Strict-Transport-Security "max-age=31536000; includeSubDomains"
    X-Content-Type-Options "nosniff"
    Referrer-Policy "strict-origin-when-cross-origin"
    Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
    -Server
  }
  handle /api/* {
    reverse_proxy api:8080
  }
  handle {
    reverse_proxy web:3000
  }
}
```

The Content-Security-Policy is not set here: the Next.js proxy sets it for pages (it needs a per-request nonce) and helmet sets it for the API.

**Environment variables (`.env`)**

| Variable | Example | Purpose |
| --- | --- | --- |
| `DOMAIN` | `ember.example.com` | Public domain for Caddy and email links |
| `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD` | `ember` / `ember` / `openssl rand -hex 32` | Database (password must be URL-safe) |
| `MAIL_HOST` / `MAIL_PORT` | `smtp.example-provider.com` / `587` | SMTP server (EU region) |
| `MAIL_USERNAME` / `MAIL_PASSWORD` | provider credentials | SMTP auth |
| `MAIL_FROM` | `Ember <no-reply@example.com>` | Sender address (domain must be verified with the provider) |
| `BACKUP_REMOTE` | `ember-crypt:backups` | rclone remote (a `crypt` remote over S3-compatible storage) |
| `BACKUP_PING_URL` | `https://hc-ping.com/…` | Optional. Pinged after each successful backup (heartbeat monitoring) |
| `PRIVACY_CONTACT_EMAIL` | `privacy@example.com` | Optional. Shown on `/privacy` for questions and requests (web container, read per request) |
| `EMAIL_VERIFICATION` | `off` / `required` | `off` (default): any valid email can register and log in. `required`: new accounts confirm their email first (section 3.1) |

After setting the `MAIL_*` values, check delivery with `docker compose exec api node dist/mail/send-test-email.js you@example.com`: it sends one plain email with the configured sender, and must land in the inbox with SPF, DKIM and DMARC passing.

**Docker images**

- **API:** multi-stage build on `node:26-alpine`.
  - Build stage: install pnpm with npm (Node 26 no longer bundles corepack), `pnpm install --frozen-lockfile`, build `@ember/shared` and the API, then `pnpm --filter @ember/api deploy --prod` to get a pruned folder with `dist/`, `drizzle/` and only production dependencies.
  - Runtime stage: runs as the non-root `node` user. The command is `node dist/db/migrate.js && node dist/main.js`, so migrations finish before the server accepts requests.
- **Web:** multi-stage build on `node:26-alpine` with Next.js `output: 'standalone'` (tracing root at the repository root), running `node apps/web/server.js` as the non-root `node` user.

**Deploying an update**

```bash
cd /opt/ember
git pull
./deploy/backup.sh          # always back up before a deploy that includes migrations
docker compose up -d --build
```

If a migration fails, the API container exits and Caddy returns `502` for `/api` until it is fixed; the web app keeps serving pages. Later, this can move to a GitHub Actions workflow that builds images, pushes them to GitHub Container Registry and runs the update over SSH.

**Backups**

`deploy/backup.sh` runs nightly via cron (03:00 UTC):

- `pg_dump -Fc` runs inside the db container with its own credentials (`.env` is not sourced: values such as `MAIL_FROM=Ember <…>` are not valid shell). The dump goes to `/opt/backups/ember-YYYY-MM-DD-HHMM.dump` (mode 600) through a `.partial` file, and `pg_restore --list` must read it back before it counts as a backup.
- Local copies older than 14 days are deleted.
- Off-site copies go to Contabo Object Storage (or another S3-compatible bucket) through an rclone `crypt` remote (`BACKUP_REMOTE`), so backups are encrypted before they leave the server; `rclone delete --min-age 14d` keeps 14 days there too.
- If `BACKUP_PING_URL` is set, it is pinged after a successful backup, so a heartbeat monitor alerts when backups stop.

`deploy/restore-test.sh [file]` restores a dump (default: the newest) into a scratch database next to the live one, prints row counts of both, and drops the scratch database. Run it once after setup and after major migrations, and record the date in the README.

**Monitoring**

- `GET /api/health` (database check), public.
- A free external uptime monitor (e.g. UptimeRobot) pinging the health endpoint.
- `docker compose logs` with log rotation (`max-size: 10m`, `max-file: 3`, set in the compose file).

## 12. Testing

Testing focuses on the three places bugs would hurt most: nutrition math, data isolation between users, and the import flow.

| Level | Tools | What it covers |
| --- | --- | --- |
| Shared unit | Vitest | `NutritionCalculator` (every unit, recipes, automatic cooked weight, rounding) against `test-vectors.json`; Zod schemas (limits, macro sum, unit rules); date helpers (timezones, date range, `weekBuckets`) |
| API unit | Vitest with `unplugin-swc` (for decorator metadata) | Services with fake repositories: goal resolution by date, import validation, food-in-use rules, copy, stats definitions |
| API integration | Vitest, `@nestjs/testing`, supertest, Testcontainers (Postgres 18) | Every endpoint against a real database; migrations; auth and session flows; CSRF; rate limits; account deletion |
| Isolation tests | Same as integration | For every endpoint taking an ID: user B gets `404` for user A's food, recipe, entry and goal; copy and recipe ingredients reject foreign IDs |
| Frontend unit | Vitest, React Testing Library | `QuantityInput` preview, forms with shared schemas, `ImportPreview` grouping, deferred delete and undo |
| End-to-end | Playwright | Register → verify (via Mailpit) → set goals → create food → log 2 eggs → see totals → undo a delete → stats; desktop and mobile viewports; any CSP violation in the console fails the test |

**Must-have test cases**

- Editing a food after logging it does not change the logged entry or the day's totals.
- Logging 2 pieces of a 60 g piece food at 143 kcal/100 g gives exactly 171.6 kcal (not 171.59999…).
- A recipe logged by serving uses cooked weight ÷ servings; with automatic weight, editing an ingredient changes the serving size for new entries only.
- Changing a food's base unit, or removing a piece size used in pieces, is rejected with `food-in-use` while a recipe uses it.
- Changing goals effective today leaves yesterday's goal and stats unchanged.
- Statistics averages ignore days with no entries; days without a goal are left out of "within goal".
- "Today" follows the user's timezone: at 23:30 in `Pacific/Auckland` the default goal date and the dashboard are on the local date.
- Import with duplicates: Skip leaves existing foods unchanged; Update overwrites them; a name matching a recipe is invalid; invalid items are reported and nothing partial is written on failure.
- Archived foods are hidden from search and recents but still shown in old entries and existing recipes.
- Undo after delete restores the entry without any request to the server; closing the page sends the pending delete.
- Registration with an existing email returns the same response as a new one and sends the "account exists" email.
- Unverified users get `403` on data endpoints; the verify link unlocks them.
- Password reset token works once and expires after 1 hour; reset ends all sessions.
- Log out everywhere ends sessions in other browsers; a password change keeps only the current session.
- A state-changing request without `X-Requested-With`, or with a foreign `Origin`, is rejected.
- Deleting an account with foods, recipes, entries and goals succeeds and leaves no rows behind.

CI (GitHub Actions) runs on every push: install, lint, type check (all packages), shared/API/web unit tests, API integration tests (Testcontainers on the Ubuntu runner) and production builds. Playwright runs on pushes to `main` against the production compose stack (with Mailpit instead of a real SMTP provider); `e2e/tests/journey.spec.ts` is the full journey above, through the UI only. The same job then runs `deploy/backup.sh` and `deploy/restore-test.sh` against that stack.

## 13. Build plan

Build in eight milestones, each ending in something usable and tested, so the core logging loop works by milestone 4 and everything after it is additive.

1. **Foundation.**
   - Monorepo, `@ember/shared` skeleton, NestJS and Next.js skeletons, `docker-compose.dev.yml` (Postgres, Mailpit).
   - Drizzle schema and first migration, `ProblemDetailsFilter`, `ZodValidationPipe`, `CsrfGuard`.
   - Security headers, including the CSP nonce in the Next.js proxy, so CSP problems show up from day one.
   - Health endpoint, CI pipeline.
   - Done when: both apps start locally, `/api/health` is green, the web app loads with the CSP enabled and no violations, and CI passes.
2. **Authentication and account.**
   - Register (no enumeration), email verification and the verify gate, login/logout/log out everywhere, sessions, password reset, rate limits, `/me`, cleanup job.
   - Settings page: profile, timezone, password change, email change, delete account.
   - Auth pages and proxy redirect.
   - Done when: a new user can register, verify via Mailpit, log in and reach an empty dashboard; settings changes work; deleting the account removes every row.
3. **Food library.**
   - `NutritionCalculator` and test vectors in `@ember/shared`.
   - Food CRUD with piece sizes and default units, archive/restore, search with recent ranking, per-user limit.
   - Foods page and food form.
   - Done when: foods can be created, searched, edited and archived, shared calculator tests pass, and isolation tests pass.
4. **Logging and dashboard.**
   - Entries with snapshots, day endpoint, meals, add/edit/delete with deferred-delete undo, quick add (including editing), copy meal/day.
   - Dashboard components and `AddFoodDialog`.
   - Done when: logging "2 eggs" to Breakfast updates totals instantly, editing the egg food does not change it, and undo works without a server round trip.
5. **Goals.**
   - Date-effective goals API and page; remaining calories and macro progress on the dashboard; first-login goal prompt.
   - Done when: the dashboard shows remaining calories and progress, and changing goals leaves past days unchanged.
6. **Recipes.**
   - Recipe CRUD with ingredients, automatic or fixed cooked weight, servings and computed values.
   - Food-in-use rules; recipe form; logging by grams or servings.
   - Done when: a recipe logged as 1 serving matches the hand-calculated value, and a food edit that would break a recipe is rejected.
7. **Statistics, import and export.**
   - Stats endpoint and page with bar chart, stepped goal line and averages.
   - Import preview/confirm and export; account data export; privacy page.
   - Done when: week, month and 3-month views render correctly, and an exported file re-imports cleanly into a new account.
8. **Production.**
   - Docker images, Caddyfile, `.env`, VPS setup, domain and SMTP sender verification.
   - Encrypted off-site backups, uptime monitor.
   - Playwright E2E run against the production-like stack; responsive and accessibility pass.
   - Done when: the app is live on HTTPS, a backup restore has been tested, and the full E2E flow passes on desktop and mobile viewports.

## 14. Future enhancements (not in v1)

These were deliberately left out to keep v1 simple; the schema and API leave room for each.

- Recipes in import/export (format version 2); importing an account export into a new account.
- Additional portion sizes per food (e.g. "slice" and "loaf" for bread), via a `food_portions` table.
- Goals that differ by day of week (training vs rest days).
- Macro charts over time (stacked or line charts) in statistics.
- CSV export of the food log for analysis in spreadsheets.
- Offline support (a service worker for viewing today's log offline); the app is already installable to the home screen (§8.4).
- Body weight tracking alongside calories.
- A CAPTCHA (e.g. Cloudflare Turnstile) on registration and forgot-password, if signup abuse appears.
- PostgreSQL row-level security as a second layer of data isolation.
- A public OpenAPI document generated from the shared Zod schemas (`z.toJSONSchema`).
- An "active sessions" list in settings with per-session logout.
- Automated deploys: images built in GitHub Actions, pushed to GitHub Container Registry, rolled out over SSH.

## 15. Decision log

Decisions taken in revision 2, with the reason for each, so they can be revisited deliberately.

| Topic | Decision | Reason |
| --- | --- | --- |
| Backend framework | NestJS (TypeScript) instead of Spring Boot | One language across the stack; validation schemas, types and nutrition math are shared instead of mirrored |
| Type sync | Shared Zod package instead of OpenAPI code generation | No generation step and no spec drift; a contract change is a compile error on both sides |
| ORM and migrations | Drizzle + drizzle-kit | SQL-first; expresses partial and expression indexes and CHECK constraints; generated SQL is reviewed and committed |
| Sessions | Own `sessions` table with hashed opaque tokens | Log out everywhere and account deletion are plain SQL; no serialized session objects that can break on deploy |
| CSRF | Custom header + `Origin` / `Sec-Fetch-Site` checks | Safe because the API never enables CORS; avoids fetching and refreshing a CSRF token around login |
| Password hashing | argon2id | Current OWASP recommendation; no BCrypt 72-byte truncation |
| Auth check in the web app | Proxy checks only that the cookie exists; the app layout checks `/me` | No API call on every navigation, no redirect loops with stale cookies |
| CSP | Per-request nonce set by the Next.js proxy | The App Router needs inline scripts; a plain `script-src 'self'` would break the app |
| Nutrition math location | Shared module; API authoritative, web for previews only | Same numbers everywhere without duplicated logic |
| Delete with undo | Client delays the `DELETE` by 5 s | Re-creating an entry would re-snapshot changed or archived foods and fail for quick adds |
| Foods used in recipes | Block base-unit changes and removing a piece size that recipes use | Keeps every recipe computable |
| Cooked weight | `NULL` means automatic (sum of ingredients) | A stored default would go stale when ingredients change |
| Registration | Never reveals whether an email exists | Consistent with forgot-password; the existing owner gets an email instead |
| Copy | Appends to the target meal | Predictable; never deletes the user's entries |
| 3-month period | 91 days (13 weeks) | Weekly bars divide evenly |
| Units | No `g`↔`ml` conversion for foods | Avoids storing densities; recipes treat 1 ml as 1 g only for the automatic cooked weight |
| Versions | Node 26, NestJS 12, Next.js 16, Tailwind v4, PostgreSQL 18, TypeScript 6.0 | Current supported releases at project start (Dec 2026); Node 26 is the Active LTS. TypeScript stays on 6.0 until typescript-eslint and the Nest CLI support TypeScript 7 |
| Module format | ESM everywhere (API, web, shared) | NestJS 12 is ESM-only; one format avoids dual builds |
| Email verification | Switchable with `EMAIL_VERIFICATION`, `off` by default for now | Lets the app run before an email provider is set up; turn it on (`required`) once email delivery works |
| Rate limiting | Own `RateLimitGuard` instead of `@nestjs/throttler` | §9 needs several limits per endpoint keyed on different things (IP, IP + email, email, user). With throttler, every named limit applies to every route unless skipped; per-endpoint rules are clearer |
