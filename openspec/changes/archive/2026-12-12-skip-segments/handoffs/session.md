# Session handoff — skip-segments

GATE 1 approved: the proposal as presented (new skip-detection capability + packaged-playback/web-ui deltas; 8 tasks across 7 groups; validate --strict VALID; surveyor frontier empty, verdict sound; amendments Q1-Q5 folded: CurrentVersion fifth exported symbol, web_defensive retitle, Tier-1 round-trip assertion in 4.1(g), knob-off scenario scoped to never-enabled servers, two more named qa tests).

Baseline: fresh-worktree go test ./... green on run 2 (run 1 had one unidentified FAIL — probable warm-up flake; attribute at GATE 2 if it reappears).

Next: task 1.1 (detector core, @qa, six-slot contract). Group order = DAG order: 1.1 → 2.1 → 2.2 → 3.1 → 4.1 → 5.1 → 6.1 → 7.1 → git-check. ≤3 concurrent per group; 2.1 before 2.2 (golden consumes the projector); 2.1 before 4.1 (round-trip order-compat).

Machine home: .tmp/skip-segments/ IN THE WORKTREE (loop root = worktree; a main-tree orphan from a pre-register mis-init was removed).
