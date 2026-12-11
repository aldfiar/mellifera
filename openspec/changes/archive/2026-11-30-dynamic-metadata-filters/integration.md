# Integration audit — dynamic-metadata-filters (wf-surveyor)

Audited 2026-11-29 against worktree HEAD `4efae17` (source identical to main
`f67645d`; the scaffold commit touched openspec/ only). Source map: `MAP:
4efae17 … CURRENCY: CURRENT` (backend python-graph — Go/Kotlin/TS grounded by
live-source grep at file:line, backend-honest). Artifacts read: proposal.md
(163 l), design.md (227 l), tasks.md (43 l), specs/media-data-convention/spec.md,
specs/library-facets/spec.md, .tmp/dynamic-filters-design.md,
.tmp/dynamic-filters-frame.md. READ-ONLY audit — findings only; the human
decides amend or waive.

## 1. Planned integration graph

### 1.1 Nodes (every node resolved against map or disk; nothing improvised)

| # | Task | Node | Grounding | Status |
|---|------|------|-----------|--------|
| N1 | 1.1 | `metadataFactKeys` +`studio` | internal/naming/metadata.go:19 (6 keys today) | exists, touched |
| N2 | 1.1 | `MetadataFor` output +`facts` member | metadata.go:26, sig unchanged | exists, touched |
| N3 | 1.1 | `aboutBlock` (trio source) | metadata.go:83-95 | exists, untouched |
| N4 | 1.1 | facts-group resolution body | metadata.go:51-76 walk | planned |
| N5 | 1.1 | early break `len(md)==3` | metadata.go:72-74 | exists — see Q1 |
| N6 | 1.1 | `castBlock` | metadata.go:99-105 | exists, untouched |
| N7 | 2.1 | `browse.Deps.FacetKeys` (nil floor = trio) | service.go Deps struct (~:41-89) | planned |
| N8 | 2.1 | `buildFacets` +keysFn | facets.go:59 (callers service.go:122) | exists, touched |
| N9 | 2.1 | `countLibraryFacets` per-declared-key | facets.go:72 (callers service.go:196, facets.go:62) | exists, touched |
| N10 | 2.1 | `countFacetScalar` scalar law | facets.go:112 | exists, reused |
| N11 | 2.1 | cast name-array extractor | planned (facets.go) | planned |
| N12 | 2.1 | `facetValues` serving order | facets.go:121-136 | exists, unchanged |
| N13 | 3.1 | `Module.FilterFields` + `FilterField` | registry.go:288 Module struct; zero `filter_fields`/`FilterFields` hits repo-wide today | planned |
| N14 | 3.1 | `parseModule` decode + collision refusals | registry.go:1068 | exists, touched |
| N15 | 3.2 | `serialConfigJSON` + explicit trio | registry.go:224 | exists, touched |
| N16 | 3.2 | serial seed insert 4→5 | registry.go:359 (literal `4`) | exists, touched |
| N17 | 3.2 | `upgradeSerialConfigV5SQL` | pattern registry.go:59-77, :365-374 | planned |
| N18 | 4.1 | `api.Deps.LibraryFacets` +params leg | router.go:115 | exists, sig change |
| N19 | 4.1 | `api.Deps.FacetParams` | router.go Deps | planned |
| N20 | 4.2 | `api.Deps.FacetIDs` → map form | router.go:119 | exists, sig change |
| N21 | 4.1 | `facetDTO` +param | facets.go:40-43 | exists, touched |
| N22 | 4.1 | `libraryFacets` handler serves param | facets.go:68-98 (:88 closure call) | exists, touched |
| N23 | 4.2 | `parseFacetFilters` → vocab form | facets.go:117-120 | exists, touched |
| N24 | 4.2 | `facetIDSet` filters-map form | facets.go:129-140 | exists, touched |
| N25 | 4.2 | `facetFilter` | facets.go:148-156 | exists, unchanged |
| N26 | 4.2 | /items pin (status dropped) | handlers.go:1004-1005 (`facets.status=""`), :1039 | exists, successor law |
| N27 | 4.2 | /series filter leg | handlers.go:1381, :1394 | exists, touched |
| N28 | 4.1 | cmd declaration resolver (+ FacetKeys wiring) | browse_wiring.go:76-95 — composer already holds `reg *module.Registry` | planned |
| N29 | 4.1 | cmd `LibraryFacets` closure +params | main.go:663-678 | exists, sig change |
| N30 | 4.2 | cmd `facetIDs` generalization | browse_wiring.go:219-256 (sites :235, :248) | exists, touched |
| N31 | 4.2 | `facetCarries` per-key block reads | browse_wiring.go:259-275 (about-only today) | exists, touched |
| N32 | 4.2 | `facetGenreCarries`/`facetScalar` mirrors | browse_wiring.go:277-296 | exists, reused |
| N33 | 4.1 | main.go `FacetIDs` passthrough | main.go:679 | exists, sig flows |
| N34 | 5.1 | `FacetKey` union retires | web/src/lib/api.ts:688 | exists, removed |
| N35 | 5.1 | `FacetSelection` → param-keyed record | api.ts:694-706 | exists, touched |
| N36 | 5.1 | `FacetDTO` +param | api.ts:708+ | exists, touched |
| N37 | 5.1 | `listItems`/`ListItemsParams` builders | api.ts:673-681, :1331-1345 (genre at :1343) | exists, touched |
| N38 | 5.1 | `useSeries`/`getSeries` facet legs | queries.ts:380-389 | exists, touched |
| N39 | 5.1 | `FacetChips` + PARAM_OF dies; `exclude?` | FacetChips.tsx:33-50 | exists, touched |
| N40 | 5.1 | MoviesBody `exclude=["status"]` | Collection.tsx:1105-1140 (keys at :1136) | exists, touched |
| N41 | 5.1 | SerialsBody no exclusion | Collection.tsx:1628-1655 (keys at :1653) | exists, touched |
| N42 | 5.1 | `useLibraryFacets` feed | queries.ts:392-408 | exists, unchanged |
| N43 | 6.1 | `FacetDto` +param | Dtos.kt:89 | exists, touched — see Q6 |
| N44 | 6.1 | `Api.series` → `@QueryMap` | Api.kt:61-67 (positional genre/kind/status) | exists, sig change |
| N45 | 6.1 | `FacetChipsRow` keys by facet.param | BrowseScreen.kt:970, :1019-1020 (design cites :1022 — 2-line drift) | exists, touched (live defect site) |
| N46 | 6.1 | `facetSelection`/`toggleFacet` param-keyed | BrowseFlow.kt:141, :471-479 | exists, touched |
| N47 | 6.1 | `loadSerialGrid` map passthrough | BrowseFlow.kt:432-434 (`selection["genre"]` today) | exists, touched (defect site) |
| N48 | 6.1 | `FacetsTest` QueryMap form | FacetsTest.kt:80-100 | exists, touched |
| N49 | 6.1 | `CollectionsWireJointTest` extension | CollectionsWireJointTest.kt (request-line idiom :347-360) | exists, extended — see Q4 |
| N50 | 7.1 | `dynamic_filters_joint_test.go` | internal/itest/ | planned |
| N51 | 7.1 | externalstubbin harness | internal/itest/externalstubbin/ | exists |

