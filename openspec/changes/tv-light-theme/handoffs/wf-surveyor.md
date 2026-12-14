# Handoff — wf-surveyor → wf-reviewer (tv-light-theme)

Written at integration-audit time, BEFORE GATE 1 / register. Belief only —
the change folder and receipts win. Full record:
`openspec/changes/tv-light-theme/integration.md` (this worktree's change
folder).

## Audit summary

Planned graph: 23 nodes / 14 wiring edges / 7 qa seams. Grounding: wf map
CURRENT @ c16a843 (BACKENDS: python-graph — file-aware, symbol-blind on
android/: `index query file` on Colors.kt returns defs=[]; the dep surface
render is header-only). Every android node grounded by direct source read
on THIS tree; the parked implemented tree
(dynamic-metadata-filters+tv-filter-theme-parity @ 04ca281) read for the
port-source facts. `openspec validate tv-light-theme --strict` passes.

Verdicts:
- Wiring coverage: COVERED — every edge the proposal/design/spec
  presuppose lands in a named task's prose; the flat-val consumer set is
  exactly the 10 files the swap tasks name (full-tree grep; MainActivity,
  AppViewModel, dpad/, both LayoutParity, TypeScale, UiScale, home/,
  widget factories all carry zero flat refs).
- qa seam coverage: COVERED — every duty's test class exists on this tree
  except ui/UiPrefsTest, which task 2.1's prose explicitly creates (the
  parked change's Q3 defect is NOT repeated); the swap's broad joint is
  pinned by the full debug-suite duty (3.4-3.7) per the design's own
  Risks ruling ("no single test class pins a color sweep").
- Complexity/blast radius: NO hidden-scope files; the retention-then-
  retirement dual state compiles at every batch boundary EXCEPT the one
  hazard below.
- Spec-delta splice: CLEAN — skip-chip sentences + both skip-chip
  scenarios verbatim from the living spec; all five living Style scenarios
  ride the delta (the fallback scenarios live in the separate
  Missing-artwork fallback requirement, untouched); stale samples correct
  to shipped pins that byte-match Colors.kt.

## The one finding — Q1 (HIGH, compile coherence)

AppThemeTest's two-task re-authoring is undesigned:
- AppThemeTest.kt:28,53,60,61,69-78 pin the flat vals (AppCanvas,
  tvForeground, tvMuted, tvDestructive, dotSerial/dotTv/dotImage/
  dotAudio). Task 3.7 deletes those vals ("the compile is the proof"),
  but no task names AppThemeTest (3.7's file set = Colors.kt + res
  KDocs; 3.4's KDoc clause is browse-scoped) — the 3.7 duty reds on
  test-source-set compile, and the cure sits outside 3.7's named files
  (scope-HALT risk).
- Task 1.1's clause "the schemes composing from their mode canvas"
  anticipates MelliferaLightScheme, which only 3.1 authors (App.kt) — a
  wholesale per-file port of the parked AppThemeTest at 1.1 cannot
  compile (the parked test asserts MelliferaLightScheme.background).
- The parked implementation REWROTE the flat pins to role pins (parked
  AppThemeTest carries zero flat refs); D1's "JVM pins copy per-file"
  implies that rewrite, but task 1.1's "gains the mode pins" is
  additive prose.

Recommended answer: amend 1.1 pre-register — AppThemeTest re-authors
across 1.1/3.1 mirroring D7's two-leg pattern: at 1.1 the mode pins land
AND the existing flat-val pins rewrite to role equivalents (dark
byte-identical by literals; the type-map pins read TypeAccents), the
scheme-composition pin dark-only (MelliferaDarkScheme.background ==
MelliferaTokens.DARK.canvas); the light-scheme identity stays with 3.1's
AppSmokeTest legs (which already pin it). Waive alternative: accept the
3.7 red and improvise the cure at apply time — NOT recommended.

Confirmed proposal question (no new audit question): proposal Q1's
dependency-surface blindness — confirmed at symbol level; the proceed
ruling's grounding (parked implemented code) stands.

## Open questions at write time (GATE 1 surface; recommended answers in integration.md §3)

- Q1 (HIGH, compile coherence): AppThemeTest flat-pin rewrite +
  dark-only scheme pin at 1.1 — amend (recommended), or waive to
  red-then-improvise (not recommended).

## Waiver list

W1 (Q1): waive the 1.1 amendment — accept the 3.7 compile hazard and the
1.1 light-scheme anticipation; the runner cures at apply time outside the
authored scope. NOT recommended. No other waivers — no other open
questions.

## Re-check leads for GATE 2

- If amended: 1.1's prose names the flat-pin rewrite AND the dark-only
  scheme pin; the 1.1 receipt's AppThemeTest carries zero flat-val
  references; 3.7's green genuinely proves no consumer remains (the
  debug suite compiles the test source set — that IS the proof).
- Re-run the four full-suite batch duties (3.4-3.7) at the gate.
- Device legs: 4.1's WALK-RESULT headings are the acceptance evidence;
  the JVM receipts are the floor.
