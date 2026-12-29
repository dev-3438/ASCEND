# ASCEND — Phase 2: Player System, XP Engine & Dashboard

**Your real life. Your progression.**

ASCEND is an anime-inspired RPG progression app for students. Real-world
learning becomes player progression across four *independent* paths:

| Path | Colour | Headline metric (demo) |
|---|---|---|
| Academics | Blue | CGPA |
| DSA | Green | Problems solved |
| GATE | Purple | Syllabus completion |
| Achievements | Gold | Achievements unlocked |

Plus a separate **global** player level / XP / rank. Global progression is
earned across enabled paths — it is never derived from path levels.

## Phase 1 scope (this build)

- Expo SDK 58 · React Native 0.88 · React 19 · TypeScript strict
- Expo Router file-based navigation with route groups
- Centralised theme system: **Dark / Light / System**, persisted on-device
- Premium splash sequence (native splash → animated in-app splash → tabs)
- Five-tab shell: Home · Progress · Quests · Awards · Profile
- Reusable UI kit and demo dashboard (player card, 4 path cards, quests)

**Not in Phase 1:** accounts/auth, Supabase/backend, real XP/level math,
quest completion logic, platform integrations, cloud sync. Login/register
and onboarding screens exist as route scaffolds only (no fake auth).
All statistics are clearly-labelled demo placeholders.

## Phase 2 (implemented on top of Phase 1)

- **Player profile** — id, username, preset avatar, creation date,
  education level, enabled paths, statistics (activities, achievements,
  current/longest streak). Editable in Profile and onboarding.
- **XP engine** (`src/services/progressionService.ts`) — pure functions:
  `calculateLevel`, `xpRequiredToAdvanceFromLevel`,
  `cumulativeXPForLevel`, `calculatePathProgression`, `calculateRank`,
  `applyAward`, `applyReversal`. Curve: level-up cost = 100 + 50×(level−1)
  XP. Levels/ranks are always derived from lifetime XP totals, never stored.
- **Hybrid progression** — global XP (seed: 3,180 → Level 10, C-RANK) is
  earned from every enabled path; each path (Academics/DSA/GATE/
  Achievements) keeps its own total and level. Global level is never
  derived from path levels.
- **XP ledger** — every award is a transaction (activity instance id,
  path, signed amount, type, timestamp, status). Duplicates for the same
  activity are rejected; corrections are compensating `reversed` entries.
- **Dashboard** — engine-driven status card, next-milestone card,
  activity overview, enabled path cards (tap → `/path/[id]`), recent
  activity, and a dedicated **Activity History** screen with path filters
  and reversals. Demo rewards are logged from History (controlled demo
  mechanism; real validation arrives in Phase 3/backend).
- **Persistence** — player + ledger snapshot in AsyncStorage
  (`ascend.progression.v1`), restored on launch (seeded demo on first run).
- **Animations** — spring XP bars, floating `+XP` confirmations, staggered
  dashboard entrance, and a level-up/rank-up overlay (reduced-motion aware).
- **Tests** — `npm run test:progression` (21 pure-engine checks).

## Run it

Requires **Node ≥ 22.13** (Expo SDK 58 requirement) and npm.

```bash
# install (already done in this workspace checkout)
npm install

# TypeScript check + Phase 2 engine tests
npm run typecheck
npm run test:progression

# Start Metro for Android (Expo Go or a dev build)
npm run android        # = expo start --android
# or scan the QR code with Expo Go:
npx expo start

# Web preview (same UI, useful for quick design review)
npm run web

# Production JS bundles (verifies Metro bundling per platform)
npm run export:android
npm run export:web
```

> A native Android *APK* needs the Android SDK locally or EAS Build
> (`npx eas-cli@latest build --platform android`). This sandbox has no
> Android SDK, so verification here is: `tsc --noEmit`, `expo-doctor`,
> Android + web Metro exports, and running the web build.

## Project structure