nodes=51 (planned-new: 8; exists-touched: 38; exists-unchanged riders: 5).
Zero nodes unverifiable — every "planned-new" name confirmed absent today
(`FilterFields`/`filter_fields`: 0 hits; `FacetKeys`: 0 hits).

### 1.2 Edges (planned relations, grounded)

Producer→consumer per task (E-count 45):

- **1.1 → live**: MetadataFor output map consumed by api/home.go:308 (home
  rail), api/handlers.go:1727/:1793 (item/series served metadata), browse
  Deps.Resolver (service.go:74-78), cmd resolver (browse_wiring.go:194). The
  additive `facts` member reaches all four with zero code change — verified
  safe: android converter sets `ignoreUnknownKeys = true` (Api.kt:177), SPA
  types ignore extra JSON keys, Go consumers read keyed members only.
  **No orphan: the facts member's consumers are the existing served-surface
  readers.**
- **1.1 → 2.1**: counting reads the `facts` block of the ONE resolver output
  (design D2 table; facets.go:78 today reads `["about"]` only).
- **1.1 → 4.2**: `facetCarries` reads the facts/cast blocks of the same
  output (browse_wiring.go:263 about-only today).
- **2.1 → 4.1**: `browse.Deps.FacetKeys` exists before cmd wires it
  (browse_wiring.go:88-93 Deps literal gains FacetKeys).
