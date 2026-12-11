# Handoff: session (capability-driven-serving)

GATE 1 approved 2026-12-10 via structured question ("Approve — register + apply"): the 13-task proposal (6 groups, surveyor questions Q1–Q5 resolved and recorded in integration.md, knob ships off, baseline green on the stacked tree f9a1f36).

Pipeline registered: 6 groups, 14 tasks (13 authored + git-check). Dispatch order = group order 1→6; internal/stream tasks serialized (1.1 → 1.2 → 5.1 → 2.1); android serialized (4.1 → 4.2); 6.x after their dependencies.

Stacking note: this branch carries the churn fix (f9a1f36, PR #48 open upstream) — merge PR #48 first, then this PR merges cleanly on top.
