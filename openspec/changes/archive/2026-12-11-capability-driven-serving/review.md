# Review — capability-driven-serving

GATE 2 record. Two review rounds; final verdict PASS on all axes.

## Round 1 (HEAD c98e61f) — PENDING FIXES

All 15 receipts re-run green; FULL SUITE rc 0 (34 packages, internal/itest 497s) + -race on enrich/itest clean; surveyor's Q1-Q5 resolutions verified implemented; export budget exactly 9; orphan check clean. Four findings:

- **F1 (spec, decision)** — the delta promised a transcode-aware descriptor projection; the implementation followed the converged design (knob rides cmd closures) — the scenario text overreached. HUMAN DECISION (structured question): **amend delta text** — the projection judges by the opt-in knob; the ratchet's "a pack can land" is enqueue behavior at the descriptor GET, never a preparing value.
- **F2 (spec, on-device defect, decision)** — the TV's numeric MediaCodec profile tokens ("2/1") can never fold-match the server's named ffprobe facts ("Main 10"→main10) → false vetoes kill the direct lane on profile-fact items; the joint masked it by sanitizing the profiles half. HUMAN DECISION: **TV drops profiles tokens** (under-declaration is the serializer's own documented safe direction; limits stay).
- **F3 (spec, small)** — the job-start line judged every job by PackGate(opt-in) → logged gate=codec_not_opted_in then published mode=transcode, the exact contradiction the observability scenario forbids.
- **F4 (standards, hard)** — 61 diff-introduced comment lines cited delivery ids (some pointing at nothing — enrich's "D-2"/"D-10" cite no existing design).

P3s carried: reasonTranscodeOff (accepted judgment call — the build-time re-judge needs it); the double-enqueue descriptor GET (lease-absorbed, harmless); mkvTenBit anchor drift (cosmetic). Apply-phase admissions judged SOUND: task 4.3 (collector audio rows — without it the cover law never fires on real hardware) and 6.2's qa_broken_build_sweep_test.go (same-class mirror the widening broke).

## Fix round (commit fcdf1d6 + delta amendments 0e548f6)

Planner amended the deltas per the decisions (F1's law stated verbatim in the requirement + scenario; F2's no-profile-tokens law in the android delta + 4.1's correction note; proposal/design consistency edits flagged to the human); tasks 7.1-7.3 authored + registered (register drift gate took the 2.1 prose amendment with --reason).

- **7.1** — capsTokens drops profiles emission (KDoc carries the fold-match why; limits stay); CapabilityTokensTest re-pinned (assertFalse contains "profiles="); the 6.3 joint re-pinned to the REAL serializer-shaped TV string + new leg (e): a Main-10 profile-fact item upgrades direct with zero pack dispatches.
- **7.2** — packGateVerdict = the single judge (transcode job → the knob alone; remux → PackGate verbatim); packGateRefusal consumes it behavior-identically; logPackJobGate = the closure's exact composition; logPackGate byte-untouched; TestPackGateLogRatchet pins all three deployment legs.
- **7.3** — 62 id-citing comment lines reworded across 19 files; kept-vs-dropped judged per archived design (kept cites verified: packaged-playback D-3/4/5/7, serial-watch-flow D-2, pack-manifest-audio D7, scan AC-6); zero capability-driven-serving cites remain in any .go file.

## Round 2 (HEAD fcdf1d6) — PASS

All four findings CLOSED with proof (F2's false-veto path structurally dead; F3 impossible by construction — one judge feeds both the refusal and the log; F1's delta states the shipped law, no unimplemented scenario; F4 census zero). FULL SUITE rc 0 (29 packages, internal/itest 521s). 18/18 receipts cmd-match intact. integration.md edges re-grounded, no unwaived unimplemented edge. 7.3's two judgment calls judged acceptable (Fatalf strings test-output-only; kept cites spot-checked real). P3 notes: reasonTranscodeOff consistent by construction (one string, one judge); double-enqueue note; anchor drift cosmetic.

## Human archive approval

APPROVED — 2026-12-11, via structured question ("Approve archive + close"), after the round-2 PASS presentation. This line is the register-input record for the close.
