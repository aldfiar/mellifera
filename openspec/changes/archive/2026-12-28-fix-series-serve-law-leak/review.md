# GATE 2 Review — fix-series-serve-law-leak (2026-12-28, @wf-reviewer)

Branch `feature/fix-series-serve-law-leak` @ 7b9862c (pushed, tree clean),
worktree `/Users/aldfiar/projects/go/mellifera.worktrees/fix-series-serve-law-leak`,
base = main @ c16a843. Lane strict, 4 tasks + git-check, 5/5 green.

## Fresh verify re-runs (`wf pipeline verify ... --by wf-reviewer`)

| Task | rc | Duration | Duty legs |
|---|---|---|---|
| 1.1 | 1 → 1 → **0** | 20833 ms (green run) | `internal/itest` TestSeriesServeLawJoint ok 10.425s; `internal/api` ok 8.471s |
| 1.2 | **0** | 10228 ms | Collection.test.tsx vitest 70/70; `tsc --noEmit && vite build` clean; `internal/web/dist/index.html` present |
| 1.3 | **0** | 8260 ms | `cmd/mellifera` ok 5.899s |
| 1.4 | **0** | 33 ms | INFO-line grep + `Swept int` grep + gofmt clean |
| git-check | **0** | 94 ms | tree clean (untracked included), upstream in sync |

