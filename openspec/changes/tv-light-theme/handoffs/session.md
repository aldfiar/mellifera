# Handoff — session → apply runners (tv-light-theme)

Written 14 Dec at register time. Belief only — the change folder, receipts, and `wf pipeline status tv-light-theme` win.

## State

- GATE 1 APPROVED (14 Dec): proposal as presented, recommended defaults accepted, surveyor Q1 → AMEND adopted (task 1.1 re-authored per the surveyor's ruling; MelliferaDarkScheme pre-exists at base — the dark-only scheme pin compiles at 1.1's state; light-scheme identity legs ride 3.1's AppSmokeTest prose as authored). Amendment verified on disk; `openspec validate tv-light-theme --strict` rc 0.
- REGISTERED: 4 groups / 11 tasks (10 authored + built-in git-check), home `.tmp/tv-light-theme/` INSIDE this worktree (repo_root = worktree, branch = feature/tv-light-theme).
- Baseline disclosed: fresh-worktree android JVM unit suite green (28s).

## Facts every runner needs

- Worktree: /Users/aldfiar/projects/go/mellifera.worktrees/tv-light-theme (branch feature/tv-light-theme, base c16a843). Main tree is /Users/aldfiar/projects/go/mellifera — never write there.
- Resolved wf string: `bash /Users/aldfiar/.claude/bin/wf`. Openspec pin 1.14.0 (`npx --yes -p @fission-ai/openspec@1.14.0 openspec <verb>`, positional name form for validate).
- CHILD CWD: the harness pins subagent cwd to the MAIN tree; EnterWorktree refuses. Compensating controls (proven by the propose/amendment runs): every file Write uses the worktree's ABSOLUTE paths; every verb (gradle, wf, openspec, git) runs with an explicit `cd /Users/aldfiar/projects/go/mellifera.worktrees/tv-light-theme &&` prefix; after writing, confirm no byte landed in the main tree.
- Port source (read-only): parked worktree /Users/aldfiar/projects/go/mellifera.worktrees/dynamic-metadata-filters+tv-filter-theme-parity @ 04ca281 — the implemented theme; port per design.md's per-hunk rule (main carries skip-chip work the parked base lacks).
- Surveyor's handoff for GATE 2 re-check leads: openspec/changes/tv-light-theme/handoffs/wf-surveyor.md.

## Next

Task 1.1 (group 1, tokens) — the only ungreen task; dispatch order = group order. After it: 2.1 → 3.1 → 3.2 → 3.3 → 3.4 → 3.5 → 3.6 → 3.7 → 4.1 (operator-assisted device walk) → git-check.