- **2.1 → internal**: countLibraryFacets' two callers (service.go:122 boot/
  drift rebuild, :196 watermark targeted recompute) updated in-task; AC-5's
  tick convergence rides the existing walk (service.go:189-198).
- **3.1 → 4.1**: cmd declaration resolver joins `Module.FilterFields` through
  the registry the composer already holds (browse_wiring.go:95+ `reg
  *module.Registry`; namerCached precedent).
- **3.1 → 3.2**: the seeded explicit trio must decode through the new parse
  law (group order 3.1 before 3.2 — holds).
- **3.2 → live**: v5 promotion converges existing stores at boot; behaviorally
  identical to the implicit default. **Q5 riders: five existing tests pin the
  seed/upgrade chain at 4.**
- **4.1 → 4.2**: `Deps.FacetParams` vocabulary feeds `parseFacetFilters(r,
  vocab)`; FacetIDs' map form needs the param→key resolution from 4.1's
  declaration resolver.
- **4.1 → 5.1**: served `param` drives the SPA chip lane; 5.1 retires
  PARAM_OF (FacetChips.tsx:42-46) and the FacetKey union (api.ts:688).
- **4.1 → 6.1**: served `param` drives FacetChipsRow (BrowseScreen.kt:1019).
- **4.1 → 7.1**: the joint declares filter_fields on the adult module config
  and reads served params.
- **4.2 → 5.1**: SPA listing-query builders append selected params
  (queries.ts:380-389, api.ts:1331-1345, Collection.tsx usePagedItems
  :1058-1074).
- **4.2 → 6.1**: `@QueryMap facetParams` rides /series only after the
  endpoint accepts declared params.
- **4.2 → 7.1**: the joint's filter legs (cast/studio narrow the listing).
- **5.1 internal**: web facet-type consumers are EXACTLY five files
  (FacetChips.tsx/.test.tsx, api.ts, queries.ts, Collection.tsx — grep -l
  verified), all in task 5.1's contract. No hidden web consumer.
- **6.1 internal**: `series()` positional params retire; NextUp/PlayerInfo
  callers untouched via defaults — grounded (Api.kt:61-67 default args).
  **Q6 riders: BodyEpochTest.kt:229 constructs FacetDto directly;
  fixtures.kt:105-107 facetsBody() serves blank-param facets to
  RefreshTest/EpisodesTest/PhotoFlowTest/RailLawTest.**
- **7.1 → live**: real server + stub plugin; the grep leg (AC-1) runs over
  internal/ and cmd/.

### 1.3 Signature-change blast radius (design's claim, verified)

The design (design.md:203-206) claims both Deps signature changes carry all
consumers atomically in 4.1/4.2, naming main.go:663,679, browse_wiring.go,
browse_wiring_test.go, facets_test.go, browse_scale_joint_test.go. Verified
COMPLETE by grep:

- `LibraryFacets`: router.go:115 (decl), facets.go:74,88 (handler), main.go:663
  (closure), facets_test.go:69,192, browse_scale_joint_test.go:588 — all named.
- `FacetIDs`: router.go:119 (decl), facets.go:130,134, browse_wiring.go:67,92,
  219, main.go:679, facets_test.go:28-358, browse_wiring_test.go:148-403 — all
  in named files.
- internal/itest builds `api.Deps` in ~9 files but sets NEITHER closure
  (grep: 0 hits) — keyed composite literals omit the changed fields; no
  compile break. The claim holds.
