# Review — fix-hourly-repack-churn

GATE 2 record. Three review rounds; final verdict PASS on all axes.

## Round 1 (HEAD bc18ee3) — PENDING FIXES

The reviewer re-ran every duty green, then ran the FULL SUITE (the gate law): 4 joint itests red at HEAD, proven base-green via git-archive export (`TestBrokenBuildRepackSweep`, `TestPackManifestAudioJoint`, `TestPlaybackCapabilityGateJoint`, `TestStreamsJoint`) — the internal/itest harness mirrors production wiring and still dispatched absorbing seams where main.go dispatches forced. Also: 4 stale seam-identity comments, 1 gofmt violation, no unit-level forced-seam proof. → routed tasks 1.4 (itest mirror) + 1.5 (comments/gofmt/unit proof). Round-1 closure confirmed in round 2, plus a fifth joint (reheal_eviction_joint_test.go) with the same signature, fixed identically — scope addition ACCEPTED.

## Round 2 (HEAD 2d5efec) — PENDING FIXES

1.5 PASS. 1.4's duty re-run went RED solo-reproduced: intermittent {Pending:1,InFlight:0,Done:0,Failed:0}. Static localization proven a REAL production bug: statPending increments on lane send (streams.go:47, queue.go:295) but decremented only after the lease acquire (streams.go:134, queue.go:722) — a dispatch dropped on the held-lease early return leaks +1 permanently, corrupting operator-facing Stats. → routed task 1.6. Diagnosis (30+ -race iterations clean): a Start-derived METADATA task contends with the forced repack's per-item lease; counter theory held.

## Round 3 (HEAD 29079df) — PASS

- 1.6 satisfies every clause: decrement at the drop in BOTH drivers; six invariant texts state the drop law; TestLeaseDropBalancesPending pins both drivers + zero-seam (bug-catch gate verified: reverting the decrement flips it red); eviction mirror line swapped. Counter lifecycle provably closed — the intermittent signature is structurally impossible.
- Full suite: rc 0, 29 packages ok on the gate re-run. One disclosed, diagnosed, delta-unrelated flake in run 1: TestQueue_DrainToReady (internal/enrich/queue_test.go:258 — untouched by the branch since 3c3fd27, 2026-11-28) reads Stats immediately after store-visible status while statDone.Add(1) sits ~16 lines later; descheduling window under 28-parallel-package load. Passed 3/3 solo + the full re-run. Recommended fix shape (implementer's job, not this gate): poll Stats.Done with eventual consistency, or move the increment adjacent to persistRow's visibility.
- Status: 7 tasks, 21 receipts, green 7/7, rc 0, cmd-match intact.

## P3 flags (non-blocking, for the audit sweep)

- scaffold commit swept a machine-page regen (regen rewrites at docs close) — process noise
- repro-test comments carry delivery-provenance narration — trim when next touched, or /audit
- orchestrator/doc.go:14 seam-family imprecision (pack-on-play rides EnqueuePackUrgentRepack now)
- internal/enrich at the 12-export WARN band (pre-existing; the +2 are methods, budget count unmoved)
- nextScanState's soft warning implemented but not directly asserted by the repro (the flip is)
- stack-check inert in this workspace (no .tmp/.project_context.json anywhere — legs run manually; /analyze restores)
- workStreams drop-law phrasing imprecise by the nil-PackItem guard (streams.go:133-135) — unreachable in the wired binary; cure: tighten phrasing or make enqueueStreamsTask refuse on a nil seam (honest backpressure)
- TestQueue_DrainToReady + TestPackManifestAudioJoint concurrent-load flake family (assertion-window; fix shapes recorded above / in round-3 report)

## Human archive approval

APPROVED — 2026-12-10, via structured question ("Approve archive + close"), after the round-3 PASS presentation. This line is the register-input record for the close.
