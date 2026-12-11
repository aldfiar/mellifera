# Integration audit — folder-scoped-facets

Surveyor: wf-surveyor · 2026-12-02 · Read-only audit of the PLANNED integration graph.
Grounding: live source map auto-built at 0f75a6e (`MAP: 0f75a6e … CURRENCY: CURRENT`; backend=python-graph — no Go coverage, so every node was grounded by grep over live source per the map's own miss instruction). Every node/edge below carries `file:line` evidence from the worktree at 0f75a6e. Baseline: full go suite + vitest GREEN at this commit.

## 1. The planned graph

### Nodes (NEW or TOUCHED — 18)

Go — internal/browse:
- N1 `browse.CountFacets` — rename+export of `countLibraryFacets`, signature unchanged. evidence: internal/browse/facets.go:97 (`func countLibraryFacets(resolver func(libraryID string, raw json.RawMessage) map[string]any, keys []string, libraryID string, raws []json.RawMessage) []Facet`) — matches the design Interfaces signature (param name `raws`→`docs` immaterial).
- N2 `buildFacets` — caller updated. evidence: facets.go:83 (def), facets.go:86 (the call).
- N3 `Service.Reconcile` — caller updated. evidence: service.go:151 (def), service.go:203 (the countLibraryFacets call — exactly the line tasks.md 1.1 cites).

Go — cmd/mellifera:
- N4 `browseComposer.facetCounts` (NEW) — the folder-scoped walk. Grain-law template grounded: `facetDocs` browse_wiring.go:235-262 (GetLibrary → reg.Get → MediaType!="serial" → itemDocs; QuerySeries rows, deleted skipped), `itemDocs` :267-285 (paged QueryItems at browseWalkBatch, deleted skipped), `browseWalkBatch` :43 (=1000), `access.System()` :240/:249/:270. Fields the walk needs all exist: `c.resolver` (:225-229, used :354/:367), `c.facetKeys` (:326-329).
- N5 `browseWiring.FacetCounts` (NEW) — exported wrapper beside FacetIDs/FacetParams. evidence: `type browseWiring struct` browse_wiring.go:89; `newBrowseWiring` :105; method values `browseW.FacetIDs`/`browseW.FacetParams` consumed at main.go:690-691 — the exact shape N5 joins.
- N6 main.go shared projection helper (NEW) — extraction of the browse.Facet → parallel-slices body. evidence: cmd/mellifera/main.go:663-687 (today's LibraryFacets closure body: `browseSvc.Facets` + `browseW.FacetParams` → keyToParam → keys/params/values/counts), exactly the line tasks.md 2.1 cites.
- N7 main.go LibraryFacets closure (TOUCHED) — refactored to serve through N6. evidence: main.go:663.

Go — internal/api:
- N8 `api.Deps.FolderFacets` (NEW) — beside the untouched closures. evidence: `LibraryFacets func(libraryID int64) (keys, params []string, values [][]string, counts [][]int)` router.go:118, `FacetIDs` router.go:129 — N8 mirrors the parallel-slice shape (INV2 preserved: the Deps carry slices, never browse types).
- N9 `libraryFacets` handler (TOUCHED) — parse + fork. evidence: internal/api/facets.go:71-101 (today: id parse :72 → LibraryFacets-nil 503 :77 → viewer 404 :83 → serve :91); route mount untouched router.go:227 (`r.Get("/libraries/{id}/facets", h.libraryFacets)`).
- N10 `parsePathFilter` (REUSED verbatim, not modified). evidence: handlers.go:1674-1693 — trim, slash-only 400 (`"path_prefix must name a folder (only slashes found)"` :1682), mutual-exclusion 400 (:1685), `.`/`..`/empty-segment 400 (:1689); sole existing caller = the /items handler handlers.go:1011 — its parse-before-viewer precedence (:1011 vs :1029) is the precedence N9 inherits.

SPA — web/src:
- N11 `getLibraryFacets` (TOUCHED). evidence: api.ts:1377-1379 (`export async function getLibraryFacets(id: number): Promise<FacetsResponse>`), FacetsResponse api.ts:727. Ride-only-when-set template: `getLibraryFolders` api.ts:1331-1341 (`depth === undefined ? path : …`).
- N12 `useLibraryFacets` (TOUCHED). evidence: queries.ts:409-419 — today `queryKey: ["facets", libraryId]`, `getLibraryFacets(libraryId)`, `staleTime: Infinity`. Depth-fold template: `useLibraryFolders` queries.ts:275-281; empty-selection template: `useSeries` queries.ts:382.
- N13 `MoviesBody` (TOUCHED — one call site). evidence: Collection.tsx:1111 (def), :1118 (`useLibraryFacets(props.libraryId)` — the site that gains folder), folder state `useState<string | null>(null)` (Collection.tsx:1117 region — the `null | "" | path` mapping verbatim), `usePagedItems(props.libraryId, folder, facets)` — the conjunctive one-request lane, untouched.
- N14 test `TestFacetCountsFolderScoped` (NEW, browse_wiring_test.go).
- N15 test `TestFacetsRoute` extended. evidence: internal/api/facets_test.go:123.
- N16 test `TestBrowseScaleJoint` + `jointComposer` FacetCounts mirror extended. evidence: internal/api/browse_scale_joint_test.go:659 (test), :63 (composer mirror), :126 (resolver mirror), :554 (Resolver wiring), :588 (LibraryFacets stub), :497/:501 (`newJointFixture` seeds TWO "serial" libraries — libFix + libDeny; no item-grain library), :521-537 (episode docs carry parsed/serial-parser + shikimori title only — NO about/facts/facet-bearing blocks).
- N17 tests `queries.test.tsx` / `Collection.test.tsx` (TOUCHED). evidence: both files exist.
- N18 `newJointFixture` (TOUCHED by 3.1 — implicitly; see Q1). evidence: browse_scale_joint_test.go:489.

Anchors (untouched, graph context): `countFacetKey` facets.go:144 (the floor law), `facetCarries` browse_wiring.go:387 (the filter law), `Service.Facets` service.go:253 (RAM serve), `api.Deps.LibraryFacets` facets.go:77/:91 + router.go:118 (byte-identical no-folder path), `FacetIDs` facets.go:155 (503 precedent), `SeriesGrid` Collection.tsx:1689/:1695 (second `useLibraryFacets` consumer — stays on the two-element key), `PhotosBody` Collection.tsx:1435/:1437 (folder lane, no facet lane), Android TV `FacetsTest.kt` (consumes the endpoint; additive params + unchanged response shape → unaffected).

### Edges (planned relations — 26)

| # | Edge | Task | Grounding |
|---|---|---|---|
| E1 | buildFacets → CountFacets (call updated) | 1.1 | facets.go:86→97 |
| E2 | Service.Reconcile → CountFacets (call updated) | 1.1 | service.go:203 |
| E3 | facetCounts → browse.CountFacets (call, NEW) | 1.1 | facets.go:97 sig |
| E4 | facetCounts → c.resolver (the one-resolver law) | 1.1 | browse_wiring.go:225-229, :354 |
| E5 | facetCounts → c.facetKeys (declared keys) | 1.1 | browse_wiring.go:326 |
| E6 | facetCounts → QuerySeries / paged QueryItems (grain law: serial→series rows, else paged items; deleted skipped; access.System()) | 1.1 | browse_wiring.go:235-285 (facetDocs/itemDocs template) |
| E7 | facetCounts → row RelativePath predicate (rel == prefix OR HasPrefix(rel, prefix+"/"); top_level: no "/") | 1.1 | store path fields: internal/store/series.go:26 (Series struct), items.go:116 (`substr(relative_path, 1, ?) = ?` — the /items under-folder law the grain lift generalizes) |
| E8 | browseWiring.FacetCounts → facetCounts (delegation) | 1.1 | browse_wiring.go:89/:105 pattern |
| E9 | main.go FolderFacets closure → browseW.FacetCounts (wiring) | 2.1 | main.go:690 pattern (`FacetIDs: browseW.FacetIDs`) |
| E10 | FolderFacets closure → shared projection helper | 2.1 | main.go:663-687 body extracted |
| E11 | LibraryFacets closure → shared projection helper (refactor) | 2.1 | main.go:663 |
| E12 | api.Deps.FolderFacets ← main.go closure (registration) | 2.1 | router.go Deps literal (BrowseSearch/LibraryFacets/FacetIDs at main.go:660-691) |
| E13 | libraryFacets handler → parsePathFilter (400 inheritance, identical messages) | 2.1 | handlers.go:1674; messages :1682/:1685/:1689 |
| E14 | libraryFacets handler → Deps.FolderFacets (folder present; nil → canonical 503) | 2.1 | facets.go:77 precedent |
| E15 | libraryFacets handler → Deps.LibraryFacets (neither param — verbatim) | 2.1 | facets.go:91 |
| E16 | route /libraries/{id}/facets → h.libraryFacets (untouched mount) | — | router.go:227 |
| E17 | getLibraryFacets → ENDPOINTS.libraryFacets + ride-only params (`path_prefix` non-empty / `top_level=true` for "") | 4.1 | api.ts:1377-1379; idiom api.ts:1331-1341 |
| E18 | useLibraryFacets → getLibraryFacets (folder arg) | 4.1 | queries.ts:414 |
| E19 | useLibraryFacets → queryKey ["facets", id] when null / ["facets", id, folder] otherwise | 4.1 | queries.ts:413 (today's key) |
| E20 | MoviesBody → useLibraryFacets(libraryId, folder) | 4.1 | Collection.tsx:1118; folder state :1117 region |
| E21 | SeriesGrid → useLibraryFacets(libraryId) (NO folder — two-element key preserved byte-for-byte) | — (invariant) | Collection.tsx:1695 |
| E22 | TestFacetCountsFolderScoped → facetCounts + CountFacets (the one-law proof: per-key tallying equals CountFacets over the hand-filtered set) | 1.1 | tasks.md 1.1; verify pattern matches TestFacetDeclaration browse_wiring_test.go:479 + browse's TestFacet* (facets_test.go:35/:157/:180/:219) |
| E23 | TestFacetsRoute ext → fork + 3×400 classes + nil-FolderFacets 503 | 2.1 | facets_test.go:123 |
| E24 | TestBrowseScaleJoint ext → jointComposer FacetCounts mirror + /facets?folder ↔ /items strict proofs | 3.1 | browse_scale_joint_test.go:63/:126/:588/:659 |
| E25 | queries.test.tsx → param fold + key fold | 4.1 | tasks.md 4.1 |
| E26 | Collection.test.tsx → folder pick refetches scoped facets, All restores, conjunctive one-request /items | 4.1 | tasks.md 4.1 |

Decision→task trace (D1–D5): D1→1.1 (E3-E7); D2→1.1 (E1-E3, signature pinned); D3→1.1 (E7) + 3.1 (E24 series-at-prefix clause); D4→2.1 (E8-E15); D5→4.1 (E17-E20). Interfaces→tasks: CountFacets→1.1; browseWiring.FacetCounts→1.1; Deps.FolderFacets→2.1; getLibraryFacets/useLibraryFacets→4.1. Task→delta: 1.1/2.1/3.1→specs/library-facets (the folder-scoped serving law, the parse-inheritance scenario, the byte-identity scenario); 4.1→specs/web-ui ("Facet chips re-scope to the picked folder"). No orphan decision, no orphan task.

## 2. Check: wiring coverage — PASS

Every new node carries an edge into the live system that a task implements:
- CountFacets: both production callers updated in-task (E1/E2 — grep across all .go incl. tests shows exactly 2 call sites + 1 doc comment; NO third caller, NO test-side direct reference — the dispatch's "2 callers, any third missed?" is answered: none), plus the new composer walk (E3).
- facetCounts/FacetCounts: delegation chain down to the store reads (E4-E8), wired into api.Deps by 2.1 (E9-E12).
- Deps.FolderFacets: consumed by the handler fork (E14); the route mount already exists (E16 — no route change needed).
- getLibraryFacets/useLibraryFacets: the MoviesBody call site (E20) is the sole production lane that gains folder; SeriesGrid (E21) is pinned to the two-element key by D5's design, PhotosBody mounts no facet lane (grounded).
- No orphan node. The 503 test-only surface (FolderFacets unwired) is reached by E23's nil-closure subtest.

## 3. Check: qa seam coverage — PASS with one authoring gap (Q1)

Cross-module seams and their coverage:
- browse↔cmd counting law (CountFacets as the ONE tallying law): 1.1's one-law proof (E22) — per-key tallying equals CountFacets over the hand-filtered set.
- cmd↔api serve fork (parse → 400/503/fork): 2.1's TestFacetsRoute extension (E23) — stubbed closures prove both fork arms, the three 400 classes assert the live items-law messages (verified at handlers.go:1682/1685/1689), nil FolderFacets → 503.
- server-internal joint (folder chips ↔ folder grid, the user's bug): 3.1 @qa (E24, qa: tests/internal/api/browse_scale_joint_test.go::TestBrowseScaleJoint).
- server↔SPA folds (param ride + cache key): 4.1's two test files (E25/E26).

The dispatch's three proof questions on 3.1:
1. **The load-bearing `==` prefix form** — proven: the "series-at-prefix case (episodes directly inside the picked folder) counts" clause runs on libFix where the series rows ARE at the prefix (`aria-1999` with episodes `aria-1999/aria S01E01.mkv`, browse_scale_joint_test.go:531-536) — the at-prefix series doc must count (E7's == form) and the bare folder /items grid is non-empty. Live and API-level. SOUND.
2. **The top_level grain law** — the strict proof is authored "on the fixture's item-grain shape (root files present)" — a shape the fixture DOES NOT HAVE (both fixture libraries are `serial`, :497/:501; every seeded path carries a `/` segment except the series dirs, which are root-level series DIRECTORIES — exactly D3's accepted asymmetric edge: on libFix, top_level would count both series while the top-level /items grid shows zero loose files, i.e. the strict proof on libFix is red by construction and the task's carve-out is required, not just prudent). The item-grain shape must be ADDED to the fixture. → Q1.
3. **Zero-omission both ways** — proven: clause 1 (every served folder value ⇒ non-empty grid — no phantom chips) + clause 3 (a library-wide-only value picks an empty folder grid — no stale chips). On the item-grain shape this is sound by construction (same item docs on both sides of the pairing — the facets walk and the /items iids resolve the same corpus through the same resolver). Rides Q1's fixture addition.

What is unproven, and whether that is acceptable:
- **Serial-grain chip↔episode-grid pairing: UNPROVEN and UNPROVABLE as authored — acceptable.** Grounded mechanics: the folder-scoped serve on a serial library counts SERIES docs (grain law); the /items facet intersection uses the EPISODE id set only — handlers.go:1062 (`_, iids, ok := a.facetIDSet(...)` — the series set is discarded; contrast /series at :1418-1422 which uses sids). Fixture episode docs carry no about/facts blocks (:521-537), so chip values (series-doc grain) sent to /items resolve empty iids. This inconsistency is unreachable from the product: SeriesGrid mounts no folder lane and the serial body never composes folder+facet on /items (web-ui delta: "the serial body keeps its library-wide facets (no folder lane mounts there)"). The design documents exactly this posture (design.md Risks: "defined at the API … unreachable from today's SPA"). Recommendation: ACCEPT as documented — no task change. The spec delta's "same slice" promise is folder-slice-scoped, grain-per-endpoint, which is what the text says.
- **Folder-count CORRECTNESS (not just non-emptiness) at the API tier** is not re-proven by 3.1 — it is proven at the cmd tier (1.1's one-law proof) and 3.1's existing clause already proves counts == About-resolver output library-wide. Acceptable layering; no gap.
- **Freshness asymmetry** (folder counts are request-time store reads; library-wide counts are ≤60s reconcile aggregates; both cached staleTime Infinity): the bug-critical pairing (folder chips ↔ folder grid) is request-time↔request-time — consistent by construction. The All state keeps today's documented honest-stale posture (queries.ts:402-407). Accepted; no question.

## 4. Check: complexity / blast radius — PASS

- Edges per module: internal/browse 3 (2 renames + 1 new consumer), cmd/mellifera 8 (walk + wrapper + wiring + helper extraction), internal/api 5 (fork + Deps field + reuse), web/src 5. No planned cycles: the graph is a DAG (api → Deps closures ← cmd → browse; INV2 preserved — the Deps closure carries parallel slices, never browse types, mirroring LibraryFacets/FacetIDs).
- Hidden scope: NONE — every edge lands in a file a task names. `parsePathFilter` reuse needs NO handlers.go edit (same package, facets.go may call it). The route mount, ENDPOINTS.libraryFacets, the store schema, FacetsResponse, FacetChips: all untouched, as the proposal's Impact claims.
- The rename's blast radius is exactly 2 call sites + the walk (verified by grep — see E1/E2).
- Observations (not findings): (a) the swagger @Param additions (2.1) change generated docs/api content — regeneration rides the normal build flow; consistent with the repo's dedicated-docs-pass practice. (b) Android TV consumes /libraries/{id}/facets (FacetsTest.kt) — additive params, response shape unchanged → unaffected. (c) The nil-FolderFacets 503 message text is unspecified by the plan (the canonical `unavailable` family is pinned; today's texts: "facets endpoint disabled" facets.go:78, "facet filter disabled" facets.go:156) — implementation detail within the family.

## 5. Questions (1) with recommended answers

**Q1 — Task 3.1's strict proofs require an item-grain fixture shape that `newJointFixture` does not have.** The task runs "over the fixture library" (libFix, serial) and pins the top_level strict proof to "the fixture's item-grain shape (root files present)" (tasks.md 3.1; design D3: "the joint's strict non-empty proof runs on the item-grain shape"). Grounded: the fixture seeds only two `serial` libraries (browse_scale_joint_test.go:497/:501); its episode docs carry no facet-bearing blocks (:521-537), so clause 1's "EVERY served facet value ⇒ non-empty /items grid" on libFix is red by construction — the folder serve counts series-doc values while /items intersects episode-doc iids only (handlers.go:1062 discards the series set); and clause 2's top_level strict proof has no root-file item corpus to run on (on libFix, top_level hits D3's accepted root-dir asymmetry — non-zero chips over an empty grid — which the task itself carves OUT of the strict claim). **Recommended answer:** amend `newJointFixture` (same file, inside 3.1's file contract) with a small item-grain library — a handful of root files plus one folder carrying items with facet-bearing docs — and run clauses 1-3's strict proofs THERE (where facets walk and /items iids resolve the same item docs: the pairing holds by construction); keep clause 4 (series-at-prefix, the == form) on libFix's serial grain where it is live and sound; do NOT run the every-served-value⇒items-grid claim on serial grain. This is an authoring precision fix inside task 3.1's prose, not a scope change; the human decides amend or waive.

## 6. Verdict summary

- Wiring coverage: PASS — no orphan nodes; the rename has exactly the 2 claimed callers; every new closure reaches a live consumer through a task.
- QA seam coverage: PASS with Q1 — the joint proves the == form (live, serial grain), zero-omission both ways, and the top_level law once the item-grain fixture shape exists; serial-grain chip↔grid pairing correctly stays API-law-only (unreachable, documented).
- Complexity: PASS — DAG, no hidden scope, blast radius exactly the task-named files.
- Questions: 1 (Q1, fixture authoring precision in 3.1; recommended answer above). Empty otherwise.

## Resolutions

| Q | Resolution | Date | Landed |
|---|---|---|---|
| Q1 | ADOPTED as recommended — newJointFixture gains a small item-grain library (root files + one folder of facet-bearing items, existing libFix/libDeny serial seeds and assertions untouched); the strict chip↔grid proofs (every-served-value ⇒ non-empty /items grid with the same path_prefix, zero-omission both ways, top_level law) run there, where the facets walk and the /items iids resolve the same item docs; the == prefix form's series-at-prefix proof stays on libFix's serial grain; the every-value⇒items-grid claim never runs on serial grain (serial serve counts series docs, /items intersects episode iids only — handlers.go:1062) | 2026-12-02 | tasks.md task 3.1 (amended prose); design.md D3 (fixture note) |
