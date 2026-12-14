# Design

## Context

The per-mode theme architecture is IMPLEMENTED and operator-approved on the
parked branch `feature/dynamic-metadata-filters+tv-filter-theme-parity`
(04ca281) — the design rationale lives in that change's design.md (S5/D4/
D5/D6/D8); this file carries the PORT map, not the original argument. See
proposal.md — Why for motivation. The architecture values are byte-pinned
there and copied verbatim here; every LIGHT value re-verified against the
SPA `:root` block (web/src/styles/index.css) on THIS tree.

Base branch: `main` @ c16a843 (this worktree). Android only.

## Goals / Non-Goals

**Goals:**

- Light mode ships now on main's tree: the token architecture, persistence,
  settings row, shell plumbing, and consumer swap port as implemented.
- DARK stays byte-identical to today's shipped palette — first run paints
  exactly what shipped.
- Every themed surface on MAIN's consumer set reads a named role; the flat
  palette vals retire by the end of the sweep.
- The player overlay's punch-through law holds: its scrims paint their own
  ink and read nothing from the theme.

**Non-Goals:**

- No facets work (sections, restart seam, param wire) — that stays in the
  parked change; this change's walk carries NO facets legs.
- No picker-dialog facet surface, no per-surface theme overrides, no system
  dark-mode follow, no theme scheduling, no third mode.
- No skip-chip changes: main's skip-chip UI and its spec law ride verbatim.
- No web SPA or Go server change; no wire change.

## Interfaces

Three seam families + the walk. Group 1 authors S1; group 2 authors S2;
group 3 consumes both and authors S3; group 4 runs the device window.

**S1 — The token home (group 1 → everyone).** `ui/Colors.kt`:
`ThemeMode(label)` enum (DARK floor, "Тёмная"; LIGHT, "Светлая");
`MelliferaTokens` — the closed 11-role object + derived
`destructiveBorder` (the ONE alpha-derivation:
`destructive.copy(alpha = 0.40f)`, which dark's shipped literal 0x667F1D1D
is exactly); `MelliferaTokens.DARK` (shipped values verbatim) and `.LIGHT`
(SPA `:root` values verbatim); `TypeAccents` (serial/tv/image/audio
pastels, default = audio, okGreen) OUTSIDE the mode object;
`LocalMelliferaTokens = staticCompositionLocalOf { MelliferaTokens.DARK }`.
The flat palette vals REMAIN beside the new architecture until the sweep's
final task retires them (the compile-coherent dual state, Decision D3).

**S2 — The persisted mode (group 2 → group 3).**
`pairing/SessionStore.kt`: `readThemeMode()`/`writeThemeMode(mode)`, store
key `theme` = dark|light lowercase, unknown → null (absence-equivalent).
`ui/UiPrefs.kt`: `themeMode: StateFlow<ThemeMode>` floored to DARK at
decode; `setThemeMode` persists BEFORE the flow emits (the readUiScale
idiom).

**S3 — The shell provider (group 3).** `ui/App.kt`:
`tokensFor(mode)`/`schemeFor(mode)` (the ONE mode branch, JVM-pinned),
`MelliferaLightScheme = lightColorScheme(background/surface =
LIGHT.canvas)`, App collects `themeMode` and provides
`LocalMelliferaTokens` + `LocalContentColor provides tokens.foreground`
behind one first-frame root canvas Box (`Modifier.background(tokens.canvas)`).
`ui/SettingsOverlay.kt`: `SettingsRow.Theme("Тема")` after EpisodeColumns,
`THEME_OPTIONS = ThemeMode.entries`, `SettingsEffect.SetTheme` through
`settingsEffect`'s new `theme` param, executor leg
`prefs.setThemeMode`. `ui/Focus.kt`: `tvFocusStyle` reads
`LocalMelliferaTokens.current.ring`; `tvRailFocusStyle`'s caller-passed
pastel argument untouched.

**S4 — The walk window (group 4).** The APK builds from THIS branch and
installs by adb sideload over the python TCP relays (adb-local skill law);
the TV tests against prod alatoic. No deploy gate — that is the
extraction's point.

## Decisions

**D1 — Port, not redesign.** Implemented code is the source of truth: the
token home, plumbing, persistence, overlay row, ring retirement, and the
JVM pins copy per-file from the parked branch (the parked diff against ITS
base is theme-pure for every shell file — verified: App.kt, UiPrefs.kt,
Focus.kt, SettingsOverlay.kt, SessionStore.kt diffs between the trees
carry theme hunks only; AppViewModel's divergence is the caps plumbing and
is NOT ported). The role table (DARK verbatim = shipped; LIGHT = SPA
`:root`, values re-verified on this tree):

