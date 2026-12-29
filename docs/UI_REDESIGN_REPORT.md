# ASCEND — Anime RPG System UI Transformation

A complete visual redesign of ASCEND into an original "personal progression System"
interface. No functionality, navigation, data models, stores, persistence or XP-engine
behaviour was changed — this is a presentation-layer transformation over the Phase 1–3
architecture. No copyrighted artwork, screenshots or character designs were used; the
ASCEND emblem and all iconography remain the app's own vector assets.

## Theme (`src/theme/colors.ts`, `typography.ts`)
- Dark palette per spec: bg `#050814`, secondary `#090F20`, surface `#101A30`, elevated
  `#17243D`, primary `#3B82F6`, cyan `#22D3EE`, text `#F1F5FF`, muted `#91A4C2`,
  border `#29466D` (strong `#3B6EA5` for System frames). New tokens: `backgroundSecondary`,
  `glow`, `gridLine`, `overlay`.
- Path hues: Academics electric blue, DSA emerald, GATE violet, Achievements gold.
- Light theme rebuilt as a premium light System interface (soft blue-white surfaces,
  slate text, technical blue borders, restrained cyan) — same components, not an inversion.
- Typography: system sans for prose; new platform-monospace variants (`mono`, `monoSmall`,
  `monoLarge`) for System messages, XP values and technical labels. No font files bundled
  (keeps splash instant and bundle lean).

## New System kit (`src/components/system/SystemUI.tsx`)
`SystemWindow` (corner-bracketed holographic panel with accent top edge + restrained glow),
`CornerBrackets`, `SystemPanelHeader`, `SystemDivider` (diamond-node rule), `RankBadge`,
`SystemStatBar`, `SystemNotificationRow`, `PlayerAvatarFrame`, `RarityBadge` + `rarityColor`
(Common grey / Uncommon green / Rare blue / Epic purple / Legendary gold), `NeonButton`,
and `SystemBackground` (static low-opacity technical grid + interface rings + energy nodes,
rendered once behind every screen, zero animation cost).

## Base components upgraded (inherited by every screen)
`AppScreen` (technical background layer), `SystemCard` (brackets + optional accent edge),
`ProgressBar` (segmented energy bar with bright leading cap), `PrimaryButton`/`SecondaryButton`
(angular System buttons, primary glow reserved for CTAs), `AppHeader` (technical rule,
angular back button), `SectionHeader` (cyan accent bar), `EmptyState`, `DemoNotice`,
`LoadingIndicator`, `PlayerAvatar` (angular frame), `PlayerLevelBadge` (mono angular chip),
tab bar (tracked uppercase mono labels, technical top border).

## Screen-level transformation
- **Splash**: boot-sequence window — `SYS // BOOT SEQUENCE`, emblem with one-shot energy
  ring + energy lines, wordmark, tagline, staged mono messages
  (`INITIALIZING ASCEND SYSTEM...` → `PLAYER PROFILE DETECTED` → `PROGRESSION SYSTEM ONLINE`),
  segmented progress hairline. Reduced-motion collapses to final states.
- **Home**: holographic `PLAYER STATUS // GLOBAL` panel (framed avatar, LV + Rank badges,
  diamond divider, segmented XP bar, mono stat trio), Next Milestone System window,
  skill-path cards, renamed real-data feed to `System Activity` (actual ledger records only).
- **Progress**: new `GLOBAL PROGRESSION` System window (level/rank/XP from the engine) +
  skill-tree style path panels.
- **Profile**: same player panel at large size; identity/theme editors inherit the kit.
- **Quests**: mission-board cards with path-coloured frames, mono cadence/reward chips;
  honest "preview only" wording retained — no invented quest logic.
- **Achievements/Awards**: rarity-coloured frames and badges; collection/detail/dashboard
  inherit via `SystemCard accent` + `RarityBadge`.
- **Academics/DSA/GATE**: module status panels became accent `SystemWindow`s; mono stat
  grids, technical form labels/inputs/chips (`FormField`, `OptionChips` terminal-style),
  segmented progress bars for topic/subject progress. All charts still render real data.
- **Level-up overlay**: bracketed System window, mono `LEVEL UP`/`RANK UP` overline,
  tracked headline; celebration particles respect reduced motion (unchanged behaviour).
- **Auth/onboarding/history/settings-adjacent screens**: inherit via `AppScreen`, headers,
  buttons and cards — one visual language everywhere.

## Performance & accessibility
Static background (no continuous animation), one-shot entrance/ring motions only,
spring-based XP fills unchanged, glow confined to primary buttons/panels on dark.
Accessibility labels preserved (tab text fixed after screenshot review: tracking reduced
so `PROGRESS` never truncates); mono labels are decorative sizes ≥9sp with full-size values.

## Verification (actually run)
- `npx tsc --noEmit` — clean. `npm run test:phase3` — 42/42. `npm run test:progression` — 21/21.
- `npx expo-doctor` — 20/20. Android + Web exports succeeded (no native APK — no Android SDK here).
- Playwright (Chromium, 390×844): splash, all 5 tabs, Academics, DSA, GATE, Achievements,
  Activity History in dark; Home/DSA/Profile in light (theme persisted via
  `ascend.theme.preference.v1`); end-to-end DSA problem creation still works; real demo
  awards crossed the threshold and triggered the redesigned `LEVEL UP` overlay (Level 11).
  0 console errors on final runs.
- Screenshots: `screenshots/redesign/` (01 splash … 16 level-up) plus before/after
  montages `before-after-home.png`, `before-after-dsa.png` (before = Phase 3 screenshots).

## Known notes
- No new dependencies were added; no bundled font files (platform monospace is the System voice).
- Quest completion remains preview-only demo data, exactly as before the redesign.
- Demo seed player statistics on first run are unchanged Phase 2 behaviour (labeled in-app).
