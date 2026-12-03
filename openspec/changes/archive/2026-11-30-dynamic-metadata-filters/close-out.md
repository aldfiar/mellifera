# Close-out — dynamic-metadata-filters

Archived 2026-11-30. Branch `feature/dynamic-metadata-filters` (worktree
isolation, base f67645d). Feature commit carries the full implementation;
docs pass commit a6a51cb (doc.go INV4, machine page regen, operator-runbook
filter_fields bullet, backlog phase-2 seeds, library-facets Purpose identity
line, dist regen + openapi regen).

## What shipped

Plugins' parsed metadata becomes UI facet filters generically: the resolver
facts group (additive `metadata.facts`, first fact-carrying namespace wins
WHOLE, description plays no role — the adult unlock); `studio` joins the
convention vocabulary; module-level `filter_fields` declarations with the
implicit-trio default (absent = today's bytes); typed counting reading the
ONE resolver walk per pinned block (trio→about, cast→cast names, facts→
scalars; genres about-first with a facts floor); additive `param` per facet
on the wire; vocabulary-driven filter params on /series + /items with the
`status` pin intact; SPA + TV chip lanes driven by served params (retiring
the live TV key-vs-param mismatch); serial seed explicit trio at schema v5
with the v4→v5 promotion. AC-1..AC-8 all hold; the AC-5 joint runs over real
instances (70s itest, no mocks).

## Final receipts (15/15 green, incl. git-check)

1.1 naming facts group · 2.1 browse typed counting + FacetKeys · 3.1 decode
law (amended: canonical-param exemption) · 3.2 serial seed v5 · 3.3 seventh
want-4 flip · 4.1 serve side · 4.2 filter side · 4.3 stale api facts flip ·
5.1 SPA served-param lane (vitest 729/729) · 6.1 TV served-param lane
(gradle 306/0/0) · 7.1 AC-5 joint (@wf-qa, real instances) · 7.2 AC-1
fixture hygiene · 7.3 stale itest facts flip (GATE-2 fix) · 8.1 comment
hygiene (GATE-2 fix, ~104 blocks / 19 files) · git-check.

## Loop history (the record of what the loop caught)

- GATE 1: surveyor audit (51-node graph) raised 6 questions, all adopted;
  R1 residual folded (the surveyor's own sixth want-4 test). PQ-1 ruled:
  unknown filter_fields key rejects at decode.
- Apply: 3.2 HALTED on the reserved-param vs seed-trio contradiction →
  amendment #1 (canonical-param exemption, Option A — the only reading
  satisfying both approved lines). Riders surfaced by applies and routed as
  new tasks, never edit-arounds: 3.3 (registry_test.go want-4), 4.3
  (metadata_test.go stale facts expectation), 7.2 (javinizer fixture
  literals vs the AC-1 grep leg).
- GATE 2 first pass FAIL → 7.3 (qa_media_data_joint_test.go facts-member
  flip) + 8.1 (delivery-vocabulary comment pass) → full go suite rc 0 →
  re-gate APPROVED. Human archive approval 2026-11-30.

## Residuals / seeds

- Pre-existing untouched-line delivery vocabulary repo-wide → /audit lane.
- Phase-2: range filters (aired_on activation, advisory.* dot-path), Branch B
  census discovery on A's substrate, cast top-N / search-within-facet,
  RFC3339 same-second watermark edge (pre-existing posture). Seeded in
  docs/backlog.md.
- Operator PUT (deploy-order step 2): declares [cast→cast, studio→studio,
  genres→genre] on the adult module — see docs/operator-runbook.md §4.
- Disclosed pre-existing flake: internal/api TestHomeRoute/
  serial_row_composition_honest_duration (~1-in-3 full-package, isolation
  green; never observed at either gate run).
- P3: no_carrier_serves_nothing subtest name predates its new wants (comment
  carries the law).
