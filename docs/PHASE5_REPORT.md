# ASCEND Phase 5 Report — Backend, Database, Auth & Cloud Sync

**Date:** 2026-12-29
**Scope:** Transform ASCEND from a purely local app into a secure multi-user
cloud platform — authoritative FastAPI/PostgreSQL backend, Supabase Auth
identity, offline-first mobile sync — without replacing any Phase 2/3/4
behaviour. Local mode is unchanged and remains the default when cloud env
vars are absent.

Audit: `docs/PHASE5_AUDIT.md`. Backend runbook: `backend/README.md`.

---

## 1. What was built

### Backend (`backend/`, FastAPI modular monolith — 39 tables)

- **Stack:** FastAPI + Pydantic v2 + SQLAlchemy 2.x + Alembic + PostgreSQL
  (SQLite supported for local dev/tests). Supabase is used for Auth (JWT
  verification: RS256/JWKS, legacy HS256, dev HS256) and private evidence
  storage only; all business logic lives in FastAPI services.
- **Core:** env config with production fail-fast (refuses dev auth, missing
  secrets, non-PostgreSQL), request-ID middleware, structured error envelope
  `{error:{code,message,details},requestId}`, rate limiting, explicit CORS,
  ownership-scoped repositories (identity always from the verified token —
  client-supplied `playerId` is ignored).
- **Domains (server-authoritative mirrors of the client):** player
  profiles/settings + account deletion cascade; academics (configurable
  grading schemes/bands, components, server-recalculated results — missing
  marks are never treated as zero); DSA (duplicate detection, revision caps,
  session/contest awards); GATE (topic status machine, lectures/DPP/PYQ/
  mocks/revisions, syllabus analytics); achievements (central definitions,
  evidence-gated verification — users can never self-verify); quests
  (daily/weekly generation, personal quests with cooldown/limits, milestone
  unlocks, claims paid exactly once); immutable XP ledger (idempotency keys,
  compensating reversals only, server-catalog amounts — client XP amounts
  are rejected/stripped); timezone-aware streaks (player IANA tz, DST-safe);
  notifications with preference gating.
- **Sync:** push with per-operation savepoints + persisted op results
  (replays return `duplicate`), partial-failure tolerance per batch; pull
  with server cursors + tombstones; first-login migration importer that
  re-derives every reward server-side, cross-checks client ledger/quest
  amounts into a mismatch report, and skips provisional demo awards.
- **Storage:** private evidence bucket via Supabase Storage REST with
  service-role key server-side only; randomized paths, MIME/size limits,
  signed upload/view URLs (1h). Unconfigured storage returns an honest 503.
- **Deployment:** `Dockerfile` (migrations + uvicorn), `docker-compose.yml`
  (PostgreSQL 16 + API), Alembic revision `1514538e37ec_phase5_initial_schema`.

### Mobile (`src/config/cloud.ts`, `src/services/{supabaseClient,apiClient,cloudSyncService}.ts`)

- `@supabase/supabase-js` with AsyncStorage session persistence; only
  `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` /
  `EXPO_PUBLIC_API_URL` are read (root `.env.example` documents them; the
  service-role key never appears in the app).
- Diff-based offline-first sync: local changes are hashed against a
  persisted ack-baseline and pushed as idempotent operations (dependency
  ordered: profiles → schemes → terms/subjects → topics → records → claims);
  then cursor pull applies server changes, tombstone deletions, gamification
  snapshot, and ledger reconciliation (server summary + ledger replace local
  totals when they diverge). First sign-in migrates pre-existing local data
  via `/sync/migrate`; local data is never deleted before server ack.
- Background triggers: store subscriptions (debounced 1.5s), app foreground,
  auth state changes. All failures are captured into sync status and never
  break local play. New **Cloud Account** screen (Profile → Cloud account):
  sign in/up/out, sync now, last-sync/error display, account deletion.
- `uploadEvidenceFile()` implements the signed-URL web upload flow.

No Phase 2/3/4 files were behaviourally changed: stores/services keep their
commit semantics (remote application goes through the same set+persist
paths), and the cloud layer is inert when env vars are absent.