- `Deps.Resolver` usages: service.go:75,:122,:196, browse_wiring.go:194 —
  signature unchanged by the plan; only countLibraryFacets/buildFacets gain
  keysFn, both call-site files in task 2.1.
- web: five consumer files, all in 5.1. android direct constructor:
  BodyEpochTest.kt:229 — NOT covered (Q6).

## 2. Check 1 — Wiring coverage

Every cross-group contract in design §Interfaces has a producer and a
consumer task:

| Interface | Producer | Consumers | Verdict |
|---|---|---|---|
| facts group contract (naming) | 1.1 | 2.1 (counting), 4.2 (matching), 7.1 (joint), live served-metadata readers | COVERED |
| browse key-set seam (FacetKeys) | 2.1 | 4.1 (cmd wiring), 2.1-internal count paths | COVERED |
| filter_fields decode | 3.1 | 4.1 (cmd resolver), 3.2 (seed decodes), 7.1 (declares) | COVERED |
| facetDTO+param / LibraryFacets params / FacetParams | 4.1 | 5.1, 6.1, 4.2, 7.1 | COVERED |
| filter params on listings (FacetIDs map form) | 4.2 | 5.1 (builders), 6.1 (QueryMap), 7.1 | COVERED |
| SPA served-param lane | 5.1 | user-facing (MoviesBody/SerialsBody) | COVERED |
| TV served-param lane | 6.1 | user-facing; Q6 test riders un-named | COVERED with riders |
| AC-5 joint | 7.1 | GATE 2 acceptance | COVERED |

**DAG order** (tasks.md group order 1→2→3→4.1→4.2→5→6→7): every consumer
follows its producer. 2.1 reads 1.1's facts block; 3.2 decodes through 3.1;
4.1 needs 2.1's seam + 3.1's decode; 4.2 needs 4.1's FacetParams; 5.1/6.1
need 4.1's wire param (6.1 additionally 4.2's endpoint acceptance); 7.1 needs
1.1+2.1+3.1+4.1+4.2. **No task consumes an artifact a later task produces.
DAG HOLDS.** No orphan nodes: every planned-new symbol has a wiring edge into
the live system implemented by a task (N4→live served surfaces; N7→N28; N13→N28;
N17→boot; N19→N23; N50→GATE 2).

## 3. Check 2 — QA seam coverage

| Joint | Pinned by | Verdict |
|---|---|---|
| AC-2 legacy-trio byte-match (facet↔About, ONE walk) | TestFacetsMatchAboutResolver (facets_test.go:35, real resolver, must stay green; named in 2.1's duty) + cmd TestBrowseScaleJoint (browse_scale_joint_test.go:653, real chain) | COVERED |
| AC-2 new-keys block reads (facts/cast of same output) | TestFacetsDeclaredKeys (2.1, unit grain) | COVERED at unit grain; the SERVED-wire leg of the library-facets scenario "New keys match the facts and cast blocks of the same walk" (spec.md:63-71) has no named test fetching served metadata alongside /facets — see Q3 |
| AC-3 serial byte-stability | TestFactsGroupCarrier serial case (1.1) + TestFacetsMatchAboutResolver green | COVERED at unit grain; AC-3's parenthetical wording contradicts the /facets param addition — see Q2 |
| AC-5 enrich→tick→refresh | 7.1 TestDynamicFiltersJoint (qa:-annotated, Tier 1, real instances) | COVERED |
| AC-6 /items status pin + composition | TestFacetFilterParams extended (4.2; exists at facets_test.go:231) | COVERED |
| AC-8 SPA synthetic-key | FacetChips.test.tsx `{key:"studio",param:"studio"}` (5.1; file exists) | COVERED |
| TV param-mapping joint (D7 both sides) | FacetsTest (wire shape) + CollectionsWireJointTest extension (6.1) | PARTIAL — see Q4: the joint should drive the flow path so the writer side (param-keyed toggle) and reader side (QueryMap passthrough) are pinned together |
| AC-7 MVP typing | TestFacetsDeclaredKeys (cast objects, studio scalar, genres-from-facts, aired_on machinery) | COVERED |
| Module decode refusals | TestParseModuleFilterFields (3.1) | COVERED |
| Serial seed convergence | TestSerialModuleSeedV5 + TestSerialModuleV4Upgrade (3.2) | COVERED for the new tests; **five EXISTING tests break un-named — Q5** |

qa: annotation: 7.1 carries `qa: tests/internal/itest/…::TestDynamicFiltersJoint`
— matches the repo's established qa-grammar (transcode-lane precedent, same
`tests/…` prefix form; openspec-loop §Qa mandates shape only).

