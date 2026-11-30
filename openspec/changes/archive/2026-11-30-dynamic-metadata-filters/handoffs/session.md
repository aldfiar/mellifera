# Session handoff — dynamic-metadata-filters

Written at apply start, 2026-11-29.

## GATE 1 approved

Proposal approved by the human with all six surveyor recommendations folded as
pre-register amendments (Q1 break-stays-3 wording; Q2 AC-3 additive-members
rewording; Q3 served-wire byte-match assertion in 7.1; Q4 TV request-line pin
in 6.1; Q5 six want-4 tests named in 3.2 with eight-branch -run; Q6 FacetDto
`param: String = ""` + Fixtures.kt facetsBody() params) plus R1 (SeedV3, the
surveyor's own sixth want-4 test) folded after the RESIDUAL sweep.
PQ-1 ruled: unknown filter_fields key REJECTS at decode. Confirmation sweep
verdict: CLEAN. `openspec validate --strict` green post-amendment.

Registered: 7 groups / 10 tasks (9 authored + built-in git-check). Worktree
attached in the header. Baselines disclosed at GATE 1: go suite green, web
vitest 728/728 green, android NOT baselined (gradle; task 6.1's duty covers
its own suites; the touched android fixture-consumer suites
BodyEpochTest/RefreshTest/EpisodesTest/PhotoFlowTest/RailLawTest get their
coverage at GATE 2's full gradle run).

## Apply progress (updated after the group-4 batch, 2026-11-29)

8/12 green: 1.1, 2.1, 3.1 (+ amended re-run), 3.2, 3.3, 4.1, 4.2, 4.3.
Two apply-phase amendments were folded through the planner and re-registered:
- Amendment #1 (Option A): canonical-param exemption to the reserved-param
  law — 3.2's HALT resolution; 3.1 re-run green under the amended contract.
- Amendments #2/#3 (new tasks, no receipted edits): 3.3 (seventh want-4 flip
  in registry_test.go) and 4.3 (stale api-side facts expectation in
  metadata_test.go) — both blast-radius items masked by scoped duties.

For GATE 2 awareness: TestHomeRoute/serial_row_composition_honest_duration
(internal/api) is a PRE-EXISTING ~1-in-3 full-package flake, passes in
isolation, unrelated to this change — disclosed, not fixed here.

## GATE 2 verdict + close (2026-11-29/30)

GATE 2 first pass: FAIL — Pending Fixes (two change-level items: a stale itest
expectation in qa_media_data_joint_test.go, and diff-introduced delivery
vocabulary in ~52 comment lines). Fixed via sanctioned new tasks 7.3 + 8.1
(no receipted task edited), full go suite re-run green (rc 0), reviewer
RE-GATE: **APPROVED** — 14/14 authored tasks PASS, itest independently
re-confirmed idle (564s), web 729/729, android 306/0/0. Human archive
approval given 2026-11-30. Residuals recorded: pre-existing untouched-line
delivery vocabulary repo-wide → /audit lane; doc.go INV4 → docs pass; P3
subtest-name nit; api flake never observed (idle green ×2).

Board: 1.1, 2.1, 3.1(+amend), 3.2, 3.3, 4.1, 4.2, 4.3, 5.1, 6.1, 7.1,
7.2, 7.3, 8.1 — all green. Close sequence starting: git-check → archive →
docs pass → close-out → COMMIT #1 → clean → merge-back dry-run.

State lives on disk: `wf pipeline status dynamic-metadata-filters`,
`.tmp/dynamic-metadata-filters/`, the change folder. Evidence beats this
record — receipts win over anything written here.