---

## 2. Verification actually run

### Backend test suite — `cd backend && python -m pytest tests -q`

**61 passed** (SQLite, dev HS256 through the real verification path):

| File | Tests | Covers |
|---|---|---|
| `tests/unit/test_progression.py` | 4 | XP curve parity with client constants, level boundaries, ranks |
| `tests/unit/test_streak.py` | 4 | Player-timezone local dates, DST spring-forward, gaps/milestones fire once |
| `tests/unit/test_grading.py` | 7 | Rounding modes, missing ≠ 0, band lookup, SGPA/CGPA, repeat policies, unpointed-subject dilution parity |
| `tests/api/test_auth_security.py` | 12 | Missing/bad/expired/wrong-audience/no-subject tokens, username uniqueness, `/auth/me`, arbitrary-XP rejection, forged-event rejection, custom-event dedupe, account deletion cascade |
| `tests/api/test_xp_idempotency.py` | 7 | Award-once, revision cap 3, compensating reversals, global/path XP, disabled-path suppression, level-up counter |
| `tests/api/test_quests.py` | 8 | Idempotent generation, progress+claim-once+double-claim 409, ≤3 personal quests, pause/cancel/expiry, objective-edit reset |
| `tests/api/test_modules.py` | 5 | Academics finalize+snapshot (85% → SGPA 9.0), incomplete-finalize 422, GATE awards/reversals/analytics, server-priced unverified achievement records |
| `tests/api/test_sync.py` | 6 | Push upsert + opId replay, partial batch failure, pull cursor + tombstones, migration recompute (130→155 incl. level-up achievement) + idempotency, profile/field fidelity, quest-reward tamper correction |
| `tests/api/test_evidence.py` | 1 | Signed upload/view flow via mocked Supabase transport; MIME/size rejection; service key used server-side only |
| `tests/security/test_idor.py` | 6 | Cross-user invisibility/immutability (problems, subjects, quests, notifications), payload `playerId` spoofing ignored, evidence ownership-before-config ordering |

### Migrations — Alembic cycle on a fresh database

```
alembic upgrade head   -> 40 tables (39 + alembic_version), revision 1514538e37ec
alembic downgrade base -> only alembic_version remains
alembic upgrade head   -> 1514538e37ec (head)   ✓
```

### Live server smoke (real uvicorn process, dev HS256)

```
GET  /health                    -> 200 {"status":"ok"}
GET  /health/ready              -> 200
GET  /progression/summary (no token) -> 401 unauthenticated envelope + requestId
POST /player                    -> 201 liveastra (Asia/Kolkata)
POST /dsa/problems (hard solved) -> 201
GET  /progression/summary       -> globalXP 145 (40 solve + 20 first-solve + 60 first-hard + 25 first-levelup), level 2, streak 1
GET  /quests                    -> 12 quests generated
GET  /notifications             -> 3 achievement-unlocked
```

### Mobile regression suite (unchanged behaviour)

```
npm run test:progression -> 21 passed, 0 failed
npm run test:phase3      -> 42 passed, 0 failed
npm run test:phase4      -> 43 passed, 0 failed
npx tsc --noEmit         -> clean (exit 0)
npx expo-doctor          -> 20/20
npx expo export android  -> OK (bundle; no Android SDK in sandbox for APK/AAB)
npx expo export web      -> OK (last, for preview)
```

### Browser check (web export, unconfigured cloud = local mode)

Playwright against the preview server: app boots, Profile shows the new
**Cloud Account** section ("Not configured in this build"), `/cloud-account`
renders the honest not-configured state with env guidance — **0 console
errors**. Screenshots: `screenshots/phase5/01-home.png`,
`03-profile-cloud-row.png`, `04-cloud-account-direct.png`.

---

## 3. Acceptance scenarios

- **A — Offline progress claim ack:** quests paid exactly once server-side;
  double claim → 409; claims for quests the server never saw (offline
  creations) are rejected until the quest + evidence sync. *(pytest: quests
  claim-once, sync push/claim rejection)*
