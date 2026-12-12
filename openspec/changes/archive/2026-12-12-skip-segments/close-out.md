# Close-out — skip-segments (archived 2026-12-12)

Shipped: cross-episode skip-segment detection (keyframe-only consensus
detector, candidates-first janitor sweep behind MELLIFERA_SKIP_DETECT ships
OFF, write-on-attempt doc["markers"] envelopes), marker-section serving
(closed projector, INV6 producer named), SPA chip marker acceptance, watched
floor detected-credits with chapter priority, scan drift-drop, dist regen.

## Final per-task receipts (corrected plan, all green)

- 1.1 detector core — go test ./internal/segments/ -count=1 (5-symbol
  surface; six consensus/honesty vectors)
- 2.1 closed projector — TestSections|TestMarkers (INV6 amended)
- 2.2 golden joint — TestSectionsGolden + skipSections vitest (8 vectors,
  two-sided green under old classifier)
- 3.1 scan drift — Carry|Drift (markers drops beside streams)
- 4.1 sweep shell — TestSegments (7 laws incl. PATH-stubbed ffmpeg joint
  pass with the Tier-1 Describe round-trip; stub green, fallback unused)
- 5.1 SPA flip — vitest 9/9 + Go golden (classifier chapter-or-marker)
- 6.1 watched floor — TestWatchedSemantics (chapter priority explicit)
- 7.1 dist regen + knob-off inertia — npm build + TestSegmentsKnobOff…
- git-check — green after the branch push

## History worth keeping

- Pre-register: surveyor found 5 questions (CurrentVersion export seam,
  golden web_defensive collision, Tier-1 round-trip gap, knob-off
  over-claim, qa floor) — all amended pre-gate; frontier empty.
- Task 7.1's first duty carried a stale dist path (web/dist vs the real
  internal/web/dist embed target): red receipt honestly journaled, runner
  halted, home abandoned-with-reason (tombstone), duty corrected, all tasks
  re-verified under the fresh plan. Lesson: generated-path duties anchor on
  the live embed target (//go:embed), never a remembered path.
- GATE 2: HOLD-WITH-FLAGS — flag rulings in review.md.

## Follow-ups (operator-approved direct-dispatch lane)

1. Sweep walk status filter: walkSweepItems queries all statuses — add
   status=ready so tombstoned rows stop consuming fleet slots (conservative
   today; heals cleanest with the filter).
2. internal/itest exceeds go test's default 600 s package timeout on the
   prod-adjacent hardware (~620 s natural; passes 74/74 at 20 m) — raise
   the suite ceiling in the check target.
3. Parked by design (bench report): audio pre-pass screening
   (diff-signatures, l1 30/50/70 calibration map), manual per-series
   ranges, mid-episode credits-wall vocabulary decision.
