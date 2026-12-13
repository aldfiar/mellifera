# Close-out — skip-chip-fixes (archived 2026-12-12)

Five client-side law fixes over the already-served wire shape (server untouched): TV marker
classification parity (PR #50's marker output now classifies on the TV app), chip persistence
law on both clients (whole-stay visibility + exit fade, SKIP_FADE_MS retired, P3's re-arm defect
subsumed), one-shot landing re-assert guards (range-armed, 2 s window, user-seek-cancelled),
pre-roll presentation window (start−10s..end, display only), TV OK in-range routing
(routePlayerKey inRange input). TV light theme: PARKED, not in this change.

## Plan: 3 groups, 10 authored tasks + git-check — ALL GREEN

| Task | Scope | Final receipt |
|---|---|---|
| 1.1 | web windowed presenting lookup + SKIP_SEEK_PAST_SECONDS hoist to skipSections.ts | rc 0 (wf-reviewer re-run) |
| 1.2 | web chip persistence law + 300 ms exit fade + adjacency pin (completedWrite joint rides duty) | rc 0 |
| 1.3 | web landing re-assert guard (component refs, self-seek mark) | rc 0 |
| 1.4 | web guard containment rides skipSectionAt (gate-stop cure, round 1) | rc 0 |
| 2.1 | TV marker parity + windowed lookup + pure SkipLandingGuard (SkipSections.kt, JVM-pinned) | rc 0 |
| 2.2 | TV chip persistence + SKIP_EXIT_FADE_MS + shared windowed activeSkip | rc 0 |
| 2.3 | TV OK routing inRange input (KeyRouting.kt + one PlayerScreen call site) | rc 0 |
| 2.4 | TV guard wired through the orchestration (skipTo entry, funnel cancels, readout collector) | rc 0 |
| 2.5 | orchestration projection pin flips to marker parity (gate-stop cure, round 1) | rc 0 |
| 3.1 | embedded dist regen (re-run at round-2 cure — final dist byte-matches HEAD) | rc 0 |
| git-check | tree committed, branch pushed | rc 0 |

## Gate record
GATE 1: APPROVED (all 5 surveyor questions folded; confirmation-sweep frontier EMPTY).
GATE 2: APPROVED after 3 rounds (review.md carries the record): round 1 stopped on the stale
orchestration projection pin (2.5 cure) + the skipSectionAt orphan (1.4 cure web-side; TV side
carries the human-ruled waiver in integration.md §5); round 2 stopped on the stale embedded
dist (3.1 re-run cure); round 3 all-pass. Full suite at gate: Go 30 pkgs rc 0, make check rc 0,
web vitest 766/766, android 327 tests / 0 failures.

## Commits (feature/skip-chip-fixes, base f571462)
fdee462 (1.1) · a218567 (1.2) · 5908c3b (1.3) · 71997fa (2.2) · f6694d2 (2.1) · f4bcf2b (2.3) ·
53b3921 (2.4) · 9ee3136 (3.1) · bc79cf6 (2.5) · 9f4846e (1.4) · c0a7c99 (dist cure) ·
openspec change-folder + archive commits.

## Living spec deltas merged
web-ui: 1 requirement modified (skip chip presentation law). android-tv-client: 3 requirements
modified (watch-flow chip, chip idiom fade → exit-fade-only, player key routing in-range OK).

## Durable lessons
- The full-suite-at-gate law caught a second instance of the marker flip-class (orchestration
  test seam) that scoped duties and the plan's node table both missed — the wf-gate-runs-full-suite
  lesson, re-proven.
- Any SPA-source commit after the dist regen invalidates the embedded bundle: the dist regen is
  the LAST web task, always re-run it when a cure touches web/src after 3.1 lands.
- A gate-stop cure landing on a receipted task's file takes a NEW task id (drift law); adding
  tasks post-GATE-1 for reviewer-mandated fixes does not reopen GATE 1 (verification widened,
  scope unchanged).