```
app/                          Expo Router routes (only routes live here)
├── _layout.tsx               Providers, native-splash gating, root Stack
├── index.tsx                 Animated splash / bootstrap screen
├── activity-history.tsx      XP ledger history + demo activity log
├── path/[id].tsx             Per-path progression detail (Phase 3 module placeholder)
├── (auth)/                   login, register  (Phase 2 scaffolds)
├── onboarding/               player → education → paths → goals
└── (tabs)/                   Home, Progress, Quests, Awards, Profile

src/
├── theme/                    colors, typography, spacing, ThemeProvider, useTheme
├── components/
│   ├── ui/                   AppScreen, buttons, bars, cards, avatar, badges…
│   ├── cards/                PathCard (grid + list variants)
│   ├── navigation/           (tab bar lives in app/(tabs)/_layout.tsx)
│   └── system/               AppIcon (SVG set), AscendEmblem
├── features/
│   ├── player/               PlayerStatusCard
│   ├── quests/               QuestCard
│   └── achievements/         AchievementCard
├── stores/                   Zustand theme store + persisted progression store
├── services/                 progression engine, streaks, seed, persistence, selectors
├── types/                    progression, player, quest, achievement, theme
├── constants/                app strings, labelled demo data
└── utils/                    progress ratio / formatting helpers
assets/                       app icon, adaptive icon, splash emblem (generated)
docs/                         architecture notes
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for decisions and the
recommended Phase 2 plan.

## Design system

Dark-first futuristic RPG system UI — restrained, low-glow, readable.

- Dark: bg `#080F1D`, surface `#121F32`, primary blue `#368BFF`, cyan `#48D8E8`
- Light: bg `#F1F5FB`, surface `#FFFFFF`, primary `#2164C6`
- Path hues are constant across schemes (contrast-adjusted in light mode)

Every colour on screen comes from `src/theme/colors.ts` via `useTheme()` —
components never hardcode theme colours. Path identity colours
(Academics/DSA/GATE/Achievements) are centralised in the same module.

## Theme switching

Profile → Appearance → **Dark / Light / System**. The choice is stored in
AsyncStorage (`ascend.theme.preference.v1`), applied instantly app-wide,
and the root navigator holds the native splash until the stored preference
has loaded so there is no colour flash on launch. The status bar follows
the resolved scheme.

## Verification (Phase 1 + Phase 2)

Run in this workspace:

```bash
npm run typecheck   # tsc --noEmit (strict)
npm run doctor      # expo-doctor
npm run export:android
npm run export:web
```

Phase 2 results: `tsc` clean, `expo-doctor` 20/20, engine tests 21/21,
Android + web exports pass, and a Playwright runtime pass (seed dashboard →
demo awards → Level 11 overlay → reversal → username/avatar edits → path
disable/re-enable → reload persistence → theme switch) with zero console
errors. Screenshots live in `screenshots/` (`p2-*` = Phase 2).
Full details in `docs/ARCHITECTURE.md`.

## Phase 5 — Backend, Database, Auth & Cloud Sync (implemented)

ASCEND now ships with an authoritative FastAPI/PostgreSQL backend
(`backend/`) and optional Supabase-backed cloud sync in the app. Supabase
provides identity only (JWT verification + private evidence storage); every
domain rule — XP ledger, quests, grading, streaks — is recomputed
server-side. The mobile app syncs offline-first (diff-based push with
per-operation acks, cursor pull with tombstones, first-login migration of
pre-existing local data) and remains fully local when the `EXPO_PUBLIC_*`
env vars are absent (see `.env.example`).

```bash
# Backend (Docker: PostgreSQL + API, runs Alembic migrations on start)
cd backend && cp .env.example .env   # fill DATABASE_URL, SUPABASE_*, secrets
docker compose up --build
# or locally:  uvicorn app.main:app --reload   (SQLite via DATABASE_URL)

# Backend tests (auth, XP idempotency, quests, sync, security/IDOR, evidence)
cd backend && python -m pytest tests -q    # 61 passed

# Mobile cloud config (root .env): EXPO_PUBLIC_SUPABASE_URL,
# EXPO_PUBLIC_SUPABASE_ANON_KEY, EXPO_PUBLIC_API_URL  (never the service-role key)
```

Phase 5 verification: backend suite 61/61, Alembic upgrade→downgrade→upgrade
clean (40 tables), live uvicorn smoke (auth → player → hard solve = 145 XP,
12 quests, notifications), mobile suites unchanged (21/42/43), `tsc` clean,
Doctor 20/20, Android/web exports OK, browser check of the Cloud Account
screen with 0 console errors. Full details: `docs/PHASE5_REPORT.md`;
backend runbook: `backend/README.md`.
# ASCEND
