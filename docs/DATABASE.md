# ASCEND — Local Data Model (Phase 3)

Local-first persistence via AsyncStorage behind Zustand stores. No backend/cloud in Phase 3.
Every record carries `id` (client-generated), `playerId`, parent foreign keys, and ISO-8601
`createdAt`/`updatedAt` timestamps, so the schema maps cleanly to future PostgreSQL tables
(FK = parent id column; `playerId` = owner FK).

## Namespaces (never overwritten across modules)

| Key | Module | Owner |
|---|---|---|
| `ascend.progression.v1` | Player + XP ledger (Phase 2) | `progressionStore` |
| `ascend.academics.v1` | Academics | `academicsStore` |
| `ascend.dsa.v1` | DSA | `dsaStore` |
| `ascend.gate.v1` | GATE | `gateStore` |
| `ascend.achievements.v1` | Achievements | `achievementsStore` |
| `ascend.theme.preference.v1` | Theme preference | `themeStore` |

Each snapshot is `{ version: 1, savedAt, payload }`. Deserialization is defensive:
corrupt JSON, wrong version, or non-array collections → `null` → store falls back to a
safe empty/seed state and surfaces an error state instead of crashing.

## Entities

### Progression (Phase 2, unchanged)
`Player` (globalXP, per-path `{enabled,totalXP}`, statistics), `XPTransaction`
(activityId unique-per-award, path, amount signed, type earned/reversal, status posted/reversed,
reversesTransactionId). Reversals are compensating entries; history is never deleted.

### Academics
- `EducationProfile` — level (school/diploma/undergraduate/postgraduate/other+custom),
  institution, university/board, course, degree (free text), branch, admission/graduation years,
  current year/term, scheme, duration, total terms, required credits.
- `AcademicTerm` — name, year label, number, dates, status (ongoing/completed),
  immutable `resultSnapshot` once finalized.
- `AcademicSubject` — termId FK, type, status, credits, repeat flag, `marksFinalized`,
  `assessments[]` (kind, maxMarks>0, obtainedMarks null=missing≠0, weightage).
- `GradingScheme` — bands (min%→label/points), fail threshold, CGPA→% multiplier/offset
  (null = no conversion), rounding mode/decimals, inclusion rules
  (failed/withdrawn/non-credit/repeat policy), active flag.
- `AcademicHistoryEvent` — domain history, distinct from the XP ledger.

### DSA
- `DsaProblem` — title, platform (preset+custom), URL, difficulty, topic/subtopic
  (preset+custom), dateSolved, minutes, notes, solution ref, status
  (attempted/solved/revisited/unsolved), attempts, revisionCount.
- `DsaContest` — name, platform, date, attempted/solved, optional rank, ratingBefore/After.
- `DsaPracticeSession` — date, duration, topics, attempted/solved counts, notes.
  Sessions never double-count problems in problem statistics.
- `DsaHistoryEvent`.

### GATE
- `GateProfile` — target year, paper (free text; starter catalogues CS/DA/EC/EE/ME/CE),
  prep start, optional target score/rank, daily goals, syllabus rule
  (`assessed-only` | `staged-credit`).
- `GateSubject` (paper FK by value), `GateTopic` (subjectId FK, status
  not-started/learning/practiced/revised/assessed, est/actual hours, completionDate).
- `GateLecture` (subject/topic FKs, duration, completed), `GateDppSession`,
  `GatePyqSession` (year, counts), `GateMockTest` (marks; a record, never a prediction),
  `GateRevision` (topic FK, date, confidence). `GateHistoryEvent`.

### Achievements
- `AchievementRecord` — title, category (preset+custom), description, dateAchieved,
  organization, issuingInstitution, evidenceType (none/link/local-reference),
  evidenceReference, externalUrl, notes, verificationStatus
  (self-reported/evidence-attached/verified/pending-verification — descriptive only;
  the app performs no official verification), rarity (descriptive only),
  `rewardKind` + `xpRewardAmount` fixed at creation.

## Reward integrity
Awards go through `moduleXP.awardPathXP` → Phase 2 `awardActivity` with stable,
entity-scoped activity IDs (`dsa:problem-solved:{id}`, `gate:lecture-completed:{id}`,
`achievements:achievement:{id}`, …). The engine rejects duplicates, disabled paths and
invalid amounts. Edits award 0 XP; deletions reverse posted rewards via compensating
ledger entries. Domain history and the XP ledger are separate streams, merged only at
read time by `buildUnifiedActivity`.

## Phase 4 — Gamification namespaces (v1)

All Phase 4 state is local-only, versioned, and validated on restore. Corrupt or
foreign snapshots are discarded safely (fresh empty state), never partially applied.

- `ascend.quests.v1` — `Quest[]` records: id, playerId, title/description, category
  (daily/weekly/personal/milestone/system), pathId (nullable), objectiveType/Filter,
  target/current, xpReward, difficulty, status
  (LOCKED/AVAILABLE/ACTIVE/COMPLETED/CLAIMED/EXPIRED/CANCELLED), dates, repeatability,
  isSystemGenerated, rewardClaimed, per-quest `contributions` ({sourceActivityId, amount}
  — the audit trail used by reversal policy), generationKey, pause metadata.
- `ascend.gamification.v1` — processed event ids + source keys (idempotency sets),
  event-type counters (incl. `XP_EARNED_TOTAL`, `LEVEL_UPS`, `QUESTS_CLAIMED`),
  streak state (current/longest/lastActiveDateKey/activeDays), system achievement
  unlocks, milestone unlocks, recent event ring buffer (debugging/activity history).
- `ascend.notifications.v1` — notification records (type, category, title, description,
  createdAt, read flag, related path/quest/achievement, route) + per-category
  preferences. In-app only; no push infrastructure exists or is claimed.

Rewards are never stored as balances: quest/achievement/milestone payouts are posted
through the Phase 2 engine (`ascend.progression.v1`, unchanged) with stable activity
IDs (`quest-reward:{questId}`, `achievement-unlock:{id}`, `milestone-reward:{id}`).
Claimed quests keep their contributions forever (auditable history); reversal only
reopens unclaimed quests.