## 4. Check 3 — Complexity / blast radius

- **Edges per module**: naming +0 imports (facts group is internal to the
  walk); browse +1 Deps closure field; api +1 Deps closure + 2 sig changes;
  cmd +1 declaration resolver reusing the composer's existing `reg` field
  (browse_wiring.go:95+ — no new import edge); module +1 exported type
  (`FilterField`) + 1 field + refusal law (package already carries ~10
  exported symbols — Registry/Module/ScannerBinding/MetadataSourceBinding/
  Open/Get/List/SetBindingOptions/EnsureModuleBindings/IdentityFields — the
  addition is marginal). **No new cross-module import anywhere; INV2 and the
  downward layering (api→cmd closures; module decode inside module) survive
  literally.**
- **Planned cycles**: none — the graph is a DAG (§2).
- **Hidden scope (edges landing in files no task touches)**: three rider
  sets found, none fatal:
  1. **Q5 — serial seed tests**: SIX pre-existing tests assert
  schema_version 4 on fresh installs / upgrade landings:
  `TestSerialModuleSeedV2` (:62-63, :120), `TestSerialModuleV1Upgrade`
  (:167-170, :181), `TestSerialModuleSeedV3` (:265-266, :281 — fresh
  install), `TestSerialModuleV2Upgrade` (:320, ver!=4 later in-body),
  `TestSerialModuleSeedV4` (:398-399), `TestSerialModuleV3Upgrade`
  (~:504-525). Task 3.2's bump reds all six. CORRECTION (confirmation
  sweep 2026-11-29): the original audit listed five and mis-attributed
  SeedV3's assertion lines (:265-281) to V2Upgrade — see §5 Q5 and §7 for
  the ruling and the residual.
  2. **Q6 — android riders**: `FacetDto(key = "genre", …)` constructor at
  BodyEpochTest.kt:229 breaks test-set compilation unless `param` carries a
  default; fixtures.kt facetsBody() (:105-107) serves blank-param facets,
  which under the blank-param absence law renders no chips for the four
  consumer tests (RefreshTest:61,86, EpisodesTest:53,106, PhotoFlowTest:126,
  RailLawTest:70) — none named in 6.1.
  3. **Latent capability note (no action)**: after 4.2, /items declared-param
  matching reads cast/facts blocks, so serial-library EPISODE docs (which
  resolve cast+facts after 1.1) become matchable on /items — no UI path
  exercises it (SerialsBody rides /series); latent-only, consistent with the
  generic machinery.
