# Integration audit — tv-light-theme

Surveyor record. Audited against THIS worktree (branch
`feature/tv-light-theme`, base main @ c16a843 — HEAD verified); wf map
CURRENT at c16a843 (`wf index query status`: BACKENDS python-graph), which
is file-aware but symbol-blind on android/ — the probe
`wf index query file android/src/main/java/tv/mellifera/ui/Colors.kt`
returns `defs=[]` and `wf index surface` renders header-only, so every
android node below is grounded by DIRECT SOURCE READ in this tree (the
parked precedent's ruling, confirmed: proposal Q1). The port SOURCE facts
are read from the parked implemented tree
`/Users/aldfiar/projects/go/mellifera.worktrees/dynamic-metadata-filters+tv-filter-theme-parity`
(theme @ 04ca281). The parked change's audit record
(its integration.md + handoffs/wf-surveyor.md) was read as precedent —
this audit re-derives everything on this tree, never transcribes it.
`openspec validate tv-light-theme --strict` (pin 1.14.0): **valid**.

## 1. The planned graph

### Nodes (23)

Token home (group 1): `ui/Colors.kt` (rewrite at 1.1 — architecture added,
flat vals retained; verified today: 16 flat vals at :20/:25/:29/:33/:37/
:41/:45/:50/:54/:58/:62/:66/:69/:72/:76/:89, no ThemeMode/MelliferaTokens
anywhere in android/ — grep clean) · `ui/AppThemeTest.kt` (ext 1.1; exists,
81 ln — today pins the FLAT vals at :28, :53, :60, :61, :69-78 plus the
dark scheme :21-22).

Persistence (group 2): `pairing/SessionStore.kt` (2.1; verified: backing
seam :66-70, typed-decode idiom :33-36, key companion :52-61) ·
`ui/UiPrefs.kt` (2.1; verified: readUiScale floor idiom :20, setters
persist-before-emit :29-42) · NEW `ui/UiPrefsTest.kt` (2.1's prose names
the path — planned-new, absent as designed) · `pairing/SessionStoreTest.kt`
(ext 2.1; exists) · `AppSmokeTest.kt` (ext 2.1, ext again 3.1 — D7; exists,
restart-persistence shape :35-53, default-floor shape :26-32).

Shell + swap (group 3): `ui/App.kt` (3.1; verified: MelliferaDarkScheme
:25-28 reads AppCanvas :26/:27, collectAsState idiom :50-52, LocalContentColor
provides tvForeground :72, stale KDoc sample #F8FAFC :68) ·
`ui/SettingsOverlay.kt` (3.2; verified: SettingsRow enum :98-105 with
EpisodeColumns :101, settingsEffect :172-199, prod call site :251,
executor :313-327, chipColor :223, tvMuted :305) ·
`ui/SettingsOverlayTest.kt` (ext 3.2; exists — 13 settingsEffect test call
sites :159-:226) · `ui/Focus.kt` (3.3; verified: RingSlate :46 private with
the promotion KDoc :41-44, tvFocusStyle reads it :98, tvRailFocusStyle
caller-passed ringColor :110-114) · `ui/FocusRingTest.kt` (ext 3.3; exists
— pins widths :18-58; ring COLORS are new pins, implementable via the
token object per the parked test's shape, parked FocusRingTest :22-27) ·
`browse/BrowseScreen.kt` (3.4) · `browse/BrowseFlow.kt` (3.4) ·
`playback/PlayerScreen.kt` (3.5) · `pairing/PairingScreen.kt` (3.5) ·
`browse/HomeRows.kt` (3.6) · `browse/EpisodeCard.kt` (3.6) ·
`browse/FallbackArtwork.kt` (3.6) · `browse/PhotoViewer.kt` (3.6) ·
`res/values/colors.xml` + `res/values/themes.xml` (3.7 KDoc only; verified:
both KDocs cite "ui/App.kt's AppCanvas" at colors.xml :6 / themes.xml :6;
window paint value #10121d unchanged) · `ui/Colors.kt` again (3.7
retirement).

Device (group 4): `tasks/4.1.md` (exists — the six-slot walk contract;
duty greps WALK-RESULT in itself).

### Wiring edges (14)

1. Colors.kt token home (S1: ThemeMode, MelliferaTokens 11 roles + derived
   destructiveBorder, TypeAccents outside the mode object,
   LocalMelliferaTokens defaulting DARK) → consumed by App/Focus and all
   10 consumer files via `LocalMelliferaTokens.current` (1.1 authors;
   3.1/3.3/3.4/3.5/3.6 consume). Port source verified: parked App.kt
   :38-:53 (MelliferaLightScheme/tokensFor/schemeFor), parked PlayerScreen
   idiom anchors :268/:338.
2. SessionStore theme key (readThemeMode/writeThemeMode, dark|light
   lowercase, unknown → null) → UiPrefs.themeMode StateFlow floored DARK,
   persist-before-emit (2.1 authors both; the readUiScale idiom
   UiPrefs.kt:20 / SessionStore.kt:33-36 is the shape).
3. UiPrefs.themeMode → App collects (collectAsState idiom App.kt:50-52) →
   tokensFor/schemeFor mode branch (3.1).
4. App provides LocalMelliferaTokens + LocalContentColor =
   tokens.foreground behind one first-frame root canvas Box
   (`background(tokens.canvas)`) — parked implemented shape verified
   (parked App.kt :95-:106); the XML window paint stays dark (D8).
5. MelliferaDarkScheme background/surface: AppCanvas :26/:27 → tokens
   .canvas swap (3.1; byte-identical value — #10121D).
6. SettingsOverlay «Тема» row after EpisodeColumns (:101) → THEME_OPTIONS
   = the enum order → SettingsEffect.SetTheme through settingsEffect's
   new theme param → the ONE prod call site :251 + 13 test call sites
   (SettingsOverlayTest :159-:226) all gain the argument (3.2).
7. applyOverlayEffect (:313-327) → prefs.setThemeMode (3.2 executor leg →
   2.1's setter) → SessionStore key write (persist-before-emit chain).
8. SettingsOverlay panel: chipColor :223 → tokens.surfacePanel; muted
   value text tvMuted :305 → tokens.mutedFg (3.2).
9. Focus.tvFocusStyle: RingSlate :46/:98 → LocalMelliferaTokens.current
   .ring (the retirement the KDoc :41-44 anticipates); tvRailFocusStyle's
   caller-passed pastel untouched (3.3).
10. BrowseScreen swap (3.4): every flat site → role reads per D4 — 27
    code sites (chipActiveText :501/:1094/:1100, tvMuted ×13 :678/:1094/
    :1100/:1385/:1395/:1399/:1553/:1586/:1593/:1607/:1741/:1754,
    chipActiveBg :1081, railBorder ×5 :1082/:1226/:1267/:1370/:1610,
    AppCanvas :1156/:1854, tvAccent :1385, inProgressTrack :1892,
    inProgressFill :1898) + KDocs naming retired flat names (:1133/:1135/
    :1325/:1327-1329/:1882-1883) + imports :98-107.
11. BrowseFlow swap (3.4): typeAccent map arms :46-49 + DEFAULT_TYPE_ACCENT
    :55 → TypeAccents.serial/tv/image/audio + TypeAccents.default; the
    map's call sites are unchanged (return-value compatible — same
    colors).
12. PlayerScreen swap (3.5): 14 code sites — seek track chipColor :384 →
    surfaceSunken, tvAccent :392/:399 → selectionAccent (fill + knob),
    banner tvDestructive :515/:519 + tvDestructiveBorder :516 → the
    destructive pair, tvMuted ×8 :310/:316/:416/:425/:444/:451/:460/:493
    → mutedFg; PairingScreen tvForeground :109 → tokens.foreground. The
    skip-chip UI is untouched — verified OUTSIDE Colors.kt:
    SkipSections.kt :53-79 carries the CHIP_TONE pastels as own literals.
13. Browse small swap (3.6): HomeRows railBorder :326 + tvMuted :408/
    :428/:435/:507/:515 → border/mutedFg; EpisodeCard tvMuted :108;
    FallbackArtwork tvForeground.copy(alpha) :58 (alpha preserved);
    PhotoViewer tvMuted :101.
14. 3.7 retirement: Colors.kt deletes the 16 flat vals — the compile is
    the proof no consumer remains; res KDocs re-anchor to
    MelliferaTokens.DARK.canvas (colors.xml :6, themes.xml :6 name
    AppCanvas today). 4.1 then consumes the built APK against prod
    alatoic (no deploy gate — the extraction's point).

### QA seams (7)

- 1.1 → `AppThemeTest` (mode pins: dark byte-identical by literals, light
  role table + panel/sunken split, derivation both modes, fixed family,
  scheme-composition, light accent contrast ≥5:1) — class EXISTS.
- 2.1 → `SessionStoreTest` (theme_key_round_trip) + `UiPrefsTest` (floor/
  round-trip/persist-before-emit — NEW, prose names the path) +
  `AppSmokeTest` (first-run DARK floor) — all named; two exist, one
  authored by the same task.
- 3.1 → `AppSmokeTest` (live-apply legs: assertSame tokensFor/schemeFor,
  scheme-canvas identity, restart persistence) — EXISTS.
- 3.2 → `SettingsOverlayTest` (ring order + labels, row order, cycling,
  every call site's theme argument) — EXISTS.
- 3.3 → `FocusRingTest` (mode ring colors dark #C9CDDC / light #27272A) —
  EXISTS (colors are new pins; the token-object mechanism is the parked
  test's proven shape).
- 3.4/3.5/3.6/3.7 → the FULL android debug unit suite (the design's own
  Risks ruling: "no single test class pins a color sweep" — the parked
  change's Q4 defect is not repeated; the full-suite duty IS the swap's
  seam).
- 4.1 → WALK-RESULT headings in tasks/4.1.md (duty greps for them).

## 2. Per-check verdicts

**Wiring coverage: COVERED — no orphan nodes.** Every edge above lands in
a named task's prose (1.1 authors S1; 2.1 authors S2; 3.1/3.2/3.3 consume
both and author S3; 3.4-3.6 the swap batches; 3.7 the retirement; 4.1 the
walk). The flat-val consumer set is exactly the 10 main-source files the
swap tasks name — a full-tree grep for all 16 flat names finds NO
consumer outside them (+ AppThemeTest on the test side, Q1 below).
MainActivity (:43 `MaterialTheme { }` library default), AppViewModel,
dpad/, both LayoutParity, TypeScale, UiScale, home/, ItemCards/SeriesGrid
and every other unlisted file carry ZERO flat refs — no hidden scope.

**qa seam coverage: COVERED.** Test-class existence table (risk class 1):

| Duty | Class named | On this tree | Disposition |
|---|---|---|---|
| 1.1 | tv.mellifera.ui.AppThemeTest | EXISTS (81 ln) | extended by 1.1 |
| 2.1 | tv.mellifera.pairing.SessionStoreTest | EXISTS | extended by 2.1 |
| 2.1 | tv.mellifera.ui.UiPrefsTest | ABSENT | authored by 2.1 — its prose names the exact path (the parked change's Q3 defect NOT repeated) |
| 2.1 | tv.mellifera.AppSmokeTest | EXISTS | extended by 2.1 |
| 3.1 | tv.mellifera.AppSmokeTest | EXISTS | extended again (D7's two-leg split) |
| 3.2 | tv.mellifera.ui.SettingsOverlayTest | EXISTS | extended by 3.2 (13 call sites :159-:226 all gain the theme arg) |
| 3.3 | tv.mellifera.ui.FocusRingTest | EXISTS | extended by 3.3 |
| 3.4-3.7 | full `testDebugUnitTest` | n/a (all ~40 classes) | the duty IS the suite |
| 4.1 | grep WALK-RESULT | tasks/4.1.md EXISTS | appended by 4.1 |

No duty names a class that exists nowhere and is authored by no task —
the one guaranteed-red class of finding is absent. The swap batches'
broad joint is intentionally pinned by compilation + the full suite, an
explicit design ruling (design.md Risks), not an oversight.

**Complexity / blast radius: NO hidden-scope files; ONE compile-coherence
hazard at 3.7 (Q1).** The retention-then-retirement plan compiles per
batch: 1.1 keeps the flat vals beside the architecture (dual state —
every batch 3.4-3.6 paints byte-identical dark because consumers map
value-identical roles); batch file counts stay inside the granularity
bound (3.4 = 2 files, 3.5 = 2 files/2 modules, 3.6 = 4 files/1 module,
3.7 = 3 files). The ONE hazard: AppThemeTest.kt's flat-val pins
(:28, :53, :60, :61, :69-78) are consumers of vals 3.7 deletes, no task
rewrites them, and 3.7's named file set does not include AppThemeTest —
its full-suite duty would red on test-source-set compile, and the cure
would sit outside 3.7's scope. Verified the test side has NO OTHER flat
consumers (grep: AppThemeTest only). Q1 below.

**Spec-delta splice integrity: CLEAN (risk class 6).** Against the living
spec (this tree, main @ c16a843):
- The skip-chip sentences and BOTH skip-chip scenarios carry VERBATIM —
  word-identical to living spec :534-541 and :553-561 (modulo line wrap).
- All FIVE living Style-token scenarios ride the delta with their names
  intact (living :432/:437/:442/:448/:453 → delta Default text/Secondary
  text/Dead-failed banners/In-progress bar/Rail-row selection) plus four
  NEW mode scenarios. The fallback scenarios (living :469/:474/:479) are
  NOT dropped — they belong to the separate Missing-artwork fallback
  requirement (:457), which the delta does not touch.
- The stale samples are real in the living spec (#F8FAFC :420/:435,
  #94A3B8 :421/:440, #1E293B :426-427, chip pairing #F8FAFC/#020617
  :532-533/:551) and the delta's shipped pins byte-match Colors.kt
  (#E6E8F2=:33, #98A0B3=:37, #7F1D1D=:41, #232739=:25/:54, #2A2E45=:29,
  #10121D=:62/:89, #D8CEF2=:20, #059669=:50, light pairing #27272A/
  #FFFFFF per task 1.1).
- `openspec validate tv-light-theme --strict` (pin 1.14.0): valid.

**Cross-tree drift (risk class 4): the D2 per-hunk rule is verified
necessary and sufficient.** The parked-vs-this-tree PlayerScreen diff
shows main's skip-chip work the parked file lacks (skipSectionPresenting
At, SkipChip(activeSkip), SKIP_EXIT_FADE_MS, routePlayerKey inRange) and
the parked file's theme hunks main lacks (LocalMelliferaTokens import,
tokens reads) — a wholesale copy would break both ways. Load-bearing line
anchors spot-checked: PlayerScreen chipColor site **:384 holds on THIS
tree** (PlayerScreen.kt:384 `.background(chipColor)`); the D4 idiom
anchors parked PlayerScreen.kt:268/:338 verified in the parked tree
(`val tokens = LocalMelliferaTokens.current` in AutoNextCard/ControlsBar);
the SettingsRow insertion point is label-anchored («Эпизодов в ряду»,
:101 here) not line-anchored — no drift. BrowseScreen/BrowseFlow facet
work is parked-side (32 vs 25 facet-word lines) while main carries its
own chip surface — the swap's chip sites (:1081-:1100) are main's, and
3.4 covers them file-scoped.

**Dependency surface (risk class 5): proposal Q1 CONFIRMED.** The map
backs python-graph only; `index query file` on an android file returns
the file with `defs=[]` (no symbol grounding); the surface render is
header-only. The plan proceeds on parked implemented code as the API
grounding (Colors.kt:41-142 / App.kt:31-54 on the parked tree — the
plumbing shape re-verified above at parked App.kt :38-:106 and parked
Focus.kt :90). The ruling stands; no new question.

## 3. Numbered questions (GATE 1 surface — answers route through @wf-planner as pre-register amendments)

**Q1 — AppThemeTest's two-task re-authoring is undesigned; 3.7's compile
proof cannot hold as authored (compile coherence + qa seam, HIGH).**
Three verified facts compose:
(a) AppThemeTest.kt pins the flat vals at :28 (AppCanvas), :53
(tvForeground), :60 (tvMuted), :61 (tvDestructive), :69-72 (dot*) and
:77-78 (dotAudio via DEFAULT_TYPE_ACCENT) — all deleted by 3.7.
(b) No task rewrites them: 3.4-3.6 never name AppThemeTest; 3.7's named
files are Colors.kt + colors.xml + themes.xml; 1.1's prose says
AppThemeTest "GAINS the mode pins" — additive language.
(c) The port source already did the rewrite (parked AppThemeTest carries
ZERO flat refs — its pins read MelliferaTokens.DARK/.LIGHT), and 1.1's
clause "the schemes composing from their mode canvas" anticipates
MelliferaLightScheme, which only 3.1 authors (App.kt, design S3; task
3.1: "MelliferaLightScheme composed from LIGHT.canvas beside the dark
twin") — a wholesale per-file port of the parked test at 1.1 cannot
compile (parked AppThemeTest:31 asserts MelliferaLightScheme.background).
As authored, 3.7's "the compile is the proof" duty reds on the TEST
source set, and the only cure (editing AppThemeTest) sits outside 3.7's
scope — the runner HALTs or edits out of contract.
**Recommended answer:** amend 1.1 pre-register — AppThemeTest re-authors
across 1.1/3.1 mirroring D7's two-leg pattern: at 1.1 the mode pins land
AND the existing flat-val pins rewrite to role equivalents (dark
byte-identical by literals; the type-map pins read TypeAccents — authored
by 1.1 itself), with the scheme-composition pin dark-only
(MelliferaDarkScheme.background == MelliferaTokens.DARK.canvas — the
existing :21-22 pin restated against the token object); the light-scheme
identity stays with 3.1's AppSmokeTest legs, which already pin it ("the
scheme's background equals the mode canvas"). Waive alternative (accept
the 3.7 red and let the runner improvise the cure at apply time) is NOT
recommended: it converts a designed compile proof into an out-of-contract
edit, and post-register the drift gate would freeze a receipted duty that
never covered the cure.

No other contradictions found. The proposal's three questions each verify:
Q1 confirmed above; Q2 is ruled into design D3 (the split batches are
compile-coherent apart from Q1's test-side hazard); Q3 is ruled into D6
(the splice verification above confirms the chip sentences/scenarios
ride verbatim while the pairing sample corrects).

## 4. Waiver list (human decides amend or waive — none of these is resolved by this audit)

- W1 (Q1): waive the 1.1 amendment — accept the 3.7 test-compile hazard
  and the 1.1 light-scheme anticipation; the runner cures at apply time.
  NOT recommended (out-of-contract edit + drift-gate freeze).

## 5. Verified notes (residuals that are NOT questions)

- N1 — Design count reconciliation: design D2's "BrowseScreen 39
  flat-token sites" vs actual 27 code sites (+8 KDoc +8 import lines);
  "PlayerScreen 17" vs 14 code sites (+5 imports +2 KDoc lines); tasks
  3.6/D2 "HomeRows tvMuted ×6" vs 5 code sites (:408/:428/:435/:507/
  :515 — the ×6 likely counts the import). Non-load-bearing: the
  retirement sweep is total and each batch's duty is the full suite
  (the parked audit's N2 precedent applies verbatim).
- N2 — App.kt:68's KDoc still carries the stale "#F8FAFC" sample inside
  the provider comment; the parked implementation rewrote that comment
  (no hex sample), so the port dissolves it. KDoc text is not compile-
  checked — prose residue only.
- N3 — typeAccent()'s call sites are untouched by design (the map's
  return values stay value-identical through 3.4); verified the map is
  the only dot* consumer (BrowseFlow :18-21/:46-49/:55).
- N4 — The skip-chip pastels verified OUTSIDE the token home
  (SkipSections.kt :53-79 own CHIP_TONE literals; PlayerScreen's
  `import tv.mellifera.ui` block :56-65 carries no skip symbol) — D5's
  punch-through/untouched claims hold on this tree.
- N5 — res anchor check: colors.xml :6 and themes.xml :6 KDocs cite
  "ui/App.kt's AppCanvas" today — 3.7's KDoc re-anchor target exists as
  described; the window paint VALUE (#10121d, colors.xml :8 → themes.xml
  :10) is untouched by any task, as D8 requires.
- N6 — The map is file-aware but symbol-blind on android/ (`defs=[]`
  probe; python-graph backend; header-only surface render) — the
  audit's grounding is direct source read throughout; the wf map was
  consulted for status (CURRENT @ c16a843) and the android file probe.
- N7 — `openspec validate tv-light-theme --strict` (pin 1.14.0 form)
  returns valid; no bare openspec invocation appears in any duty.
- N8 — Duty hygiene: every verify command carries the `|| exit 1`
  tail and the ANDROID_HOME env; 4.1's duty path
  `openspec/changes/tv-light-theme/tasks/4.1.md` resolves from the
  worktree repo root (where duties run).

## 6. Human resolutions

(recorded at GATE 1 — none yet)