- **B — First-login migration:** local records import through domain
  services, rewards re-derived (hard solve 40 + session 10 + achievements
  20/60/25 = 155 in test), batch replays return the stored report without
  re-awarding; local data untouched until ack. *(pytest: migration suite)*
- **C — Corrupted/incorrect local ledger:** client amounts are cross-checked
  (wrong problem amount and inflated quest `xpReward` 9999 both reported as
  mismatches and corrected to catalog values 40/25); provisional demo awards
  are skipped and listed, never imported as truth. *(pytest)*
- **D — Second device:** cursor pull returns missed changes, gamification
  snapshot, and tombstones so a fresh device converges; ledger reconciliation
  replaces local totals with the server summary/ledger. *(pytest at API
  level; mobile pull-apply implemented and type-checked)*
- **E — Privacy & deletion:** every query is ownership-scoped (404, not
  crash, for other users' ids — including client-id collision attempts,
  which surface as clean 409/404); `DELETE /player/me` cascades all data,
  frees the username, and triggers evidence object cleanup. *(pytest: IDOR
  suite + deletion cascade test)*
- **F — Security:** token verification rejects missing/bad-signature/
  expired/wrong-audience/subject-less JWTs; module XP cannot be claimed from
  `/progression/complete` (422 → module endpoints, server-validated
  eligibility); forged XP-bearing events rejected; custom events stripped of
  client XP; evidence gated by ownership before storage config; no secrets
  in logs (request IDs only). *(pytest: auth/security suites)*

Bugs found by the suite and fixed during Phase 5: global client-ID PK
collisions across users (now 409 on create / 404 on foreign update),
`EducationProfileOut` import crash, naive/aware datetime comparison in sync
pull, missing tombstones on REST deletes, evidence ownership ordering +
camelCase wire keys, achievement evaluation snapshot lag (now fixpoint —
level-up achievements land in the same commit, client-faithful), CGPA
denominator parity, and loose quest-reward expectations in the migration
importer (now rotation + template matching).

---

## 4. Deployment

1. **Supabase (one-time):** create project → enable Email auth → create a
   **private** Storage bucket named `evidence` → copy URL + anon key.
   (Server-only: service-role key. See `backend/README.md` for the checklist.)
2. **Backend:** `cd backend && cp .env.example .env` (set `DATABASE_URL`,
   `ENVIRONMENT=production`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
   `SUPABASE_JWT_MODE=rs256`, `SUPABASE_JWKS_URL`, `ALLOWED_ORIGINS`) →
   `docker compose up --build` (runs `alembic upgrade head`, then uvicorn).
3. **Mobile:** set `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`,
   `EXPO_PUBLIC_API_URL` in `.env` (repo root) and rebuild/export.

## 5. Honest limitations

- **No live Supabase project was available in the sandbox.** Auth is tested
  through the dev/legacy HS256 verification path (same `verify_token`
  entrypoint); the RS256/JWKS production path is implemented against
  Supabase's documented JWKS shape but was not exercised against a real
  issuer. Evidence upload is tested with a mocked Supabase Storage
  transport.
- **No PostgreSQL server or Docker in the sandbox.** Tests run on SQLite
  with the same models; the Alembic migration is portable DDL and the
  compose/Docker wiring is provided but was not built here. The Dockerfile
  entrypoint was smoke-tested via an equivalent direct uvicorn run.
- **Second-device convergence is verified at the API level** (cursor pull +
  tombstones + summary tests), not with two physical devices.
- **Native evidence file picking** needs a document-picker dependency; the
  signed-URL upload service + web flow are implemented, native UI choice is
  deferred. Grading-scheme deletions are not propagated by sync (no server
  delete handler — upserts only); notification deletions propagate via REST
  best-effort during push. Conflict policy is local-first for entities the
  user changed since the last ack, server-wins otherwise, tombstone-wins on
  deletes — documented in `cloudSyncService`.
- iOS/Android native builds were not produced (no Android SDK/Xcode in the
  sandbox); Metro bundle/export verified instead.
