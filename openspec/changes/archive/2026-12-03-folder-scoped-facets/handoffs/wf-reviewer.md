# Handoff — wf-surveyor → wf-reviewer · folder-scoped-facets

2026-12-02 · Integration audit of the PLANNED graph at 0f75a6e (worktree dynamic-metadata-filters+folder-scoped-facets). Full record: `openspec/changes/folder-scoped-facets/integration.md` (graph, edges, per-check verdicts, evidence). Belief for your re-check at the gate — the record's file:line citations are the evidence, never this summary.

## The graph in one line

`/libraries/{id}/facets` gains `/items`' folder params via the shared `parsePathFilter` (handlers.go:1674) → fork in `libraryFacets` (facets.go:71): folder present → NEW `api.Deps.FolderFacets` (nil → canonical 503) built in main.go from NEW `browseWiring.FacetCounts` through the extracted projection helper (today's body, main.go:663) over NEW `browseComposer.facetCounts` — the facetDocs grain law (serial→QuerySeries, else paged QueryItems, deleted skipped, access.System()) narrowed by `rel == prefix || HasPrefix(rel, prefix+"/")` (top_level: no `/`), resolved through `c.resolver`, tallied by the exported rename `browse.CountFacets` (facets.go:97; exactly 2 production callers — facets.go:86, service.go:203 — no third); folder absent → `LibraryFacets` verbatim (router.go:118, byte-identical). SPA: `getLibraryFacets`/`useLibraryFacets` gain optional folder (ride-only-when-set; key ["facets", id] when null / ["facets", id, folder] otherwise — no existing ["facets", id, X] consumer to collide; SeriesGrid Collection.tsx:1695 stays two-element), MoviesBody passes its folder state (Collection.tsx:1118). D1→1.1, D2→1.1, D3→1.1+3.1, D4→2.1, D5→4.1; 18 nodes, 26 edges, all grounded.

## Verdicts

- **Wiring coverage: PASS.** No orphan nodes; rename blast radius exactly as claimed (grep incl. tests: 2 callers, zero direct test refs); route mount untouched (router.go:227); INV2 preserved (Deps carry parallel slices, never browse types); no edge lands outside task-named files.
- **QA seam coverage: PASS with one authoring gap (Q1).** 3.1's joint proves the `==` form live on serial grain (aria-1999 series AT the prefix, episodes inside), zero-omission both ways, and the top_level law — once the item-grain fixture shape exists. Serial-grain chip↔episode-grid pairing is unproven BY MECHANISM (folder serve = series-doc values; /items intersects episode-doc iids only — handlers.go:1062 discards the series set; fixture episodes carry no facet blocks) and correctly stays API-law-only: unreachable (no serial folder lane), documented in design Risks — recommend ACCEPT.
- **Complexity: PASS.** DAG, no cycles, no hidden scope (parsePathFilter reuse needs no handlers.go edit; store schema, FacetsResponse, ENDPOINTS untouched; Android TV unaffected — additive params, same response shape).

## Open questions (1)

**Q1 — 3.1's strict proofs need an item-grain fixture shape `newJointFixture` lacks.** Fixture = two `serial` libraries only (browse_scale_joint_test.go:497/:501); episode docs carry no facet-bearing blocks (:521-537) → clause 1 ("EVERY served facet value ⇒ non-empty /items grid") on libFix is red by construction; the top_level strict proof is pinned to "the fixture's item-grain shape (root files present)" which does not exist (on libFix, top_level hits D3's accepted root-dir asymmetry — the carve-out is required). **Recommended:** amend `newJointFixture` (same file, within 3.1's file contract) with a small item-grain library (root files + one folder with facet-bearing items) for clauses 1-3; keep clause 4 (== form) on libFix; never run the every-value⇒items-grid claim on serial grain. Authoring-precision fix in 3.1's prose, not a scope change. Human decides amend or waive.

## Re-check pointers at the gate

- 3.1's qa annotation: tests/internal/api/browse_scale_joint_test.go::TestBrowseScaleJoint — when it lands, verify the strict proofs run on the item-grain shape (Q1) and the == case on serial grain.
- The 400 messages must be the live items-law strings: facets.go inherits handlers.go:1682/1685/1689 verbatim (2.1's test asserts them).
- Byte-identity arm: no-folder requests must never touch the new walk (fork order: parse first — no-params parse is a no-op — then LibraryFacets verbatim).
