# ASCEND — Architecture & Phase 1 Decisions

## Stack decisions

- **Expo SDK 58 / RN 0.88 / React 19** (resolved by `npx expo install`, not
  hand-picked). Requires Node ≥ 22.13 — the sandbox shipped Node 20, so a
  local Node 22 was used for verification; CI/dev machines must use ≥22.13.
- **Expo Router** with `main: "expo-router/entry"`. Routes live in root
  `app/` per the Phase 1 brief; all non-route code lives in `src/`.
  (Newer Expo templates suggest `src/app/` — we kept the brief's layout,
  which Expo Router supports equally, and it keeps routes vs. library code
  visually separate.)
- **Styling:** React Native `StyleSheet` only. No NativeWind/Tamagui.
  Styles are built per-theme with `useMemo(() => createStyles(theme), [theme])`.
- **State:** Zustand for the single persisted preference (theme). No global
  store was created for player/quest data — Phase 1 demo data is constants
  in `src/constants/demoData.ts`, clearly labelled at every render site.
- **Persistence:** `@react-native-async-storage/async-storage` for the
  non-sensitive theme preference only. No other storage in Phase 1.
- **Icons/emblem:** `react-native-svg` (already required for the emblem).
  A small hand-drawn stroke icon set (`src/components/system/AppIcon.tsx`)
  replaced an icon-font dependency for a consistent, lightweight tab bar.
- **Animation:** Reanimated 4 used sparingly — splash enter sequence and
  the XP/progress bar spring. There is intentionally **no custom
  `babel.config.js`**: Metro falls back to Expo's bundled
  `babel-preset-expo`, which auto-adds the Worklets plugin when
  `react-native-worklets` is installed (verified in the installed preset
  and by the successful Android/web exports).
- **Fonts:** platform system font (Roboto on Android) with weight/scale
  tokens in `src/theme/typography.ts`. No font-loading gate on splash;
  a display font can slot into that one module later.

## Theme architecture

```
ThemePreference ('dark' | 'light' | 'system')   ← persisted (AsyncStorage)
        + useColorScheme()                        ← only for 'system'
        → ResolvedThemeScheme ('dark' | 'light')
        → AppTheme { colors, pathColors, typography, spacing, radius, elevation }
        → ThemeContext → useTheme() everywhere
```

