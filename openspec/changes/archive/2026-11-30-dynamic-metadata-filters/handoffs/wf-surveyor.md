# Handoff — wf-surveyor → wf-reviewer (dynamic-metadata-filters)

Written 2026-11-29 @ worktree HEAD 4efae17 (source = main f67645d). Map
CURRENCY: CURRENT; Go/Kotlin/TS grounded by live-source grep (map backend is
python-graph only — backend-honest). Full record:
`openspec/changes/dynamic-metadata-filters/integration.md` (the graph with
51 nodes / 45 edges, per-check verdicts, evidence file:line everywhere).

## Audit summary

- **Wiring coverage: PASS.** All eight design Interfaces have producer +
  consumer tasks; the tasks.md group order is a true DAG (no task consumes
  an artifact a later task produces); zero orphan nodes — every planned-new
  symbol (`facts` member, `browse.Deps.FacetKeys`, `Module.FilterFields`/
  `FilterField`, `upgradeSerialConfigV5SQL`, `api.Deps.FacetParams`,
  the itest joint) carries a wiring edge into the live system implemented
  by a named task.
- **Blast radius: design's claim VERIFIED COMPLETE** for both Deps signature
  changes — every `LibraryFacets`/`FacetIDs` consumer lives in the files the
  design names (grep-exhaustive: router.go:115,119; facets.go:74,88,130,134;
  main.go:663,679; browse_wiring.go:67,92,219; facets_test.go;
  browse_wiring_test.go:148-403; browse_scale_joint_test.go:588). itest
  builds api.Deps in ~9 files but sets neither closure — no compile break.
  Web facet-type consumers are exactly the five files task 5.1 names.
- **QA seams: MOSTLY COVERED** — AC-2 (trio), AC-5 (7.1 joint, qa:-annotated),
  AC-6, AC-7, AC-8, decode refusals all have named tests; the verify duties
  name existing tests correctly (TestAboutBlockCarrier,
  TestParseModule_MetadataSources, TestFacetsRoute, TestFacetFilterParams,
  TestFacetsMatchAboutResolver all confirmed to exist). Four seams are
  partial or carry un-named riders — the six questions below.
- **Nothing blocks GATE 1 structurally.** Q5 and Q6 are predicted
  guaranteed-red receipts (register grammar / full-suite gate) — I recommend
  folding their one-line amendments into the tasks BEFORE register; the
  human decides.

## Open questions (each with a recommended answer in integration.md §5)

1. **Q1** — design/tasks 1.1 say the resolver's all-groups early break
   "widens 3→4", but about/episode are mutually exclusive per document
   (metadata.go:59-74): max reachable groups is 3, so `== 4` is dead code
   and every walk scans the whole chain. Recommend: keep the constant at 3.
2. **Q2** — AC-3's parenthetical "the only serial surface change is the
   additive facts metadata member" contradicts the plan's own additive
   `param` on every /facets facet object (serial libraries included).
   Recommend: reword to "additive members" (facts + param).
