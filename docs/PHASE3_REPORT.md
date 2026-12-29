# ASCEND — Phase 3 Master Report

Phase 3 is complete. Academics was finished, and DSA, GATE and Achievements were built as
functional local-first modules integrated with the Phase 2 XP engine, history and dashboard.
No backend/cloud was added; Phase 4 was not started.

## 1. Features implemented

**Academics (completed)** — education profile (all levels incl. custom, institution,
university/board, free-text degree, years, scheme, duration/terms/credits); term CRUD with
confirm-then-complete/reopen (dates never auto-complete); subject CRUD (theory/practical/
lab/project/elective/other; credits; repeat flag; finalized state); per-component marks
(internal/external/practical/assignment/project/custom; obtained 0..max validated; missing
kept distinct from zero); fully configurable grading schemes (bands, fail threshold,
rounding, inclusion rules for failed/withdrawn/non-credit/repeats, CGPA→% multiplier);
credit-weighted SGPA/CGPA, immutable finalized snapshots; analytics and a domain history
separate from the XP ledger.

**DSA** — problems (8 preset platforms + custom; 22 preset topics + custom; URL/difficulty/
status/dates/time/notes/solution ref/attempts; duplicate detection by URL or title+platform;
attempted/unsolved never counted as solved); contests (rank, optional ratings — change only
when both present); practice sessions (kept out of problem double-counts); topic progress,
analytics (monthly/weekly, difficulty, topic, platform, streaks) using the existing chart
components only.

**GATE** — configurable profile (year, free-text papers with CS/DA/EC/EE/ME/CE starter
catalogues, goals, syllabus rule); subjects/topics with 5-stage status (Learning ≠ completed),
configurable syllabus %; lectures, DPPs and PYQs with computed accuracy (null at zero
attempts, never ÷0), PYQ-by-year views, mocks (records only, never presented as predictions),
revisions with stale-topic surfacing (>30 days).

**Achievements** — 11 preset categories + custom; title/date/org/issuer/evidence
(none/link/local-reference)/notes; verification and rarity labels that are descriptive
only (the app claims no official verification; "verified" requires evidence); collection
with search/category/rarity filters and statistics; dashboard, detail, add/edit.

**Cross-module** — every valid activity: record → stable activity ID → Phase 2 engine →
path XP + global XP + ledger; independent path/global levels; Home/Progress/path-detail
show real enabled-path metrics (CGPA · solved count · syllabus % · recorded count); Awards
tab reads the real Achievements store; unified Activity History merges the XP ledger with
domain histories (kept logically distinct) with path filters; Profile shows the real
achievement count.

## 2. Screens (39 new route files)

- Academics (12): dashboard, profile, terms, term create/edit, term detail, subject
  create/edit, subject detail, marks, analytics, grading schemes, history.
- DSA (9): dashboard, problems, problem add/edit, problem detail, topics, contests,
  sessions, analytics.
- GATE (14): dashboard, profile, subjects, subject add/edit, subject detail, topic
  add/edit, topic detail, lectures, DPP, PYQ, mocks, revisions, analytics.
- Achievements (4): dashboard, collection, achievement add/edit, detail.

## 3. Files created

Domain layer (17): `src/types/{academic,dsa,gate,achievements}.ts`,
`src/constants/{academicRewards,dsa,gate,achievements}.ts`,
`src/services/{academicGradingService,academicSelectors,academicValidation,academicPersistence,
dsaService,dsaPersistence,gateService,gatePersistence,achievementsService,
achievementsPersistence,moduleXP,dashboardSelectors,unifiedActivity}.ts`,
`src/stores/{academicsStore,dsaStore,gateStore,achievementsStore}.ts`,
`src/features/shared/components/ModuleUI.tsx`, `src/features/shared/useModuleDashboard.ts`,
plus academics feature components (`FormField`, `OptionChips`, `BarChart`, `TermCard`,
`SubjectCard`) and `scripts/verify-phase3.ts`.

## 4. Files modified

`app/_layout.tsx` (hydrates all four module stores, registers module stack screens),
`app/(tabs)/index.tsx`, `app/(tabs)/progress.tsx`, `app/(tabs)/awards.tsx` (rewritten on
real data), `app/(tabs)/profile.tsx`, `app/path/[id].tsx` (real metric + module entry),
`app/activity-history.tsx` (unified module activity), `package.json` (`test:phase3`),
`docs/ARCHITECTURE.md`. The Phase 1/2 XP engine itself was not replaced or altered.

## 5. Architecture