`wf pipeline status fix-series-serve-law-leak` → **green: 5/5**, rc 0 (cmd-match
rule satisfied — every task's latest receipt carries its current `duty.verify`).

Note on the two 1.1 reds before the green: both died on `internal/api` ART
tests (`TestArtWalkSkipGolden`, then `TestArtworkThumbFloor` — a different
victim each run) with the identical `TempDir RemoveAll cleanup: directory not
empty` signature, racing the art module's background-acquire goroutines.
Pre-existing flake, not this change: art code and art tests are byte-identical
on main; both trees pass 15/15 isolated and 3/3 full-package when not under
subprocess churn (see Findings F1).

## Spec axis — per-task verdicts (all evidence at 7b9862c)

### 1.1 — PASS

Every named deliverable landed:

- **Joint itest** `internal/itest/qa_series_serve_law_joint_test.go:136`
  `TestSeriesServeLawJoint` — real cmd/mellifera subprocess + six plugins
  (qa_serial_e2e harness), hermetic shikimori stub, scanLibrary ×2 with the
  clean drain tombstoning the deleted-on-disk directory, then the FOUR legs:
  default listing omits (`:209`, RED-by-design comment in the failure text),
  `?status=deleted` audit lane serves (`:218`, with a per-row `deleted` status
  assert), detail route 404 `not_found` canonical code (`:248`), search omits
  the hit with the live hit kept (`:258`/`:265` — row-scoped, not a corpus
  collapse). Bounded index-warm wait before the deletion so the search leg
  proves the serve drop, not a never-built index.
- **listSeries** (`internal/api/handlers.go:1399`): `status` read as the row
  lifecycle filter and passed to `QuerySeries` (`:1405`, `:1413`); when empty,
  caller-side drop of `statusDeleted` rows — the allFilteredItems idiom
  (`:1417`-`:1425`); non-empty = exact-match passthrough, never dropped.
  `delete(facets, "status")` (`:1410`) — the listItems idiom — so facet-status
  cannot ride /series. Store `QuerySeries` semantics untouched (store/series.go
  absent from the diff).
- **Doc/@Param flip**: listSeries doc comment now carries the law text
  ("empty = active series only… 'deleted' audits tombstoned rows",
  handlers.go:1375-1382) and the `@Param status` line flipped from facet law
  to the lifecycle law (`:1391`); the /items minus-status comment's
  "facet-status composes on /series only" sentence flipped to both-grids
  (`:1022`-`:1026`).
- **getSeries** (`:1547`-`:1551`): `sr.Status == statusDeleted` answers 404
  `not_found` with the unknown-id body VERBATIM (identical string at the
  ErrNoRows branch `:1539`) — hidden ≡ deleted.
- **searchSeriesRows** (`internal/api/search.go:179`-`:181`): the tombstoned
  row drops silently beside the ErrNoRows continue. **searchItemRows**
  (`:204`-`:206`): the symmetric one-line drop (surveyor Q3 folded).
- **facets_test.go** subtest rewritten to `kind_conjunct_and_status_shed`
  (`facets_test.go:543`): the recorder's FacetIDs call carries NO status; the
  exact-match passthrough asserts moved to the tombstone pins (surveyor Q1
  cured; the file is named in 1.1's contract).
- **Pins** (`internal/api/tombstone_serve_test.go`): 
  `TestListSeriesExcludesDeletedByDefault` (default drop + audit lane),
  `TestGetSeriesDeletedAnswersNotFound` (404 with code identity against a
  never-seen id), `TestSearchDropsDeletedSeries` — BOTH search drops directly:
  `BrowseSearch` is stubbed to return the dead ids, so the row-loader drop is
  exercised without the index law (surveyor Q4's exact requirement; the item
  pin rides the same family).
- **@qa reality**: `tests/internal/itest/qa_series_serve_law_joint_test.go::TestSeriesServeLawJoint`
  exists and covers the joint end to end (the duty ran it green).

### 1.2 — PASS

- `/series` mount gains `exclude={["status"]}` (`Collection.tsx:1720`); both
  exclusion comments grow to both-grids (`:1096`-`:1100`, `:1690`); the
  FacetChips wiring comment cured (`FacetChips.tsx:21`-`:23`, comment-only —
  it would otherwise state a falsehood post-flip).
- **First mount-level pin** (`Collection.test.tsx:941`): a decoy SERVED status
  facet rides the facets seam; genre/kind chips render, the status group and
  any `deleted` button are absent — pins the /series WIRING, beyond the
  component-level FacetChips law (surveyor Q7 rewording present in the task).
- **Dist regen**: bundle `index-Cpdw2GpV.js` committed; my fresh `npm run
  build` produced the identical bundle name and git-check stayed green after
  the rebuild — the embedded dist byte-matches the SPA source.

### 1.3 — PASS

- enrichPreview series accounting skips the `"deleted"` literal
  (`cmd/mellifera/main.go:1371`-`:1377`, the cmd idiom — surveyor Q6 rewording
  present); sweepFrontier skips on the same literal
  (`cmd/mellifera/playback.go:486`-`:491`).
- **GUARDS intact**: store `QuerySeries` semantics untouched;
  `internal/scan/run.go`'s unfiltered sweep read unchanged (only the Swept
  field + increments added there — see 1.4).
- **Pins** (`cmd/mellifera/series_derive_skip_test.go`):
  `TestEnrichPreviewSkipsDeletedSeries` — identical documents on live+dead
  rows, `pv.Matches == 1` exactly (any leak doubles);
  `TestSweepFrontierSkipsDeletedSeries` — identically packable episodes, the
  recorder sees exactly `itm_live` (any leak enqueues `itm_gone`).

### 1.4 — PASS

- `scan.Result.Swept int` (`internal/scan/run.go:52`-`:55`) with a WHY doc;
  incremented ONLY on the successful tombstone put in sweepSeries (`:243`)
  and sweepItems (`:300`) — soft-failed rows warn, never sweep.
- Watcher `Scan` closure logs ONE INFO line on SUCCESS before returning
  (`cmd/mellifera/main.go:793`-`:799`, discovered/persisted/swept); the
  WARN-on-failure law untouched.
- Swept does NOT reach the wire — the api scan response maps
  Discovered/Persisted explicitly (`handlers.go:974`-`:975`), re-grounding the
  surveyor's census post-change.
- gofmt clean across all nine touched Go files (checked beyond the duty's
  two).

### git-check — PASS

Tree clean, branch pushed, upstream in sync — proven again AFTER my fresh
dist rebuild.

## Spec deltas vs landed code

- `serial-library`: the tombstone law text (default drop + audit lane, detail
  404, search silent drop, derivation live-only, store/sweep guarded) matches
  the landed behavior site-for-site; the episodes-route 200-empty law is
  DOCUMENTED in the delta (surveyor Q5's recommended answer, second option —
  delta lines 27-30).
- `library-facets`: "neither listing takes a facet-`status` param" matches the
  two `delete(facets, "status")` legs; the canonical-param reservation +
  aggregate counting retained (the SPA decoy pin proves the chip retires while
  the facet still serves).

## Surveyor re-check (integration.md + handoff — all seven questions)

1. **Q1** facets_test.go — folded into 1.1's contract; subtest rewritten, no
   status on the recorder call. VERIFIED.
2. **Q2** TV degradation — operator-accepted deferral recorded in
   proposal.md:47-55 with BOTH fix sites named for the next TV APK release
   (`BrowseScreen.kt:981` render-side chip filter + `BrowseFlow.kt:478`
   facetSelection build). Waiver honored; noted that the proposal's
   BrowseScreen citation is the correct one — the surveyor's own BrowseFlow:981
   citation was the slip.
3. **Q3** searchItemRows — folded (symmetric drop + pin). VERIFIED.
4. **Q4** direct searchSeriesRows pin — folded (stubbed-index family). VERIFIED.
5. **Q5** episodes route — spec sentence added. VERIFIED.
6. **Q6** cmd-side `"deleted"` literal — reworded + landed as the literal.
   VERIFIED.
7. **Q7** first-mount-level pin — reworded. VERIFIED.

Orphan check: the diff removes/renames no symbols (the only deletions are a
`@Param` doc line and a test subtest rename, both test/doc-local). The one new
exported surface, `Result.Swept`, is additive and zero-value-sound (zero-value
consumer `scanflight.go` unaffected; wire consumers map explicitly — census
re-ground above). No wired node orphaned.

## Standards axis

- Code shape: caller-side drops mirror the shipped allFilteredItems idiom —
  no new abstractions, deep-module seams preserved, pure-delegation handlers
  kept. WHY-only comments throughout the new code (serve-law and idiom
  rationale, no WHAT narration).
- F1 (FLAG, judgement call, pre-existing — NOT this change): `internal/api`
  art tests flake under machine churn — `TestArtWalkSkipGolden` /
  `TestArtworkThumbFloor` die in `t.TempDir` RemoveAll cleanup racing the art
  module's background-acquire goroutines (`directory not empty`; disk I/O
  1802 WARNs at the same second). Evidence: two different victims in my two
  red duty runs; 15/15 isolated + 3/3 full-package green on BOTH trees when
  idle; art source and tests byte-identical on main @ c16a843. Route to a
  /audit or fix satellite (test-isolation cure: quiesce or join the
  background-acquire goroutines before the test returns); it must not block
  this gate.
- F2 (judgement call, resolved): the new itest header carries
  "fix-series-serve-law-leak task 1.1" — delivery vocabulary. The baseline
  (code-quality §Comment) calls that a violation, but the internal/itest qa
  fixtures' documented convention carries feature+task provenance in headers
  verbatim (`qa_tombstone_adoption_joint_test.go` "tombstone-lifecycle task
  2.4", `qa_serial_e2e_test.go` "serials-library box 5.1",
  `pack_manifest_audio_joint_test.go`, `tv_unblock_joint_test.go`) — the
  convention overrides the baseline. No action.

## Gate line

Per-task: 1.1 PASS · 1.2 PASS · 1.3 PASS · 1.4 PASS · git-check PASS.
Spec axis: landed shape == approved shape (GATE-1 fold included), all seven
surveyor questions resolved. Standards axis: two judgement calls, zero hard
violations. Status: 5/5 green, cmd-match intact.

**APPROVED — 2026-12-28, @wf-reviewer (GATE 2).** Proceed to human archive
approval, then close (archive → docs → close-out → COMMIT #1 → clean).