3. **Q3** — the library-facets served-wire byte-match scenario (spec.md:63-71,
   facet values vs a document's SERVED metadata) has no named test at that
   grain. Recommend: one assertion in 7.1 (both surfaces are already live
   there).
4. **Q4** — the TV param-mapping joint should drive the flow path (served
   FacetDto.param → flow.toggleFacet → the /series request-line assertion,
   CollectionsWireJointTest.kt:347-360 idiom) so both sides of D7's
   key-vs-param defect fix are pinned, not just the wire shape.
5. **Q5 (highest action value)** — task 3.2's v4→v5 seed bump reds FIVE
   existing tests that assert schema_version 4: TestSerialModuleSeedV2
   (:62,:120), TestSerialModuleV1Upgrade (:167,:181), TestSerialModuleV2Upgrade
   (:265,:281), TestSerialModuleV3Upgrade (:320+), TestSerialModuleSeedV4
   (:398) — all in internal/module/registry_serial_v2_test.go. 3.2's
   contract and verify duty name neither the edits nor the tests; register
   grammar (duty must match every edited test by name) and the GATE 2 full
   suite will both trip. Recommend: amend 3.2 to name the five updates and
   add them to its -run pattern.
6. **Q6** — task 6.1 misses android riders: FacetDto.param needs a default
   value (BodyEpochTest.kt:229 constructs FacetDto directly — without a
   default the whole android test source set fails to compile), and
   fixtures.kt facetsBody() (:105-107) serves blank-param facets, which
   under the blank-param absence law renders no chips for its four consumers
   (RefreshTest, EpisodesTest, PhotoFlowTest, RailLawTest). Recommend: amend
   6.1 — `param: String = ""` on the DTO + param-carrying fixture, naming
   the touched test files.

Also carried: PQ-1 (unknown declared key rejects at decode) is consistent
across proposal/design/tasks/deltas — GATE 1 may override the default, no
surface contradiction found.

## Waiver list (what I could NOT check — full detail integration.md §6)

- Go/Kotlin/TS grounding is live-source grep, not an indexed caller graph
  (map backend python-graph only); sweeps were exhaustive over internal/,
  cmd/, web/src, android/src for the touched symbols.
- Runtime AC-5 convergence and the RFC3339 watermark edge: pre-existing
  postures accepted from the design's citations, not re-probed live.
- The operator-held adult module config lives in the alatoic DB — the
  operator PUT's shape is artifact-sourced, unreadable here.
- Register-time grammar enforcement not observed (register follows GATE 1);
  the Q5 trap is predicted from the grammar law, not a refusing register.
- Android fixture-consumer break set is stated conservatively (which of the
  four tests assert rendered chips vs state was not enumerated test-by-test).

**Belief boundaries for the reviewer's re-check**: my graph is belief until
you re-ground it; the change folder artifacts and the live source win over
this record. The verdicts most worth re-deriving independently: the Q5 test
list (count the `!= 4` assertions yourself) and the Q6 compile-risk claim
(one grep for `FacetDto(` in android/src/test).

## GATE 1 disposition + confirmation sweep (2026-11-29)

All six recommendations ADOPTED as pre-register amendments; PQ-1 CONFIRMED
(reject at decode). Sweep verified in place: tasks.md 1.1 (break stays 3) +
design.md §facts-group contract, proposal.md AC-3 (additive members), 7.1
(served-wire byte-match), 6.1 (request-line pin; `param: String = ""`;
Fixtures.kt + five rider tests named), 3.2 (five tests named, -run widened
to seven family members); `openspec validate --strict` rc 0 re-run.

**CORRECTION + RESIDUAL (one)**: the original Q5 list was five, but the
serial seed/upgrade family carries SIX want-4 tests — my audit mis-attributed
`TestSerialModuleSeedV3`'s assertions (registry_serial_v2_test.go:265-266,
:281) to V2Upgrade (whose own want-4 is :320) and dropped it. SeedV3 (fresh
install, :257) is named in neither the amended 3.2 prose nor the widened
-run pattern — after the bump it reds the full suite as an unnamed edit.
Recommended: add it to 3.2's named-edits sentence + -run pattern (eight
branches). Full record: integration.md §5 Q5 + §7 (rulings + R1).

**SECOND CORRECTION (record-only, no new sweep — 2026-11-29): the want-4
flip count is SEVEN, not six.** A seventh assertion existed in a file my
sweep did not cover: `TestSerialModuleSeed` in
internal/module/registry_test.go:496-498 (want schema_version=4) — verified
on disk. It surfaced empirically as task 3.2's package-run red at apply,
and is handled the sanctioned way: NEW task 3.3 (tasks.md:21-22) flips
exactly that one test, with the anchored duty
`go test ./internal/module -run 'TestSerialModuleSeed$'` (the `$` keeps it
from over-matching the SeedV* branches 3.2 already carries); the register
re-ran at 11 tasks (10 authored + the machine git-check) and a coder launch
applies it. **Source of the miss: file-scoped grounding** — the Q5/R1
family sweep covered registry_serial_v2_test.go only, never grep'd
registry_test.go for want-4 assertions; this is the known grep-grounding
limit already declared in the waiver list above (Go/Kotlin/TS grounding is
live-source grep, not an indexed caller graph). No further audit action.

**Reviewer's highest-value re-checks (superseding the earlier three)**:
(1) count SEVEN want-4 flips total — six in registry_serial_v2_test.go via
task 3.2 (SeedV2, V1Upgrade, SeedV3, V2Upgrade, SeedV4, V3Upgrade), one in
registry_test.go via task 3.3 (TestSerialModuleSeed); (2) 3.2's -run
carries the six serial_v2 names + the two new SeedV5/V4Upgrade branches,
and 3.3's anchored `TestSerialModuleSeed$` covers the seventh without
over-matching; (3) everything else swept clean, answers stand.