| role | DARK | LIGHT | consumed by |
|---|---|---|---|
| canvas | #10121D | #F6F6F4 | root paint, rail panel |
| surfacePanel | #232739 | #FFFFFF (--card) | settings panel |
| surfaceSunken | #232739 | #F1F0EE (--secondary) | in-progress track, player seek track bg, focused rail-row fill |
| border | #2A2E45 | #E6E4E0 | chips, rail edge, cards |
| foreground | #E6E8F2 | #27272A | root LocalContentColor |
| mutedFg | #98A0B3 | #71717A | secondary text |
| destructive | #7F1D1D | #DC2626 | Dead/Failed banner |
| chipActiveBg | #E6E8F2 | #27272A (--primary) | active chip bg |
| chipActiveText | #10121D | #FFFFFF (--primary-foreground) | active chip text |
| selectionAccent | #D8CEF2 | #5B4E91 (ruled; ≥5:1 vs light canvas) | selected card name tint; player seek fill/knob |
| ring | #C9CDDC | #27272A (--ring) | tvFocusStyle ring |

**D2 — Port map: clean files vs re-authored files.** The cross-tree
android diff conflates facets work (parked-only) and skip-chip work
(main-only). Per file:

- Clean port (the parked diff is theme-pure; hunks apply to main's file):
  `ui/Colors.kt` (rewrite — architecture added, flat vals retained for
  now), `ui/App.kt` (mode plumbing), `ui/UiPrefs.kt` (themeMode flow),
  `ui/SettingsOverlay.kt` (Тема row + effect + leg + panel/muted reads),
  `ui/Focus.kt` (RingSlate retirement), `pairing/SessionStore.kt` (theme
  key), `browse/EpisodeCard.kt` (mutedFg), `browse/FallbackArtwork.kt`
  (foreground), `browse/PhotoViewer.kt` (mutedFg), `browse/HomeRows.kt`
  (border + mutedFg ×6), `pairing/PairingScreen.kt` (foreground),
  `res/values/colors.xml` + `themes.xml` (KDoc only — the window paint
  value stays #10121d), and all test legs (AppThemeTest, UiPrefsTest NEW,
  SessionStoreTest, SettingsOverlayTest, FocusRingTest, AppSmokeTest).
- Re-authored per-hunk on MAIN's file (conflated diffs — never copy
  wholesale): `browse/BrowseScreen.kt` (39 flat-token sites; parked
  carries ~523 lines of facet-section work to ignore),
  `browse/BrowseFlow.kt` (the type map + DEFAULT_TYPE_ACCENT only, ~10
  sites; parked carries the facets restart seam to ignore),
  `playback/PlayerScreen.kt` (17 flat-token sites; main carries the
  skip-chip UI the parked file lacks — the swap maps the flat sites and
  leaves the skip UI untouched).

**D3 — The sweep splits; retirement is LAST.** The dispatch's granularity
bound (≤ ~3 modules / ~6 files per task) forbids the parked one-sweep.
The flat vals stay until every consumer is swapped, so each batch compiles
and paints byte-identical dark; the final task deletes them and the
compile proves no consumer remains. Batches: (1) BrowseScreen + BrowseFlow
(2 files, browse/), (2) PlayerScreen + PairingScreen (2 files, two
modules), (3) HomeRows + EpisodeCard + FallbackArtwork + PhotoViewer (4
files, browse/), (4) the retirement (Colors.kt + res KDoc, 3 files).

**D4 — The consumer mapping (mechanical, per site).** tvMuted →
`tokens.mutedFg`; tvForeground → `tokens.foreground`; tvAccent →
`tokens.selectionAccent`; chipColor → `tokens.surfaceSunken` (seek track
bg); railBorder → `tokens.border`; AppCanvas → `tokens.canvas`;
chipActiveBg/chipActiveText → `tokens.chipActiveBg`/`tokens.chipActiveText`;
tvDestructive → `tokens.destructive`; tvDestructiveBorder →
`tokens.destructiveBorder`; inProgressTrack → `tokens.surfaceSunken`;
inProgressFill → `TypeAccents.okGreen` (theme-fixed — web's progress green
is outside its theme blocks); dotSerial/dotTv/dotImage/dotAudio →
`TypeAccents.serial/tv/image/audio` (BrowseFlow's `typeAccent` map +
`DEFAULT_TYPE_ACCENT = TypeAccents.default`). Consumers bind
`val tokens = LocalMelliferaTokens.current` at composable top (the parked
idiom, e.g. parked PlayerScreen.kt:268,338) — never a mode branch at a
call site.