- **Spec-vs-current divergence (intended, recorded)**: an unknown-module
  library today filters by genre= unconditionally (parseFacetFilters reads
  query params blind, facets.go:117-119); post-change its empty vocabulary
  ignores the param (full listing serves). The library-facets delta pins the
  new law explicitly ("only when the library's module declares it or the
  implicit trio supplies it") — intended, noted for the reviewer.

## 5. Numbered questions (recommended answers — the human decides)

**Q1 — The early-break widen 3→4 is dead code by construction.**
**[RESOLVED 2026-11-29 — adopted as ruled; verified in tasks.md 1.1 and
design.md §facts-group contract: "the early break keeps its constant at 3
and now covers the facts group".]**
metadata.go:51-74: about and episode are mutually exclusive per document
(`if !episodeDoc` / `if episodeDoc`), so a document can win at most THREE
groups (about-or-episode + cast + facts). `len(md)` counts distinct won
groups; widening the break to `== 4` (design §Interfaces naming contract,
tasks.md 1.1) means it can never fire — every walk scans the whole chain.
Correctness survives (put() is first-wins), but the plan detail contradicts
the surface. **Recommended answer: keep the break at 3 (still "every group
this document can carry is won"); amend the design/task wording from
"widens 3→4" to "the break now covers the facts group" — do not change the
constant.**

**Q2 — AC-3's parenthetical contradicts the plan's own /facets wire change.**
**[RESOLVED 2026-11-29 — adopted as ruled; verified in proposal.md AC-3:
"serial surfaces change only by additive members — facts on the metadata
block, param on the /facets facet objects".]**
proposal.md:135-137 says "the only serial surface change is the additive
facts metadata member", but every served facet object — serial libraries
included — gains the additive `param` member (facetDTO, task 4.1). The
VALUES-and-About-byte-identical claim stands; the parenthetical's "only" is
false. **Recommended answer: reword the parenthetical to "serial surfaces
change only by additive members — facts on the metadata block, param on the
/facets facet objects" (or drop the parenthetical).**

**Q3 — The served-wire byte-match scenario has no named pinning test.**
**[RESOLVED 2026-11-29 — adopted as ruled; verified in tasks.md 7.1: the
joint "fetches one enriched document's SERVED metadata and asserts its cast
names and studio equal the /facets values byte-for-byte" (qa:/verify
unchanged — the assertion rides inside TestDynamicFiltersJoint).]**
library-facets spec.md:63-71 ("New keys match the facts and cast blocks of
the same walk") compares facet values against a document's SERVED metadata.
Planned tests pin the unit grain (TestFacetsDeclaredKeys over the real
resolver) but no task names a test that fetches served metadata AND /facets
and byte-matches them. 7.1 already holds both surfaces live. **Recommended
answer: extend task 7.1's contract with one assertion — the joint fetches
one enriched document's served metadata and asserts its cast names / studio
equal the /facets values byte-for-byte.**

**Q4 — The TV param-mapping joint should pin BOTH sides of D7's fix.**
**[RESOLVED 2026-11-29 — adopted as ruled; verified in tasks.md 6.1: the
joint extension "asserts the /series REQUEST LINE carries the SERVED param
after flow.toggleFacet (the MockWebServer request-line assertion idiom,
CollectionsWireJointTest.kt:347-360)".]**
The live defect is BrowseScreen.kt:1019-1020 writing `facet.key` while
BrowseFlow.kt:434 reads `selection["genre"]`. Task 6.1's named tests:
FacetsTest (wire shape only) and the CollectionsWireJointTest extension
("a declared cast/studio param rides /series") — the prose does not state
the joint drives the FLOW path (served FacetDto.param → flow.toggleFacet →
loadSerialGrid request line). **Recommended answer: pin in 6.1's contract
that the joint extension asserts the /series REQUEST LINE carries the
SERVED param after flow.toggleFacet (the MockWebServer line-assertion idiom
at CollectionsWireJointTest.kt:347-360), pinning writer and reader in one
test.**

**Q5 — Task 3.2's v4→v5 bump reds SIX existing tests its contract never
names** (original audit said five — correction below). Evidence in §4
rider 1. The register grammar requires a duty to match every test the task
edits by name; GATE 2 runs the full suite, so either way this surfaces red.
**Recommended answer: amend task 3.2 to name the version-assertion updates
("want 4" → "want 5") and add them to 3.2's verify -run pattern
(or restructure the assertions to `>=`-era checks); re-register is not
implicated since no receipt exists yet.**
**[RESOLVED-WITH-RESIDUAL 2026-11-29 — adopted as ruled for the five tests
the original audit listed (SeedV2, V1Upgrade, V2Upgrade, V3Upgrade, SeedV4
named in tasks.md 3.2; verify -run widened to seven family members,
validate --strict rc 0 post-edit). CORRECTION found by this sweep: the
original audit mis-attributed TestSerialModuleSeedV3's assertion lines
(:265-266, :281) to V2Upgrade and dropped SeedV3 from the list — the sixth
want-4 test (registry_serial_v2_test.go:257, fresh install) is named in
neither the amended 3.2 prose nor the widened -run pattern. Residual R1 in
§7.]**

**Q6 — Task 6.1's contract misses three android riders.**
**[RESOLVED 2026-11-29 — adopted as ruled; verified in tasks.md 6.1:
`FacetDto gains param: String = ""` (the default keeps BodyEpochTest.kt:229
compiling and IS the blank-param absence law), Fixtures.kt's facetsBody()
gains param members, and BodyEpochTest + RefreshTest / EpisodesTest /
PhotoFlowTest / RailLawTest are named as the touched test files (the
decoded param is additive — existing assertions stay green).]** Evidence in §4
rider 2: FacetDto.param needs a default value (compile-safety for
BodyEpochTest.kt:229; mirrors `values = emptyList()` and the blank-param
absence law), and fixtures.kt facetsBody() must gain param on its served
facets (the wire-faithful post-4.1 shape) or RefreshTest / EpisodesTest /
PhotoFlowTest / RailLawTest red under the absence law. **Recommended
answer: amend 6.1 to (a) declare `param: String = ""` on FacetDto and (b)
update facetsBody() to carry params, naming BodyEpochTest and the four
fixture consumers as touched test files.**

**PQ-1 (carried, not re-litigated)**: unknown declared key rejects at decode
— adopted per D5, deltas conform, proposal flags GATE 1 may override. No
surface contradiction: the vocabulary {genres, kind, status, cast, studio,
aired_on} is consistent across proposal PQ-1, design D2/D5, tasks 3.1, and
the library-facets delta. **[CONFIRMED 2026-11-29 — the human ruled PQ-1
stands as carried: reject at decode.]**

## 6. Waivers — what this audit could NOT check

- **Go/Kotlin/TS structural index**: the source map's only backend is
  python-graph; every Go grounding here is live-source grep at file:line
  (backend-honest `none in map` answers), not indexed caller graphs. The map
  confirmed currency (4efae17, CURRENT) and wrote the dep surface
  (.tmp/.dep_surface.json); caller completeness rests on `grep -rnw` sweeps,
  which for these symbols were exhaustive over internal/, cmd/, web/src,
  android/src.
- **Runtime behavior**: the AC-5 tick convergence and the RFC3339
  same-second watermark edge (service.go:24-39) are pre-existing postures
  taken from the design's verified citations — not re-probed live.
- **Operator-held adult module config**: lives in the alatoic DB, not the
  repo; the operator PUT's shape is taken from the artifacts (deploy-order
  constraint), unreadable here.
- **Register-time enforcement**: `wf pipeline register` has not run (it
  follows GATE 1 approval); the qa:-shape and duty-grammar verdicts above
  are read-level, not register-verified. The v5/test-name trap (Q5) is
  predicted from the grammar law, not observed at a refusing register.
- **Android composable rendering**: whether each of the four fixture-consumer
  tests actually asserts rendered chips (vs mere state) was not enumerated
  test-by-test; the risk statement in Q6 is conservative (fixing the fixture
  is correct under every reading).

## 7. Human resolutions

**GATE 1 rulings, recorded 2026-11-29 (confirmation sweep same day):**

- **Q1 → ADOPTED** — the early break keeps its constant at 3 and now covers
  the facts group (tasks.md 1.1 + design.md §facts-group contract amended;
  verified in place).
- **Q2 → ADOPTED** — AC-3 reworded to "serial surfaces change only by
  additive members — facts on the metadata block, param on the /facets facet
  objects" (verified in place).
- **Q3 → ADOPTED** — task 7.1 carries the served-wire byte-match assertion
  (served metadata vs /facets, byte-for-byte), inside TestDynamicFiltersJoint
  (verified in place).
- **Q4 → ADOPTED** — task 6.1 pins the /series request-line assertion after
  flow.toggleFacet, pinning both sides of the served-param fix (verified in
  place).
- **Q5 → ADOPTED for the five listed tests** — tasks.md 3.2 names SeedV2,
  V1Upgrade, V2Upgrade, V3Upgrade, SeedV4 (want-4 → want-5, updated in-task)
  and the verify -run widened to seven serial seed/upgrade family members;
  `openspec validate --strict` rc 0 post-edit (re-run by this sweep).
- **Q6 → ADOPTED** — FacetDto `param: String = ""` default, fixturesBody()
  gains param members, BodyEpochTest + the four fixture consumers named
  (verified in place).
- **PQ-1 → CONFIRMED** — stands as carried: reject at decode.

**Confirmation sweep verdict — RESIDUAL (one):**

- **R1 — TestSerialModuleSeedV3 is the sixth want-4 test and the amendment
  set misses it.** The original audit's Q5 mis-attributed SeedV3's
  assertion lines (registry_serial_v2_test.go:265-266 `!= 4` / :281
  stored-ver) to V2Upgrade, whose own want-4 is at :320 — so the planner's
  faithful fold of the five-list left SeedV3 (fresh-install seed test,
  :257) unnamed in 3.2's prose and absent from the widened -run pattern
  (`TestSerialModuleSeedV5|TestSerialModuleV4Upgrade|TestSerialModuleSeedV2|TestSerialModuleV1Upgrade|TestSerialModuleV2Upgrade|TestSerialModuleV3Upgrade|TestSerialModuleSeedV4`
  — seven of the eight family members). After the bump, SeedV3 reds in the
  full suite and its edit would be an unnamed-test violation at the grammar
  gate. Recommended answer (unchanged law): add TestSerialModuleSeedV3 to
  3.2's named-edits sentence and to the -run pattern (eight branches), or
  the implementer reds GATE 2's full suite on a test the duty never names.

Sweep scope held: only the amended sections and their new material were
re-read (tasks.md 1.1/3.2/6.1/7.1, design.md :104-106, proposal.md AC-3,
validate --strict re-run rc 0, the serial seed/upgrade test family
line-by-line); the answered questions were not re-derived. The register
follows on disposition of R1.

**R1 disposition — RESOLVED (final sweep verdict: CLEAN, 2026-11-29).**
R1 was folded by the planner; the narrow re-check verified on disk:
tasks.md 3.2 (line 18) now names all SIX want-4 tests — TestSerialModuleSeedV2,
TestSerialModuleV1Upgrade, TestSerialModuleSeedV3, TestSerialModuleV2Upgrade,
TestSerialModuleSeedV4, TestSerialModuleV3Upgrade — "whose want-4 becomes
want-5, updated in this task", and the verify line (line 19) carries eight
unique -run branches (SeedV5, V4Upgrade, SeedV2, V1Upgrade, SeedV3,
V2Upgrade, SeedV4, V3Upgrade) — exactly the six pre-existing family members
(grounded at registry_serial_v2_test.go :54/:144/:257/:298/:390/:478) plus
the two new tests. SeedV3 appears twice (prose + pattern); the duty now
matches every test the task edits by name — the register-grammar trap is
closed. No new material introduced by the edit (string-level fold of the
already-verified surface). All six questions + PQ-1 resolved; R1 resolved;
nothing open from this audit. The register may proceed.

**Post-verdict record correction (informational, 2026-11-29 — no new
sweep): the want-4 flip count is SEVEN, not six.** A seventh assertion
existed outside the swept file: `TestSerialModuleSeed` at
internal/module/registry_test.go:496-498 (want schema_version=4; verified
on disk). It surfaced empirically as task 3.2's package-run red at apply
and is handled the sanctioned way: NEW task 3.3 (tasks.md:21-22) flips
exactly that one test under the anchored duty
`go test ./internal/module -run 'TestSerialModuleSeed$'`; the register
re-ran at 11 tasks (10 authored + the machine git-check); a coder launch
applies it. Source of the miss: file-scoped grounding — the R1 family
sweep covered registry_serial_v2_test.go only; this is the declared
grep-grounding limit of §6 waiver 1 doing its work, not a new finding
class. The CLEAN verdict above stands for what it covered.
