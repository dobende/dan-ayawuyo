# CampCare

A university maintenance request and tracking portal. Students/staff submit maintenance
requests, maintenance officers work through their assigned queue, and administrators assign
tasks, manage users, and export reports.

**Stack:** NestJS (backend API) + SvelteKit (frontend, acting as a backend-for-frontend) +
PostgreSQL + Redis + Cloudinary (file uploads) + SMTP (email notifications), managed as a
pnpm workspace monorepo.

## Prerequisites

- **Node.js 20+** (Node 24 also works)
- **Docker** and **Docker Compose** (for local Postgres + Redis)
- **pnpm** — if you don't have it, enable it via Corepack (ships with Node):
  ```bash
  corepack enable
  corepack prepare pnpm@latest --activate
  ```

## 1. Clone and install dependencies

```bash
git clone <this-repo-url> campcare
cd campcare
pnpm install
```

This installs dependencies for both `packages/backend` and `packages/frontend`.

## 2. Configure environment variables

This is the part most likely to trip you up: **there are three separate `.env` files**, and
each one is read by a different part of the stack. `.env.example` at the repo root documents
every variable that exists across the whole project — copy it into all three locations, then
trim each copy down to what that piece actually needs.

```bash
cp .env.example .env                        # used by `docker compose` (Postgres/Redis container config)
cp .env.example packages/backend/.env        # used by the NestJS app — needs almost everything
cp .env.example packages/frontend/.env       # used by the SvelteKit app — needs far less
```

**`packages/backend/.env`** — fill in real values for:
- `DATABASE_URL`, `REDIS_URL` — leave as-is if you're using the Docker Compose services below
- `ALLOWED_DOMAINS` — comma-separated email domains allowed to self-register
- `DEFAULT_USER_PASSWORD` — temp password assigned when an admin creates a user from the dashboard
- `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` — from your Cloudinary dashboard (needed for evidence photo uploads; the app still works without it, uploads just fail gracefully)
- `MAIL_HOST` / `MAIL_PORT` / `MAIL_USER` / `MAIL_PASSWORD` / `MAIL_FROM` — any SMTP provider (Gmail with an [App Password](https://myaccount.google.com/apppasswords), Mailtrap for testing, etc.)
- `FRONTEND_URL` — leave as `http://localhost:5173` for local dev
- `ADMIN_EMAIL` / `ADMIN_NAME` / `ADMIN_PASSWORD` — used once by the seed script (see step 4)

**`packages/frontend/.env`** — only these matter, delete the rest:
```env
BACKEND_API_INTERNAL_URL="http://localhost:3000"
REDIS_URL="redis://localhost:6380"
REDIS_CHANNEL="campcare-updates"
```

**Root `.env`** — only `DATABASE_URL`/`REDIS_URL`-adjacent values matter here; it's consumed by
`docker-compose.yml`, which actually hardcodes the dev Postgres/Redis credentials already, so
this file mostly matters once you move to `docker-compose.prod.yml`.

## 3. Start Postgres and Redis

```bash
pnpm dev:services
```

This starts two containers via Docker Compose:
- Postgres on `localhost:5433` (not the default 5432, so it won't clash with a Postgres you
  might already have running)
- Redis on `localhost:6380` (same reasoning, avoids clashing with 6379)

Stop them later with `pnpm stop:services`.

## 4. Set up the database

```bash
cd packages/backend
npx prisma generate       # generates the Prisma client
npx prisma migrate deploy # applies existing migrations
```

Then seed the first administrator account (self-registration can only ever create
`STUDENT_STAFF` accounts — this is the only way to bootstrap an admin):

```bash
pnpm db:seed
```

This creates (or promotes, if the email already exists) an `ADMIN` user using the
`ADMIN_EMAIL` / `ADMIN_NAME` / `ADMIN_PASSWORD` values from `packages/backend/.env`.

## 5. Run the app

From the repo root:

```bash
pnpm dev
```

This runs the backend and frontend concurrently:
- Backend (NestJS API): **http://localhost:3000**
- Frontend (SvelteKit): **http://localhost:5173** ← open this in your browser

Or run them in separate terminals if you want independent logs:

```bash
pnpm dev:backend
pnpm dev:frontend
```

Log in with the admin account you seeded in step 4, or register a new account (with an email
matching one of your `ALLOWED_DOMAINS`) to try the student flow.

## API docs

With the backend running in non-production mode, Swagger UI is available at
**http://localhost:3000/api/docs**.

## Running tests

```bash
pnpm --filter backend test             # backend unit tests
pnpm --filter backend test:e2e         # backend integration tests (needs Postgres running)
pnpm --filter frontend test:e2e        # Playwright end-to-end tests
```

> `pnpm test` at the repo root also tries to run frontend unit tests via Vitest, but there
> currently aren't any (`src/**/*.{test,spec}.ts` — only the Playwright e2e tests under
> `packages/frontend/e2e/` exist), so that specific command exits non-zero. Not a broken
> install — just no unit tests written yet on the frontend side.

## Troubleshooting

- **`pnpm: command not found`** — run the Corepack steps under Prerequisites, then retry.
- **Backend fails to connect to Postgres/Redis** — make sure `pnpm dev:services` is running
  (`docker ps` should show `campcare-postgres-dev` and `campcare-redis-dev`), and that
  `DATABASE_URL`/`REDIS_URL` in `packages/backend/.env` point at ports `5433`/`6380`.
- **Email or Cloudinary upload failures in the logs** — these are non-fatal by design (a
  ticket still gets created even if the evidence photo or notification email fails). If you
  don't care about email/uploads for local testing, you can leave the Cloudinary/Mail values
  as placeholders; the app degrades gracefully.
- **Editing `.env` while the backend is running** — `nest start --watch` doesn't reload on
  `.env` changes, only on source file changes. Restart `pnpm dev:backend` after editing env vars.
- **No admin account / locked out** — re-run `pnpm db:seed` from `packages/backend` at any
  time; it's idempotent and will promote an existing account to `ADMIN` instead of failing.

## Production deployment

See `docker-compose.prod.yml` and `deploy/` for the Docker + Nginx + Let's Encrypt setup used
for a VPS deployment (not needed for local development).
