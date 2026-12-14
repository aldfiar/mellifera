# Proposal

## Why

The TV light theme is implemented and operator-approved (palette review
13 Dec) but parked behind the facets-deploy gate inside
`tv-filter-theme-parity` on the stacked branch
`feature/dynamic-metadata-filters+tv-filter-theme-parity` — it cannot ship
until the facets work deploys. Extracting it as a standalone change ports
the implemented, approved theme architecture onto main's tree
(c16a843) so light mode ships now, decoupled from that gate: nothing in the
theme depends on the served facets surface, and the walk APK builds from
this branch and tests against production alatoic as-is.

## What Changes

- Token home (`ui/Colors.kt`): the flat dark palette vals become the
  per-mode architecture — a `ThemeMode` enum, one closed semantic role
  object per mode ([MelliferaTokens]: canvas, surfacePanel, surfaceSunken,
  border, foreground, mutedFg, destructive, chipActiveBg, chipActiveText,
  selectionAccent, ring + the derived destructiveBorder as the ONE
  alpha-derivation), DARK byte-identical to the shipped values, LIGHT = the
  SPA `:root` values (web/src/styles/index.css) with the invented light
  selectionAccent #5B4E91, and the theme-fixed [TypeAccents] family
  declared OUTSIDE the mode object.
- Persistence (`pairing/SessionStore.kt`, `ui/UiPrefs.kt`): store key
  `theme` = dark|light; `UiPrefs.themeMode` StateFlow with
  persist-before-emit setters, absent/unknown floors to DARK (the
  `readUiScale` idiom).
- Settings (`ui/SettingsOverlay.kt`): one «Тема» row after «Эпизодов в
  ряду» — the dark→light→dark cycle law, `SetTheme` effect, executor leg.
- Shell plumbing (`ui/App.kt`, `ui/Focus.kt`): per-mode Material scheme +
  `LocalMelliferaTokens` + `LocalContentColor` providers, first-frame root
  canvas Box; the XML window paint stays dark (the accepted one-frame
  launch canvas); the focus ring reads the `ring` role (the RingSlate
  retirement Focus.kt's own KDoc anticipates).
- Consumer swap: every themed surface on MAIN's consumer set reads named
  roles — browse (BrowseScreen, BrowseFlow type map, HomeRows, EpisodeCard,
  FallbackArtwork, PhotoViewer), playback (PlayerScreen seek track +
  banner, scrims untouched), pairing (PairingScreen) — retiring the flat
  palette vals in the sweep's final task.
- JVM pins: AppThemeTest mode pins (dark byte-identical, light role table,
  derivation law, fixed family, light selection-accent contrast), the NEW
  UiPrefsTest.kt, SessionStore round-trip, settings pure law, live-apply
  legs.
- Device walk: theme-only OPERATOR-ASSISTED adb-relay walk — theme flip
  live, restart persistence, light-mode selected-card tint legibility. NO
  facets legs (those stay in the parked change's walk).
- Spec corrections folded into the delta: the stale shipped-value samples
  in the living spec (the #F8FAFC foreground sample → shipped #E6E8F2; the
  #020617 chip-active text sample → shipped #10121D) are corrected as part
  of re-scoping the two requirements the token architecture governs.

## Capabilities

### New Capabilities

(none — this change modifies the existing `android-tv-client` capability
only)

### Modified Capabilities

- `android-tv-client`: two requirements re-scope — (a) **Style token mirror
  law**: from "mirror the served SPA dark tokens" to the per-mode semantic
  role architecture (per-mode values, the panel/sunken split, theme-fixed
  accents, the per-mode selection accent, mode selection/persistence/floor,
  first-frame whole-shell application), with the stale shipped-value
  samples corrected to the shipped pins; (b) **Chip idiom law**: the stale
  chip-active pairing sample (#F8FAFC/#020617) corrects to the shipped
  dark pin (#E6E8F2/#10121D) and the border/muted words become the mode's
  roles — the skip-chip sentences and scenarios are untouched.

## Impact

- android/ only (Kotlin + res KDoc): `ui/` (Colors, App, UiPrefs,
  SettingsOverlay, Focus + AppThemeTest/UiPrefsTest/SettingsOverlayTest/
  FocusRingTest/AppSmokeTest), `pairing/` (SessionStore theme key,
  PairingScreen + SessionStoreTest), `browse/` (BrowseScreen, BrowseFlow,
  HomeRows, EpisodeCard, FallbackArtwork, PhotoViewer), `playback/`
  (PlayerScreen), `res/values/` (colors.xml, themes.xml — KDoc only). No
  Go, no web/, no server changes; no wire change at all.
- Deployment dependency: none — this is the extraction's point. The change
  is client-side; the device walk builds the APK from THIS branch and
  installs by adb sideload against prod alatoic. The facets-deploy gate
  stays with the parked change's own walk.
- Port provenance: the architecture is IMPLEMENTED on the parked branch
  (04ca281) and operator-approved; the port copies implemented code, it
  does not redesign. Consumers diverge both ways (main carries skip-chip
  work the parked base lacks; the parked base carries facets work main
  lacks), so the three big consumers (BrowseScreen, BrowseFlow,
  PlayerScreen) are re-authored per-hunk on main's files, not copied.

## Questions

1. **Dependency-surface gap (tooling scope).** The tree's wf dependency
   surface lists only the pillow Python distribution (2 files parsed,
   imported-Python scope) — it does not cover the android/ stack, so the
   APIs the tasks lean on (Compose `staticCompositionLocalOf`/
   `lightColorScheme`, tv-material `ColorScheme`/`LocalContentColor`,
   kotlinx `StateFlow`) are absent from the surface listing. All of them
   are already established in this codebase and are source-verified in the
   parked implemented code (Colors.kt:41-142, App.kt:31-54 on the parked
   worktree). Recommended default: proceed — treat the surface as blind to
   android/, not as a contradiction (the same ruling as the parked
   change's Question 1), with the parked implemented code as the API
   grounding.
2. **Swap-sweep split vs the parked one-sweep.** The parked change swapped
   ~10 consumers and retired the flat palette in ONE task justified by
   compile coherence (the token home retires the flat functions, so the
   swap cannot split without a broken intermediate tree). This change's
   granularity bound (≤ ~3 modules / ~6 files per task) forbids one
   4-module/~10-file task. Recommended default: split the sweep into four
   compile-coherent batches (browse big → playback+pairing → browse small
   → retirement) with the flat-val retirement moved to the LAST batch —
   the intermediate dual state (token architecture + flat vals coexisting
   in Colors.kt) compiles and paints byte-identical dark, so the parked
   one-sweep property (no broken intermediate tree) is preserved at every
   task boundary.
3. **A second spec surface beyond the token law.** The parked change
   folded the stale chip-active pairing sample correction (#F8FAFC/#020617
   → shipped #E6E8F2/#10121D) into its delta alongside the token law. The
   chip-active pairing IS the chipActiveBg/chipActiveText roles, so the
   correction belongs to this change. Recommended default: keep the second
   MODIFIED requirement (the skip-chip sentences and scenarios ride
   verbatim from main's law); the gate can strike it if the reviewer rules
   the correction should wait for the parked change's archive.