**D5 — The player boundary.** PlayerScreen swaps exactly its flat-token
sites (seek track: chipColor bg → surfaceSunken, tvAccent fill + knob →
selectionAccent; banner: destructive pair; text: mutedFg). The overlay
scrims keep their own ink literals (punch-through law — the player reads
nothing from the Material scheme), and the skip-chip UI (its per-kind
pastels do not come from Colors.kt) is untouched.

**D6 — The Chip idiom delta splices MAIN's law.** The parked delta's Chip
idiom requirement predates main's skip-chip refinement (hold-opaque law).
The delta takes the parked delta's mode-pairing wording for the chip
sentences and the two chip scenarios, and preserves main's skip-chip
sentences and both skip-chip scenarios VERBATIM.

**D7 — AppSmokeTest carries two legs at two tasks.** The first-run DARK
floor pin rides 2.1 (needs UiPrefs.themeMode); the live-apply legs
(tokensFor/schemeFor assertSame, scheme-canvas identity, restart
persistence) ride 3.1 (needs the plumbing). One test file, two tasks, each
task's duty runs the class. AppThemeTest follows the same two-leg pattern (the Q1 amendment): 1.1 re-authors it dark-only — the mode pins land plus the flat-val pins restated as role equivalents and the scheme-composition pin restated against MelliferaTokens.DARK.canvas (what compiles at 1.1, since MelliferaDarkScheme already exists in App.kt) — and the light-scheme identity (MelliferaLightScheme.background == LIGHT.canvas) rides 3.1's AppSmokeTest legs.

**D8 — XML window paint stays dark.** values/colors.xml app_canvas
(#10121d) and the themes.xml windowBackground are unchanged in value; only
their KDoc references update (AppCanvas → MelliferaTokens.DARK.canvas).
A light-mode restart shows the accepted one-frame dark launch canvas
before Compose's first frame (parked D8's ruling carries).

## Risks / Trade-offs

- [Conflated branch diffs] The three big consumers differ between trees in
  both directions; a wholesale file copy would import facets work main
  cannot compile (no FacetSections) or drop skip-chip UI. → D2's per-hunk
  rule + D4's mapping table; the coder greps main's file per flat token
  and maps each site.
- [Intermediate dual state] After 1.1, Colors.kt carries the architecture
  AND the flat vals. → Accepted and bounded: the dual state compiles,
  paints byte-identical dark, and dies at 3.7 whose compile is the proof.
- [Swap breadth] Even split, 3.4-3.7 touch 11 files across 4 modules. →
  Each batch is one mechanical concern; the android debug unit suite
  (28s) is each batch's duty — no single test class pins a color sweep
  (the parked change's own 3.3 precedent ran the suite for exactly this
  reason).
- [Skip-chip entanglement] PlayerScreen carries main's skip UI. → D5
  fences the swap to the flat-token sites; skip pastels live outside
  Colors.kt.
- [Stale spec samples] The living spec's #F8FAFC/#020617/#94A3B8 samples
  predate the shipped palette and would mislead the walk. → The delta
  corrects them in the same re-scope (proposal Q3).
- [Full-suite duty breadth] The swap duties run the whole android debug
  unit suite, not one class. → Accepted: the suite IS the change's
  task-scoped floor here (the repo-wide gate suite still runs only at
  GATE 2 and at the worktree baseline — both already green per the
  disclosed baseline).

## Migration Plan

No data migration: the SessionStore theme key is additive and absent
decodes to dark, so existing installs boot unchanged (byte-identical first
run). Rollback is client-side trivial (no wire change, no server change).
Verification needs no deploy: the walk APK builds from this branch and
installs by adb sideload against prod alatoic (task 4.1, operator-assisted
over the adb relays).

## Open Questions

None open beyond the proposal's three (each carries a recommended
default): the surface blindness ruling (Q1), the sweep split (Q2 — ruled
into D3), the second spec surface (Q3 — ruled into D6). The light
selection accent is RULED upstream (#5B4E91, operator-approved 13 Dec,
pinned in AppThemeTest at authoring); no new design freedom is taken.
