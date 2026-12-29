# ASCEND Phase 5 — Repository Audit & Architecture Assessment

Date: 2026-12-29 (pre-implementation audit; findings verified by reading code, not just docs).

## What is genuinely implemented (client)
- **Phase 2 progression**: pure engine (`progressionService.ts`) — XP curve 100+(L-1)*50,
  ranks E/D/C/B/A/S by global level, immutable-style ledger with compensating reversals,
  duplicate rejection by stable `activityId`, hybrid rule (global = all path credits;
  path XP independent). Persisted `ascend.progression.v1`.
- **Phase 3 modules**: Academics (terms/subjects/components, configurable grading schemes,
  SGPA/CGPA with repeat policies, missing marks ≠ 0), DSA (problems/contests/sessions,
  revision cap 3), GATE (profile/subjects/topics/lectures/DPP/PYQ/mocks/revisions,
  configurable syllabus rule), Achievements (user records, evidence labels,
  verificationStatus descriptive only). All award via `moduleXP.awardPathXP` with
  entity-scoped activity ids (e.g. `dsa:problem-solved:{id}`, `gate:pyq:{id}`,
  `academics:marks-finalized:{id}`, `achievements:add:{id}`).
- **Phase 4 gamification**: pure idempotent event processor, quest engine (all statuses),
  deterministic generation, personal quests (tiers 20/45/90, max 3), streaks (local dates),
  20 system achievements + 12 milestones, persistent notifications, celebrations.
  Emission is post-commit from module stores; reversals on delete/uncomplete.
- **Persistence**: versioned AsyncStorage namespaces `ascend.*.v1` per module; validated
  snapshots; stores hydrate in `app/_layout.tsx`. Five tabs; `(auth)` group exists but is a
  Phase-1 placeholder with no fake login (register screen says so explicitly).

## What is still local-only / client-trusted (Phase 5 must fix)
1. XP totals, ledger, quest progress, unlocks, streaks, notifications — all computed and
   stored on-device; a modified client can fabricate any of them.
2. No identity: `player.id` is a local string; no auth, no ownership beyond the device.
3. No sync: data never leaves the device; multi-device impossible.
4. No evidence storage: evidence is a label/link only (honest, but not cloud storage).

## Business rules needing authoritative server equivalents
- XP catalog amounts + eligibility (duplicate/cap/disabled-path rules), level/rank math.
- Per-module award triggers + reversal triggers (delete/uncomplete/unfinalize).
- Event processing: quest contribution matching (path-bound, filters, paused-skip),
  counters, achievement/milestone evaluation, streaks (with player timezone), quest
  generation/claim validation, notification creation (preference-gated).
- Academic finalize recalculation against the stored grading scheme.

## Reuse strategy (no rewrites)
- Client constants are the single source for server catalog values: generate
  `backend/app/core/catalog.py` from `src/constants/*` with a tsx script (no hand-copy drift).
- Client entity shapes map 1:1 to tables (they were designed relational-ready: playerId +
  parent FKs everywhere). Server PKs are string ids preserving client-generated ids so
  offline-created records and historical migration keep stable identities; server-generated
  ids are UUID4 strings. (Documented deviation from strict-UUID PKs, required for
  offline-first id stability and migration fidelity.)
- Existing stores/UI stay as the offline engine and cache. Cloud is additive and inert
  unless `EXPO_PUBLIC_SUPABASE_URL`/`EXPO_PUBLIC_API_URL` are configured — local/demo mode
  remains byte-for-byte the current behavior. No screen rewrites; new `(auth)` screens
  replace the Phase-1 placeholders.

## Target architecture (modular monolith)
- Supabase Auth = identity only (JWT verified by FastAPI via JWKS RS256, or HS256
  `SUPABASE_JWT_SECRET` for legacy projects — both real signature verification).
- FastAPI owns all business rules; PostgreSQL is authoritative; mobile keeps local cache +
  operation queue. Server recomputes every reward from its catalog; client XP amounts are
  never accepted. Migration imports records + events and re-derives XP server-side.
- Evidence: private Supabase Storage bucket via server-issued signed URLs (service role
  stays server-side); MIME/size validated; user can never set `verified`.
- Tests run on SQLite (portable models/Alembic); sandbox has PostgreSQL client tools but
  no server binary. Docker + compose provided for real PostgreSQL deployment. No
  production deployment is performed or claimed in this phase.
