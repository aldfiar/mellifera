# Integration Survey — fix-series-serve-law-leak (2026-12-28)

Surveyor audit of the PLANNED integration graph. Read-only: evidence cited
`file:line` from the live tree at c16a843 (map CURRENCY: CURRENT, backend
python-graph — the Go floor is regex/live-grep; zero Go defs in the map,
every node grounded live per code-search G1/G2/G6). The map's `index
surface` was verified Python-side only (see §Surface cross-check) — the
wf-debugger handoff's fault-site line cites were re-verified against source
and all held.

## The graph

### Nodes (planned new + touched)

| # | Node | Site (live) | Task | Grounding |
|---|---|---|---|---|
| N1 | `listSeries` (serve-law flip: status = row lifecycle filter, caller-side drop, facet parsing drops status, doc/@Param flip) | internal/api/handlers.go:1393 (doc 1374, `@Param status` 1390, QuerySeries "" at 1408, facet parse ~1415) | 1.1 | `grep listSeries handlers.go` |
| N2 | `getSeries` (404 not_found on tombstoned row) | internal/api/handlers.go:1513 (GetSeries read 1518, ErrNoRows 404 body 1522-1524) | 1.1 | grep |
| N3 | `searchSeriesRows` (tombstoned row drops beside ErrNoRows) | internal/api/search.go:166 (continue 173-175) | 1.1 | grep |
| N4 | `qa_series_serve_law_joint_test.go` `TestSeriesServeLawJoint` — NEW file (absent from disk — the trigger that fired this survey) | internal/itest/ | 1.1 | `ls internal/itest` — absent; harness helpers exist (integration_test.go:393 scanLibrary; qa_tombstone_adoption_joint_test.go:715/728/809 the pattern) |
| N5 | unit pins TestListSeriesExcludesDeletedByDefault / TestGetSeriesDeletedAnswersNotFound (mirrors of the item pins at tombstone_serve_test.go:42/:168) | internal/api/tombstone_serve_test.go | 1.1 | grep |
| N6 | serial-grid `FacetChips` mount gains `exclude={["status"]}` + comment grows | web/src/pages/collections/Collection.tsx:1716 (movies anchor 1156-1160, comment 1095-1100) | 1.2 | grep |
| N7 | Collection.test.tsx serial exclusion pin (NEW) | web/src/pages/collections/Collection.test.tsx | 1.2 | no mount-level exclusion pin exists today |
| N8 | dist regen | web build → internal/web/dist (vite.config.ts:25 outDir) | 1.2 | grep outDir |
| N9 | enrich-preview series accounting skips deleted | cmd/mellifera/main.go:1360-1364 (loop verified: no status filter today) | 1.3 | sed |
| N10 | `sweepFrontier` series loop skips deleted | cmd/mellifera/playback.go:460 (series loop at 480) | 1.3 | grep |
| N11 | cmd unit pins TestEnrichPreviewSkipsDeletedSeries / TestSweepFrontierSkipsDeletedSeries | cmd/mellifera (fixtures verified: segments_sweep_test.go, main_test.go) | 1.3 | grep |
| N12 | `scan.Result` gains `Swept int` | internal/scan/run.go:47-54 (struct verified) | 1.4 | grep |
| N13 | sweep increments | internal/scan/run.go:217 (sweepSeries) / :258 (sweepItems), invoked post-drain at run.go:177/180 | 1.4 | grep |
| N14 | watcher `Scan` closure logs ONE INFO on success | cmd/mellifera/main.go:789-793 (closure discards Result today; WARN-on-failure law untouched) | 1.4 | sed |
| N15 | `QuerySeries` store semantics — GUARDED, untouched | internal/store/series.go:129 (empty = ALL, non-empty = exact match — the plan's premise holds) | guard | sed |
| N16 | scan sweep's unfiltered series read — GUARDED, untouched (the tombstone writer) | internal/scan/run.go:220 | guard | grep |

### Edges (planned relations)

1. N1 → N15 (QuerySeries param flip: empty = default+drop, non-empty = passthrough)
2. N1 → facet parse (`delete(facets, "status")` — the listItems idiom at handlers.go:1025-1026)
3. N1 → allFilteredItems idiom (recs_ordering.go:209; const statusDeleted recs_ordering.go:194)
4. N2 → GetSeries 404 body (the canonical unknown-id body, handlers.go:1522-1524)
5. N3 → GetSeries read (drop beside the ErrNoRows continue)
6. N9 → QuerySeries (skip rows Status == deleted)
7. N10 → QuerySeries (skip rows; a tombstoned series contributes no orchestrator.Serial)
8. N13 → N12 (res.Swept++ per advanced row)
9. N14 → flight.run Result (log discovered/persisted/swept on success)
10. N4 → N1/N2/N3 + scanLibrary + POST /libraries/{id}/scan (four legs, real subprocess)
11. N5 → N1/N2 (unit pins)
12. N6 → FacetChips exclude prop (component law pinned at FacetChips.test.tsx:131/139)
13. N7 → N6 (mount-level pin)
14. N8 → //go:embed target (internal/web/dist/index.html)
15. N11 → N9/N10 (unit pins)
16. N15/N16 — negative edges: explicitly untouched, both verified lawful-as-is

### Consumers audited OUTSIDE the tasks (the wiring sweep)

Every empty-status `QuerySeries` caller in the tree (12 sites) classified:

| Site | Verdict |
|---|---|
| handlers.go:1408 listSeries | the leak — task 1.1 fixes |
| playback.go:480 sweepFrontier | task 1.3 fixes |
| main.go:1361 enrich-preview | task 1.3 fixes |
| scan/run.go:220 | guarded writer — correctly untouched |
| enrich/queue.go:590 `allSeries` | ALREADY post-filters to live ("never derived, never dispatched", queue.go:583-600) — task 1.3's preview-fix rationale (counts match the queue) HOLDS |
| browse_wiring.go:256/353/407/666 | ALREADY filter `deleted` (263/358/412/685) — /browse, /facets, /search index, /home corpus all lawful |
| browse_wiring.go:569 buildNamer | naming map only — harmless |
| art/settle.go:169 | intentionally ALL-rows (GC union law, settle.go:170-184) — correct to leave |
| api/home.go:245, handlers.go:1711 | artwork series-fallback closures — art plumbing, harmless |
| api/display.go:57 | namer whole-table read — harmless |
| api/source_admin.go:546/:863 | admin tooling (gate preview + title counts) — audit-lane analog, fine |

`GetSeries` callers (9): handlers.go:1518 (1.1 fixes), search.go:169 (1.1
fixes), handlers.go:1577 seriesEpisodes (**Q5**), main.go:1214
rowInLibrary (identity check, status-agnostic by design — fine),
art.go:425 / enrich_admin.go:317 / enrich queue.go:683 / enrich
search.go:358 / enrich reenrich.go:121 (admin + enrichment internals on
operator/derived ids — out of the serve-law's user-facing surfaces).

`FacetChips` mounts: exactly two (Collection.tsx:1156 movies — has
exclude; :1716 serial — task 1.2 adds it). No other SPA mounts.

TV app: `android/src/main/java/tv/mellifera/net/Api.kt:63` calls
`/api/v1/series` with `facetParams` verbatim "the params come from the
facets response, never from client-side names" (Api.kt:57-59);
BrowseFlow.kt:437 sends `facetSelection`; BrowseFlow.kt:981 renders a chip
for EVERY served facet whose param is non-empty
(`state.facets.filter { it.param.isNotEmpty() }`). **Q2.**

Web serial facets state: local `useState({})` (Collection.tsx:1696) — no
URL/localStorage restore path, so post-1.2 no route can put `status` into
the serial grid's query from the web.

Search hit ids: the cmd-built browse index (`a.searchHits`, search.go:87)
— its corpus walk filters deleted at BUILD (browse_wiring.go:685/:722), so
the N3 drop is the freshness backstop for the stale-index window. The item
hit group (`searchItemRows`, search.go:186-200) has NO status drop — **Q3**.

`scan.Result.Swept` blast census: constructors = run.go literal +
scanflight.go:72 zero-value (sound); consumers = api scan response maps
Discovered/Persisted EXPLICITLY (handlers.go:218-219, :974-975) so Swept
does not reach the wire; watcher closure discards today (N14 changes that).
No constructor or consumer breaks.

Facet-status rationale check (the plan's "dead facet-status queries"):
VERIFIED — the facet-status value is read from the resolved ABOUT block
(`facetScalar(about[key])`, browse_wiring.go:486-489 facetCarries), i.e.
document-derived plugin values, NOT the row lifecycle column. A status
chip's value would exact-match no row status → 200-empty grid. The
exclusion is justified; the wire-semantics flip is honestly declared in
the proposal's Impact.

## Coverage verdicts

**Wiring coverage: PASS with two findings.** No orphan nodes — every new
node carries an edge into the live system a task implements (N4 rides the
itest suite + its verify duty; N7/N8 ride the vitest suite + the embed
target). Two consumers of the flipped seams sit outside every task's
contract: facets_test.go's pinned facet-status conjunct on /series (**Q1**
— the verify duty itself goes red mid-apply) and the TV facet lane (**Q2**
— a live consumer renders the retired chip and degrades on server
deploy).

**qa seam coverage: PASS with two findings.** The joint (N4) is a genuine
Tier 1: real cmd/mellifera subprocess, the scanLibrary helper, POST scan
for the clean drain, the post-drain sweep tombstones (run.go:177/180),
four legs across the three Go read surfaces + the tombstone path, first
leg RED-by-design. The guard honesty in 1.3 is verified (N15/N16 untouched,
both lawful). Two seams ride thin: the searchSeriesRows drop has no direct
pin (**Q4** — the joint's search leg passes via the already-shipped index
law, so a revert of the drop would be invisible), and the episodes route's
tombstone edge is unpinned by both tasks and the spec delta (**Q5**). 1.4's
structural floor is honest (log emission has no behavior to test; the grep
duty pins the emission + the field + gofmt).

**Complexity / blast radius: PASS with one hidden-scope file.** Contracts
touch 6 source files + 4 test targets + dist — tight for the surface. The
one file whose behavior a task flips but no contract names is
internal/api/facets_test.go (**Q1**). The scan.Result addition is additive
and zero-value-sound (census above). The web status-retirement blast is
closed by construction on the SPA (local state, no restore path) but OPEN
on the TV (**Q2**).

## Surface cross-check (deliverable 4)

`bash ~/.claude/bin/wf index surface` ran clean (fingerprint matches the
map). The planner's claim is VERIFIED TRUE: the surface is Python-side
only — `.tmp/.dep_surface.json` distributions = {pillow 11.2.1},
`files_parsed: 2`, scope "imported". Consequence: the surface tool cannot
cross-check the proposal's GO/TS dependency assumptions at all — the
cross-check for this plan was performed through live grep grounding (the
consumer census above) instead of the surface. No task assumes a
dependency that any available surface contradicts. This is a tool-coverage
note, not a plan defect.

## Numbered questions (recommended answers attached — the operator decides)

**Q1 (P1 — blocks task 1.1's own verify).** internal/api/facets_test.go
`TestFacetFilterParams` subtest `kind_and_status_conjunct_and_resolved_verbatim`
(facets_test.go:537-551) pins the facet-status conjunct resolving VERBATIM
on /series — it seeds `status=Ended` (a document-derived facet value) and
asserts BOTH the served row (serA) AND the FacetIDs recorder call carrying
`status=Ended`. Task 1.1 retires exactly that surface (delete idiom +
exact-match passthrough): post-fix the request serves 200-empty (Ended
matches no row status) and the recorder call loses `status` — both asserts
go RED, and facets_test.go is in no task's file contract, so the scope law
forces a HALT mid-apply. **Recommended answer:** amend task 1.1's contract
to include internal/api/facets_test.go — rewrite the subtest to the new law
(drop status from the composed query, assert the recorder call carries no
status) and let the exact-match passthrough asserts live in the new
tombstone pins (N5).

**Q2 (P2 — TV consumer degrades on server deploy).** The TV app renders a
facet chip for every served facet with a non-empty param
(BrowseFlow.kt:981) and sends the selection verbatim to /series
(Api.kt:63, BrowseFlow.kt:437). The facets response keeps counting status
under its canonical param (the plan retains the aggregate), so post-deploy
the TV still renders a status chip; a pick sends `?status=<about.status
document value>` which now exact-matches no row status → 200-empty serial
grid on the TV — the precise failure the web exclusion prevents. The
degradation lands on SERVER deploy (the old APK keeps working against the
new law badly), not on APK update. **Recommended answer:** fold the
TV-side exclusion into the plan (filter `param == "status"` out of the
chipped list at BrowseFlow.kt:981, pinned in the TV test suite) — either
as a 1.2 amendment or a new task acknowledging the APK rebuild + reinstall
cost; minimum acceptable: an explicit operator-accepted follow-up recorded
in the change folder before GATE 1.

**Q3 (P2 — the item search leg carries the same leak).** searchItemRows
(search.go:186-200) has no status-deleted drop: a stale-index hit for a
tombstoned EPISODE serves the ghost row until the next index rebuild —
the identical freshness-leak class the series fix closes, and a
pre-existing gap (tombstone-lifecycle covered the item listing + detail +
QueryItemsBySeries, not the search loader). **Recommended answer:** fold
the symmetric one-line drop + one unit pin into task 1.1 (cheapest, one
file already in its contract), or explicitly defer with a follow-up
recorded in the proposal's out-of-scope list.

**Q4 (P3 — the new searchSeriesRows drop is unpinned).** The joint's
search leg (GET /search omits the hit) passes via the index law (deleted
rows never enter the corpus at build), so it does not exercise the NEW
loader drop; no unit pin covers searchSeriesRows directly (N5 names only
the listSeries + getSeries pins). A later revert of the drop would be
invisible to every test. **Recommended answer:** add a direct unit pin to
1.1 (seed a tombstoned row, call searchSeriesRows with its id, assert the
drop — the loader takes ids, easily pin-able without harness machinery).

**Q5 (P3 — episodes-route edge unspecified).** GET /series/{id}/episodes
for a tombstoned series answers 200-empty (GetSeries has no status check
at handlers.go:1577; QueryItemsBySeries carries `status <> 'deleted'` in
SQL, series.go:238) — not the 404 the detail route serves. The spec delta's
tombstone law says "absent from every surface that lists or serves series"
without naming the episodes route. Post-fix the route is reachable only
via a stale client id. **Recommended answer:** either fold the same
404-after-read check into 1.1 (seriesEpisodes — same file, same seam, one
check) or add one spec sentence to the serial-library delta documenting
200-empty as the episodes law, so the delta and the wire agree.

**Q6 (P3 — symbol provenance nit in 1.3).** Task 1.3's prose says "skips
rows whose Status == statusDeleted" — `statusDeleted` is unexported in
internal/api (recs_ordering.go:194) and package main's idiom is the
literal `"deleted"` (browse_wiring.go:263 et al.; no such const exists in
cmd/mellifera). A runner anchoring on the symbol name risks a phantom-import
HALT. **Recommended answer:** reword to "the `deleted` literal (the
cmd-side idiom, browse_wiring.go:263)" or authorize a local const.

**Q7 (P3 — wording nit in 1.2).** The new Collection.test.tsx pin is
described as "the movies-grid exclusion pin's mirror", but no movies-MOUNT
pin exists in Collection.test.tsx — the exclusion is pinned at the
COMPONENT level only (FacetChips.test.tsx:131/139). The new pin would be
the first mount-level pin. **Recommended answer:** reword to "the first
mount-level exclusion pin (the component-level law lives at
FacetChips.test.tsx:131)" — cosmetic, no behavior change.

## Resolutions

(recorded by the operator after GATE 1 — none yet)
