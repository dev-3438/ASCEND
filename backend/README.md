# ASCEND Backend (Phase 5)

Modular-monolith FastAPI service that is the authoritative source of truth for
ASCEND player data. Supabase provides identity (Auth) and private evidence
storage; FastAPI owns all business rules; PostgreSQL stores the data. The
mobile app keeps an offline cache + operation queue and syncs through this API.

## Layout
- `app/main.py` — app factory, middleware (request ids, CORS, rate limiting), error envelope
- `app/core/` — config, database, JWT verification, dependencies, rate limiting, logging
- `app/models/` — SQLAlchemy models (39 tables)
- `app/schemas/` — Pydantic wire schemas (camelCase to match the mobile client)
- `app/repositories/` — ownership-scoped queries (every query filters by token-derived player)
- `app/services/` — business logic: progression engine mirror, events, quests,
  achievements, streaks, grading, domain modules, sync, storage
- `app/core/catalog.py` — GENERATED from the mobile client's `src/constants/*`
  (`npx tsx scripts/gen-server-catalog.ts` at repo root). Do not edit by hand.
- `migrations/` — Alembic (initial migration included)

## Configuration
Copy `.env.example` to `.env`. Identity verification modes:
1. `SUPABASE_URL` set → RS256 verification against the project JWKS endpoint.
2. `SUPABASE_JWT_SECRET` set → HS256 (Supabase legacy projects).
3. `DEV_JWT_SECRET` → local development/tests only; refused in production.
Production (`ENVIRONMENT=production`) requires PostgreSQL and a real Supabase
verification configuration; the app refuses to start otherwise.
The Supabase **service-role key is server-side only** (storage + account
deletion) and must never be shipped in the mobile app.

## Local development (SQLite)
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env   # set DEV_JWT_SECRET to a long random string
AUTO_CREATE_TABLES=true DEV_JWT_SECRET=... .venv/bin/uvicorn app.main:app --reload --port 8000
```
`AUTO_CREATE_TABLES=true` is a dev convenience; production uses Alembic.

## PostgreSQL via Docker
```bash
docker compose up --build
```
Runs PostgreSQL 16 + API; the API container applies `alembic upgrade head`
then starts uvicorn. For controlled production deploys, run migrations as a
separate release step before starting the new API version.

## Supabase setup (one-time)
1. Create a project. Authentication → Providers → Email enabled.
2. Authentication → URL Configuration: add your app's redirect/deep-link URLs.
3. Project Settings → API: copy Project URL + anon key (mobile) and the
   service-role key (server env only). JWT secret (legacy tab) if using HS256.
4. Storage → create a **private** bucket named `evidence` (or set
   `SUPABASE_STORAGE_BUCKET`). No public policies: the API mediates all access
   with signed URLs. RLS is not relied upon because all access goes through
   FastAPI with application-level ownership checks.
5. Set mobile env: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`,
   `EXPO_PUBLIC_API_URL` (see repo-root `.env.example`).

## Migrations workflow
```bash
DATABASE_URL=postgresql+psycopg2://... .venv/bin/alembic upgrade head
.venv/bin/alembic revision --autogenerate -m "describe change"   # after model edits
.venv/bin/alembic downgrade -1                                   # rollback check
```
Never edit production schemas by hand; back up before destructive migrations.

## Tests
```bash
.venv/bin/python -m pytest tests -q
```
Tests use isolated SQLite databases (fresh engine per test module) and
HS256 dev tokens signed for the test verifier — no production data involved.

## Deployment notes
- Host behind HTTPS only; set `ALLOWED_ORIGINS` to your exact app/web origins.
- Run migrations in the release pipeline before rolling out new code.
- Rate limiting is in-memory per instance; for multi-instance deployments put
  a shared limiter (e.g. Redis-backed) behind the same interface.
- OpenAPI docs at `/docs`; health at `/health` and `/health/ready`.
