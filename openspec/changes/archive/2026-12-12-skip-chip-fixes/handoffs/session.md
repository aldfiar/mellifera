# Session handoff — skip-chip-fixes

GATE 1 approved: the proposal (5 client-side law fixes — TV marker parity, chip persistence,
landing re-assert, pre-roll window, TV OK routing) with ALL FIVE surveyor questions folded as
pre-register amendments (beat hoist to skipSections.ts, range-armed guard, projection pin named,
completedWrite duty rider, adjacency pin). Confirmation sweep frontier: EMPTY (integration.md §5
is the authoritative resolution record). Registered: 3 groups, 9 tasks (8 authored + git-check).

Baselines (this worktree @ f571462): go suite rc 0 (30 pkgs, -timeout 30m), vitest 750/750,
android testDebugUnitTest green (run with ANDROID_HOME=$HOME/Library/Android/sdk).

Dispatch discipline: DAG per group order — 1.1 before 1.2/1.3 (hoist importers); group 2 STRICTLY
SERIAL (2.1 → 2.2 → 2.3 → 2.4 — PlayerScreen.kt carries three tasks, same-file edits race);
3.1 dist regen last. 1.x ∥ 2.x safe (disjoint file sets). Wave 1 = [1.1, 2.1].

Next: launch task 1.1 (@wf-coder) and task 2.1 (@wf-coder).
