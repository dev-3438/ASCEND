# ASCEND — Module API Surface (Phase 3)

No network API in Phase 3 (local-first). This documents the internal service/store API
that a future FastAPI/PostgreSQL backend must mirror. Screens never touch AsyncStorage
or compute XP directly.

## Shared XP bridge — `src/services/moduleXP.ts`
- `awardPathXP(store, {activityId, path, amount, activityTitle, description})` → delegates
  to progression `awardActivity`; returns outcome (posted/duplicate/disabled/invalid).
- `findPostedTransactions(transactions, activityId)` / `reversePostedRewards(...)` —
  compensating reversal of posted earned entries only.
- `isRecord` / `isEntityArray` — snapshot guards used by persistence layers.

## Academics — `academicGradingService.ts` / `academicSelectors.ts`
- `getSubjectCalculation(subject, scheme)` → percentage (null unless ALL components entered),
  grade, gradePoints, complete.
- `computeTermCalculation(term, subjects, scheme)` → credit-weighted SGPA or aggregate %,
  credits earned/attempted/included, excluded[] with reasons
  (incomplete/invalid/failed/withdrawn/non-credit/repeat).
- `computeCGPA(entries, scheme)` — credit-weighted across terms (never a plain average
  unless the scheme's repeat policy leaves equal-weight terms); `latest-only` default.
- `convertCgpaToPercentage(cgpa, scheme)` — scheme multiplier/offset only; null if undefined.
- `getEffectiveTermCalculation` — prefers finalized snapshot for completed terms.
- `getAcademicsSummary(state)` — real-record aggregates for dashboards.
- Validation: `academicValidation.ts` (assessment, scheme — requires a 0% band).

## DSA — `dsaService.ts`
- `validateProblemInput/validateContestInput/validateSessionInput` → `FieldErrors`.
- `isSolvedProblem` (solved|revisited only), `findDuplicateProblem` (URL or title+platform),
  `contestRatingChange` (null unless both ratings present), `monthlySolved`,
  `lastNDaysActivity`, `computeStreaks`, `getDsaSummary(problems, contests, sessions)`.

## GATE — `gateService.ts`
- `calcAccuracy(correct, attempted)` → null at 0 attempted (no ÷0), `mockPercentage`.
- `topicCompletionWeight(status, rule)` — `assessed-only`: learning=0; `staged-credit`:
  learning .25 / practiced .6 / revised .85 / assessed 1.
- `subjectProgressPercent`, `getGateSummary({...})` — DPP/PYQ accuracy, mock averages,
  revision coverage, stale topics (>30 days since last revision).
- `catalogForPaper(paper)` — starter subject catalogues; unknown papers remain custom.

## Achievements — `achievementsService.ts`
- `validateAchievementInput` — `verified` requires an evidence reference/URL.
- `getAchievementsSummary`, `filterAchievements({category, rarity, query})`, `countByKey`.

## Dashboard selectors — `dashboardSelectors.ts` / `unifiedActivity.ts`
- `getRealPathStats(state)` → per-path headline metric from real records only
  (CGPA/% · problems solved · syllabus % · achievements recorded).
- `buildUnifiedActivity({...})` — merges XP ledger + domain histories, honors enabled-path
  filtering, newest first. Streams stay logically distinct.

## Stores (Zustand)
`academicsStore`, `dsaStore`, `gateStore`, `achievementsStore` — each exposes
`hydrate()` (called once from `app/_layout.tsx` via `Promise.allSettled`),
`hasHydrated`, CRUD actions, and `history[]`. All mutations persist through the module's
versioned persistence adapter (`*Persistence.ts`: `serialize*Snapshot` /
`deserialize*Snapshot`, corrupt → null).

## Rewards (constants, configurable)
See `src/constants/dsa.ts` (`DSA_XP_REWARDS`, revision cap 3),
`src/constants/gate.ts` (`GATE_XP_REWARDS`),
`src/constants/achievements.ts` (`ACHIEVEMENT_XP_BY_KIND`),
`src/constants/academicRewards.ts`. UI contains no hardcoded XP values.

## Phase 4 — Gamification engine

- `src/services/gamificationService.ts` — pure, deterministic core: `createActivityEvent`,
  idempotent `processGamificationEvent` (duplicate event-id + `type:sourceActivityId`
  dedupe, path-bound quest matching, paused-skip, contextual level/streak conditions),
  `ACTIVITY_REVERSED` handling for unclaimed quests, `claimQuest` (exactly-once rewards),
  deterministic `generateQuests` (Monday weeks, local-date keys, expiry sweep),
  `createPersonalQuest` validation (max 3 active, controlled tiers, anti-farm cooldown),
  `applyStreakActivity` / `currentStreakOn` (local calendar dates).
- `src/services/gamificationOrchestrator.ts` — the only impure seam: emits events from
  module stores post-commit, pays reward intents exclusively via
  `progressionStore.awardActivity(..., { source: 'gamification' })`, writes notifications
  (preference-gated) and celebration queue entries, exposes `ensureQuestsGenerated()`
  and `claimQuestReward()`. Direct (non-module) XP awards arrive via the bridge
  (`gamificationBridge.ts`) from the progression store without a store-to-store cycle.
- `src/services/gamificationPersistence.ts` — validated snapshot (de)serialization for
  `ascend.quests.v1`, `ascend.notifications.v1`, `ascend.gamification.v1`.
- Stores: `questsStore` (personal pause/resume/cancel/edit), `notificationsStore`
  (read/unread/delete/prefs), `gamificationStore` (counters, streaks, unlocks,
  in-memory celebration queue — celebrations are never persisted or replayed).
- Constants live in `src/constants/gamification.ts`: quest templates, 20 system
  achievement definitions (rarity assigned by criteria), milestone definitions,
  personal reward tiers, streak milestones (3/7/14/30/60/100).