Per module: typed models → constants (all XP/catalogues) → pure services (validation,
calculation, selectors, persistence adapters) → Zustand store (CRUD + XP) → screens.
Business logic lives outside components; screens never touch AsyncStorage. Every record
carries `playerId`, parent FKs and ISO timestamps — PostgreSQL/FastAPI-ready with no
backend in this phase. Shared UI helpers are centralized in `ModuleUI.tsx`; lists use
FlatList patterns validated at 100–550 record scale in tests.

## 6. Data models

See `docs/DATABASE.md`. Persistence keys: `ascend.academics.v1`, `ascend.dsa.v1`,
`ascend.gate.v1`, `ascend.achievements.v1` — independent of, and never overwriting,
`ascend.progression.v1`. Corrupt/foreign snapshots are rejected safely.

## 7. XP integration

Configurable constants only: Academics subject 5 / marks finalized 15 / semester 50 /
profile 25 / study session 10. DSA easy 10 / medium 20 / hard 40 / session 10 / contest 25 /
revision 5 (max 3 per problem). GATE lecture 15 / DPP 20 / PYQ 25 / mock 50 / topic-learning
stage 10 / revision 10. Achievements add 30 / project milestone 40 / internship 60 /
certificate 30 / competition 75 / major award 100 (fixed at creation; edits earn 0).
Anti-farming: stable entity-scoped activity IDs, duplicate rejection by the engine,
edits/toggles/views earn nothing, deletions reverse via compensating ledger entries,
disabled paths earn nothing while their data persists.

## 8. Persistence

Versioned AsyncStorage snapshots per module behind `*Persistence.ts` adapters; hydration
wired once in `app/_layout.tsx` for all stores; loading/error/retry/saving/success states
in forms; safe URLs validated; no secrets, fake auth or fake uploads (evidence is a link or
a local reference string only).

## 9. Tests

`npm run test:phase3` — 42/42 passed: grading correctness (credit-weighting, repeat policy,
failed/non-credit/withdrawn exclusion, rounding modes, snapshot immutability, no assumed
9.5×), DSA integrity (solved vs attempted, duplicates, streaks, contest ratings, revision
cap, 550-problem scale), GATE rules (no ÷0, Learning ≠ complete, syllabus rules, stale
revisions, multi-paper catalogues), achievement rules (verified-needs-evidence, reward
mapping), cross-module XP (duplicates blocked, reversals restore, path/global independence,
disabled-path blocking), persistence round-trips and corrupt handling, dashboard/unified
selectors. `npm run test:progression` — 21/21 passed (Phase 2 engine unbroken).

## 10. Runtime verification (actually run)

- `npx tsc --noEmit` — clean, 0 errors.
- `npx expo-doctor` — 20/20 checks passed.
- `npx expo export --platform android` — succeeded (Hermes bundle produced; no native APK
  was built — this sandbox has no Android SDK).
- `npx expo export --platform web` — succeeded, all module routes bundled.
- Playwright (Chromium, mobile viewport) against the web export — 9 routes rendered
  (Home, Progress, Academics, DSA, GATE, Achievements, Awards, Activity History, path
  detail), 0 console errors; end-to-end: added a DSA problem in the browser → it appeared
  on the DSA dashboard, DSA XP rose 980 → 990, monthly chart updated, and all five storage
  keys (`ascend.progression.v1`, `ascend.academics.v1`, `ascend.dsa.v1`, `ascend.gate.v1`,
  `ascend.achievements.v1`) were present in localStorage. Screenshots: `screenshots/p3-*`.

## 11. Known limitations

- Local-only: no accounts, sync, cloud backup or cross-device restore.
- The Phase 2 demo seed still provides the demo player's global XP/statistics on first run
  (pre-existing behavior, labeled "Demo mode" in-app); all module metrics themselves are
  computed from real records only and start at honest zeros.
- GATE paper catalogues are starter sets (CS/DA/EC/EE/ME/CE); other papers are fully
  supported as custom entries. Mock scores are records, never GATE predictions.
- Achievement "verified" is a user-applied label gated on having evidence attached; the app
  performs no verification process.
- Dates/times are entered as validated YYYY-MM-DD text fields (no native date picker in
  this phase).

## 12. Future backend path

The service/store boundary is the seam: persistence adapters (`*Persistence.ts`) and the
`moduleXP` bridge are the only storage/XP touchpoints, so FastAPI endpoints + PostgreSQL
tables can replace them without screen changes. Keys/models already carry `playerId`, FKs
and ISO timestamps; dashboard/unified selectors are pure functions over plain arrays.

## 13. Run commands

```bash
export PATH=/tmp/node22/bin:$PATH   # sandbox Node 22
cd ASCEND
npx tsc --noEmit
npm run test:progression
npm run test:phase3
npx expo-doctor
npx expo export --platform android
npx expo export --platform web
npx expo start            # dev server (scan QR / press w for web)
```