- Default preference is **dark** (ASCEND's brand identity).
- Root layout prevents the native splash hiding until
  `useThemeStore.hasHydrated` flips after the AsyncStorage read.
- Status bar style/background derive from the resolved theme.
- Path colours (`pathColorsByScheme`) keep the same hues in both schemes,
  darkened in light mode for text contrast.

## Navigation & splash

- Root `Stack` → `(tabs)` shell, `(auth)` stack, `onboarding` stack.
- Tabs use a custom `tabBarStyle` honouring safe-area insets
  (`layout.tabBarHeight + insets.bottom`), primary/muted tint tokens, and
  SVG icons. `tabBarHideOnKeyboard` is on for Android.
- **Splash:** native `expo-splash-screen` (dark navy `#080F1D`, emblem)
  covers JS load + theme hydration. `app/index.tsx` then plays a ~1.9s
  sequence (emblem scale/fade → ASCEND → tagline → progress line +
  INITIALIZING PLAYER SYSTEM) and `router.replace('/(tabs)')`.
  Phase 2 replaces the timer with a real bootstrap decision:
  no session → `(auth)/login`; session but no profile → `/onboarding/*`;
  profile complete → `/(tabs)`. The restore point is marked in
  `app/index.tsx`.
- Note: `app/index.tsx` (splash, `/`) and `app/(tabs)/index.tsx` (Home)
  coexist; navigation to Home always uses the explicit `/(tabs)` group
  href, never a bare `/`, to avoid ambiguity.

## Hybrid progression model (types only)

`src/types/progression.ts` defines `GlobalProgression` and `PathProgress`
as separate shapes on purpose. There is **no function** in Phase 1 that
computes a level from XP or a global level from paths — only display
helpers (`getProgressRatio`, `getRemainingXp`) for rendering bars.
`PlayerProfile.enabledPathIds` makes "not every path enabled" a normal
state, and `EducationLevel` covers school/diploma/UG/PG/other so the
product never assumes an engineering degree.

## Feature folders

`features/player`, `features/quests`, `features/achievements` contain the
composed cards used by tabs. `features/academics|dsa|gate`, `services/`,
and `hooks/` were **not** filled with placeholder files — they will be
created with their first real modules (path engines, platform services,
data hooks) in later phases, per "no empty files to fill a tree".

## Verification performed (Phase 1)

Results on the final Phase 1 code (Node 22.14):

- `npx tsc --noEmit` — **passed, zero errors** (strict mode).
- `npx expo-doctor` — **20/20 checks passed**.
- `npx expo export --platform android` — **passed**: Metro bundled
  `expo-router/entry.js` (1,799 modules) to a Hermes `.hbc` bundle.
- `npx expo export --platform web` — **passed** (19 web bundles, all
  routes including `(auth)` and `onboarding/*`).
- **Runtime smoke test** (Playwright/Chromium, 390×844 mobile viewport,
  against `expo start --web`): splash sequence renders and routes to
  Home; all five tabs navigate (`/`, `/progress`, `/quests`, `/awards`,
  `/profile`); Profile → Light applies immediately, writes
  `ascend.theme.preference.v1 = light` to storage and survives a full
  page reload; `/login` and `/onboarding/goals` direct routes resolve;
  **zero console errors**. Screenshots are kept in `screenshots/`.
  This pass caught and fixed two real defects: a missing text-colour
  token on the player name, and clipped tab-bar labels.
- **Not performed:** native APK build/install (no Android SDK in the
  sandbox). Use EAS Build or a local Android Studio setup for that.

## Known limitations

- Progression state is a local demo seed + on-device ledger (Phase 2);
  quest filtering remains UI-state only (quest logic is Phase 3).
- Auth/onboarding screens are navigable scaffolds with disabled Phase 2
  actions — no fake accounts are created.
- Avatars are preset vector tiles (`PlayerAvatar` + `constants/avatars.ts`)
  pending final anime artwork; ids are stable so art can swap in later.
- App icon / splash emblem are programmatically drawn geometric marks
  (consistent with the in-app SVG emblem), not final brand artwork.
- No typed-routes generation (`experiments.typedRoutes` off) to keep
  `tsc` deterministic before Metro runs; enable when routing stabilises.
- Accessibility labels are in place on interactive elements; a full
  TalkBack pass belongs with the first dev-build on a real device.

## Recommended next step (Phase 2)

1. Native dev build setup (EAS profile) + upgrade-safe `expo install --fix`
   check on the target machine (Node ≥ 22.13).
2. Real bootstrap: session restore → login / onboarding / tabs decision in
   `app/index.tsx`, wired to whichever auth provider ASCEND chooses.
3. Player profile persistence (username, avatar preset, education level,
   enabled paths) behind `src/services/` + a Zustand player store.
4. XP engine design: level curves per layer (global vs. path), then quest
   completion logic that awards into *both* layers explicitly.


---

## Phase 2 — Player system, XP engine, dashboard

### Engine (`src/services/progressionService.ts`, pure — no React/storage)

- **Curve** (`constants/progression.ts`): advancing from level L costs
  `100 + 50×(L−1)` XP. Cumulative XP per level uses the closed-form sum
  of that arithmetic progression; `calculateLevel` walks it (cheap for
  realistic totals). Path progression reuses the same curve on path XP.
- **Ranks** (`constants/ranks.ts`): E 1–4, D 5–9, C 10–19, B 20–29,
  A 30–39, S 40+, each with a title. Rank derives from global level only.
- **Awards**: `applyAward` resolves a catalog template
  (`constants/rewards.ts` — the brief's balancing table) or explicit input,
  then validates: positive integer amount, path enabled, and no existing
  earned transaction with the same `activityId` (duplicate guard). The
  amount is added to *both* the path total and the global total, a ledger
  transaction is appended, and streaks update (`streakService`).
- **Reversals**: `applyReversal` appends a compensating negative entry and
  flips the original's status to `reversed` (history is never deleted).
  Reversing a reversal or an already-reversed entry is rejected.
- **Totals are the only stored progression state** on the player
  (`globalXP`, per-path `totalXP` + `enabled`). Levels/ranks/progress are
  derived by `playerSelectors` — dashboard numbers cannot drift from the
  engine. Invariant for earned-only histories: global total = Σ path totals.

### State & persistence

- `stores/progressionStore.ts` (Zustand, alongside the Phase 1 theme
  store) holds `{ player, transactions, celebration, lastGain }`.
  Mutations call the pure service, persist the snapshot, and set the
  transient celebration (rank-up takes priority over level-up).
- Snapshot format lives in `services/persistence.ts` (pure
  serialise/validate, schema-guarded) under AsyncStorage key
  `ascend.progression.v1`; the store wires AsyncStorage to it. Corrupt or
  foreign-version data falls back to the deterministic demo seed
  (`services/seedService.ts`, built by running real awards through the
  engine: global 3,180 XP → Level 10 / C-RANK, paths L7/L5/L4/L3).
- Splash routing now waits for BOTH theme and progression hydration.
- Onboarding steps write to the same local profile (username + avatar,
  education level, path toggles); no auth was added.

### UI additions

- Dashboard: engine status card, next-milestone card, activity overview,
  enabled-only path grid → new `/path/[id]` detail screens, recent
  activity → new `/activity-history` screen (filters, demo log panel with
  floating `+XP`, per-entry reversal). Path cards/toggles are shared
  between dashboard, Progress, Profile, onboarding and detail screens.
- Profile: username editor with shared validation (`utils/username.ts`),
  avatar preset picker (`constants/avatars.ts`, 6 presets), path toggles,
  statistics, history link, demo reset.
- Animations: Reanimated spring bars (Phase 1), staggered FadeInDown
  dashboard entrance, floating XP gain, and a level/rank-up overlay with
  subtle particles — all disabled/reduced under `useReducedMotion`.

### Phase 2 verification (actual results)

- `npm run test:progression` — **21/21 checks pass** (spec §15 items
  1–11 at engine level, plus curve, streak, reward-table and username
  rules). The suite caught one of my own hand-computed cumulative
  thresholds during development; engine formulas were verified against
  the level-cost definition and expectations corrected.
- `npx tsc --noEmit` — clean. `npx expo-doctor` — 20/20.
- `expo export` Android (1,824 modules) and web (21 bundles) — pass.
- Playwright/Chromium runtime pass: seed dashboard (LV 10, 3,180 XP,
  C-RANK, "70 XP until Level 11") → path detail → History demo awards
  (+50 mock, +20 task) → **LEVEL UP overlay** → reversal entry → home
  totals updated (20 XP to Level 11) → username validation error +
  successful rename → avatar change → DSA disable/re-enable → snapshot
  persists across reload → Light theme → Phase 1 routes (quests, awards,
  login, onboarding) intact. Zero console errors. Screenshots: `p2-*`.

### Backend integration points (later phases)

- Replace `seedService` + AsyncStorage snapshot with authoritative
  server state; keep the same transaction shape (server owns ids,
  idempotency keys per activity, and reward validation).
- `applyAward`/`applyReversal` map 1:1 to server operations — moves
  server-side without UI changes. Client-side duplicate guard becomes a
  UX pre-check only.
- Demo log panel is replaced by real activity completion from Phase 3
  modules; streaks/statistics become server-derived.

## Phase 3 amendment — domain modules

Four local-first domain modules (Academics, DSA, GATE, Achievements) follow the Phase 2
layering: `src/types/*` (typed models with playerId/FKs/ISO timestamps) → `src/constants/*`
(XP values, catalogues, stable activity-ID builders) → `src/services/*` (pure validation,
calculation, selectors, persistence adapters) → `src/stores/*` (Zustand, hydration,
CRUD + XP) → `app/<module>/*` screens (no business logic, no direct storage access).
All XP flows through `src/services/moduleXP.ts` into the unchanged Phase 2 engine.
Cross-module reads live in `dashboardSelectors.ts` (real headline metrics) and
`unifiedActivity.ts` (ledger + domain history merge). See `docs/DATABASE.md` and
`docs/API.md`. No backend exists yet; service/store boundaries are the future API seam.
