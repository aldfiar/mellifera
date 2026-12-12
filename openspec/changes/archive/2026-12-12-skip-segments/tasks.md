# Tasks

## 1 - Detector core

- [ ] 1.1 Author the pure detector core package internal/segments: types Clip/Episode/Segment, the frozen threshold constants, the exported CurrentVersion (the shell reads it across the package boundary), and Detect (align by distance-from-end/start with a ±10 s delta search, gap-tolerant seed-and-extend, consensus floor min(2, N-1), position-only classification into intro|credits, no merging) — plus doc.go and table tests over synthetic frame windows covering: tail-block consensus across six episodes, honest absence (no repeating block), middle-only repeat discarded, N=2 consensus floor, reference picked as the first usable-window candidate, and a nil clip yielding no segments. @qa
  file: contracts/1.1-detector-core.md
  qa: tests/internal/segments/detect_test.go::TestDetectTailConsensus, tests/internal/segments/detect_test.go::TestDetectHonestAbsence, tests/internal/segments/detect_test.go::TestDetectMiddleRepeatDiscarded, tests/internal/segments/detect_test.go::TestDetectTwoEpisodeFloor, tests/internal/segments/detect_test.go::TestDetectReferenceIsFirstCandidate, tests/internal/segments/detect_test.go::TestDetectNilClipYieldsNothing
  verify: go test ./internal/segments/ -count=1 || exit 1

## 2 - Marker sections serving

- [ ] 2.1 Closed marker projector in internal/stream: unexported projectMarkers beside projectChapters (usable start required, end > start required, kind must be intro|credits else the segment is dropped, title = kind, round3 precision, merged with the chapter list ordered by start, absent/unreadable namespace yields nothing), the Describe merge at the chapters call site, and the INV6 amendment in doc.go naming the markers namespace as the one permitted producer — with unit tests in media_test.go: absent namespace, out-of-vocabulary kind dropped, start-ordered chapter+marker mix, envelope v never projects, chapter sections unchanged.
  verify: go test ./internal/stream/ -run 'TestSections|TestMarkers' -count=1 || exit 1

- [ ] 2.2 Golden joint amendment: sections_chapters.json gains ONE marker vector (optional markers input field carrying the stored envelope; expected_skip [null] — green under the old chapter-only classifier), the Go golden test consumes the markers input when a vector carries it and its vector-count assertion bumps 7 to 8, api.ts:327's kind comment is amended (marker now produced from stored markers facts), and the SPA golden test's count assertion bumps 7 to 8 — the fixture stays green on both halves under the old classifier. Also amend the web_defensive wording in sections_golden_test.go (the defensive case is no longer described as by-kind marker rejection; its retitle to a non-lexicon title lands in task 5.1).
  verify: go test ./internal/stream/ -run TestSectionsGolden -count=1 || exit 1; (cd web && npx vitest run src/lib/skipSections.test.ts) || exit 1

## 3 - Re-scan drift

- [ ] 3.1 internal/scan/run.go derivedCarry drop set gains markers beside streams (ffprobe drift drops the namespace; parsed-unchanged re-scan carries it verbatim) — with a carry_test.go case: parsed-unchanged re-scan preserves doc markers, and an ffprobe drift drops markers alongside streams.
  verify: go test ./internal/scan/ -run 'Carry|Drift' -count=1 || exit 1

## 4 - Sweep shell

- [ ] 4.1 cmd/mellifera/segments_sweep.go — the candidates-first janitor pass: group ready items by parsed.series_relative_path (QueryItems with access.System(), groups need >= 2 episodes with known duration + absolute_path), candidate gate (envelope absent or v != segments.CurrentVersion), candidates picked first by stored order with converged siblings filling remaining slots up to six as consensus context, per-window ffmpeg decode (arg-slice, -ss head/tail offsets, -t 315, fps=1 scale=64:36 format=gray, -skip_frame nokey, -threads 1, rawvideo stdout, exec.CommandContext with the 10-minute window TTL), Detect over all picked episodes, write-on-attempt doc markers via decode-set-marshal-PutItem for candidates only, one series per pass; plus the MELLIFERA_SKIP_DETECT knob (envBool default false, interval 0 = janitor off position) and the segments janitorTask registration in main.go. Tests in segments_sweep_test.go: doc-only grouping/gating tests, the five sweep laws (new episode in a converged series converges against context; single-candidate-with-context consensus; window failure stamps the empty envelope and the fleet advances; a candidate without consensus is stamped with the empty envelope; more candidates than the cap progress across passes), knob-off registers nothing, and ONE PATH-stubbed ffmpeg joint pass carrying one Tier-1 assertion — the written envelope round-trips through Service.Describe into the projected marker section (order-compatible: task 2.1 lands before 4.1) — (ruled fallback: if the stub proves flaky, the doc-only tests are the gate duty and the joint pass is prod-only). @qa
  file: contracts/4.1-sweep-shell.md
  qa: tests/cmd/mellifera/segments_sweep_test.go::TestSegmentsSweepNewEpisodeConverges, tests/cmd/mellifera/segments_sweep_test.go::TestSegmentsSweepSingleCandidateWithContext, tests/cmd/mellifera/segments_sweep_test.go::TestSegmentsSweepWindowFailureStampsEmpty, tests/cmd/mellifera/segments_sweep_test.go::TestSegmentsSweepNoConsensusStampsEmpty, tests/cmd/mellifera/segments_sweep_test.go::TestSegmentsSweepCapProgressesAcrossPasses, tests/cmd/mellifera/segments_sweep_test.go::TestSegmentsKnobOffRegistersNothing, tests/cmd/mellifera/segments_sweep_test.go::TestSegmentsSweepJointPassStubbedFFmpeg
  verify: go test ./cmd/mellifera/ -run 'TestSegments' -count=1 || exit 1

## 5 - SPA flip

- [ ] 5.1 Flip the SPA classifier in web/src/lib/skipSections.ts (kind chapter-only guard becomes chapter-or-marker) and amend the module comment (:5-10 — marker sections are no longer an honest-absence example), then update the golden marker vector's expected_skip from null to the served classification and retitle the fixture's web_defensive marker section to a non-lexicon title (e.g. "Cold Open" — its current title would classify after the flip; expected_skip stays null), amending its it() description in skipSections.test.ts to match — landed as one commit so the two-sided fixture stays green on both halves (SPA classifies what the server now serves).
  verify: (cd web && npx vitest run src/lib/skipSections.test.ts) || exit 1; go test ./internal/stream/ -run TestSectionsGolden -count=1 || exit 1

## 6 - Watched floor

- [ ] 6.1 AC-9 (severable): cmd/mellifera/watched.go gains an unexported marker credits reader beside creditsStartSeconds (usable start, end > start, earliest start among doc markers segments with kind credits) folded into episodeWatched AFTER the chapter attempt — chapter facts keep explicit priority — with watched_test.go cases: marker-only credits floors watched below the 90% point, a chapter-kind credits section outranks a detected segment, and neither present keeps the conservative answer.
  verify: go test ./cmd/mellifera/ -run TestWatchedSemantics -count=1 || exit 1

## 7 - Ship readiness

- [ ] 7.1 Regenerate web/dist from the final SPA source so the embedded bundle carries the marker flip (npm build = tsc + vite), and spot-check OFF-inertia by re-running the knob-off test — the full suite runs at GATE 2, never here.
  verify: (cd web && npm run build) || exit 1; test -f internal/web/dist/index.html || exit 1; go test ./cmd/mellifera/ -run 'TestSegmentsKnobOffRegistersNothing' -count=1 || exit 1
