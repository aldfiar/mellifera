# Design

## Context

The facet machinery is a fixed three-key, About-block-only machine: facet
keys are three string constants (`internal/browse/facets.go:22-26`), counting
reads only `resolver(lib, raw)["about"]` (`facets.go:78`), and the key→param
mapping is hardcoded client-side (`web/src/components/FacetChips.tsx:42-46`,
irregular `genres`→`genre`). The single-resolver law pins facet values to the
SAME resolver the About panel uses (`openspec/specs/library-facets/spec.md`,
binding: `internal/browse/service.go:74-78`, request-side re-run at
`cmd/mellifera/browse_wiring.go:224-303`). The adult namespaces carry facts
WITHOUT descriptions, so their facts never resolve today; `cast` already
resolves as its own group (`internal/naming/metadata.go:99-105`). The browse
RAM model already caches per-library facet aggregates with two refresh paths
(epoch-drift rebuild, watermark-walk targeted recompute —
`internal/browse/service.go:84-100,116-139,189-198`), so re-enrichment
already converges aggregates within one reconcile tick. The design draft
(`.tmp/dynamic-filters-design.md`, verified through the step-3 grill) is the
law this document pins into contracts.

## Goals / Non-Goals

**Goals:**

- Adult (and any) plugin facts become facet filters: cast, studio, genres in
  the operator's MVP declaration; aired_on machinery proven in tests.
- The implicit-trio default reproduces today's behavior byte-for-byte, so
  core + SPA + TV deploy with zero behavior change before the operator PUT.
- Zero per-key code paths in the SPA or TV chip lanes (served `param`
  drives both).
- The single-resolver law survives literally: one walk per document; the
  facet keys read pinned blocks of that one output.

**Non-Goals:**

- Doc-level cross-namespace union (group integrity forbids stitching; the
  union is library-level — same convention key = same facet bucket).
- euro-parser `series` and the javinizer `advisory` block (not convention
  keys — phase 2 non-goals, named beside each other).
- Range filters and Branch-B census discovery (phase 2 on this counting
  substrate).
- The operator PUT itself (not a task; the deploy-order constraint covers
  activation).

## Decisions

- **D1 — Facts as a fourth resolver group** (not a relaxed About carrier):
  `MetadataFor`'s output map gains `"facts"`; the carrier test is ANY fact
  key, `description` plays no role. Relaxing About instead was rejected: it
  changes the About panel's semantics (AC-3 risk). Serial byte-stability is
  structural: serial-parser (`title`, `season_episode`, `parsed_from`) and
  frame-grabber (`thumbnail`, `grabbed_at`) carry no fact key, so the facts
  winner IS the About winner on serial libraries.
- **D2 — The per-key block/extraction law is a core table, not config**: the
  declaration names keys (and params) only. Key → (block, extractor) is
  package law keyed on the convention key name — `genres`→(about,
  string-array), `kind`→(about, scalar), `status`→(about, scalar),
  `cast`→(cast, name-array), `studio`→(facts, scalar), `aired_on`→(facts,
  scalar). Putting block/extract into config was rejected: operators would
  have to know resolver internals, and the convention already pins the
  shapes. A key outside the vocabulary contributes nothing (defense in
  depth; decode rejects it first — PQ-1's adopted default).
- **D3 — Params join at the api/cmd closures; browse stays param-blind**:
  `browse.Facet{Key, Values}` is unchanged; `browse.Deps` gains ONE additive
  closure (`FacetKeys`, nil floor = implicit trio — the nil-safe posture and
  today's unwired-test behavior preserved). The API learns the param
  vocabulary through a cmd-built closure, never from module config directly
  (INV2: api imports nothing internal).
- **D4 — Mirrored reads in cmd matching (browse-scale precedent)**: the
  counting side (browse) and the matching side (cmd `facetCarries`
  generalization) each implement the same key law; browse exports no
  extraction helper (exported-surface budget). No-drift is pinned by the
  AC-2 byte-match tests and the itest joint.
- **D5 — Unknown declared key rejects at decode** (PQ-1's adopted default):
  a silently-floored declared key would serve no chips and no param, and the
  omission would be invisible; decode-time refusal matches `parseModule`'s
  error-on-bad-config behavior and the collision law's posture.
- **D6 — Serve-all MVP for cast values** (residual OQ2): counts are bounded
  by library size (~552 docs × ~10 entries ≈ low thousands — trivial RAM);
  top-N / search-within-facet stays a P3 follow-up.
- **D7 — TV reads the served param on BOTH sides** — which incidentally
  fixes a live defect: `FacetChipsRow` toggles by facet key (`"genres"`,
  `BrowseScreen.kt:1022`) while `loadSerialGrid` reads the param name
  (`selection["genre"]`, `BrowseFlow.kt:434`), so a picked genres chip never
  reaches `/series` today. Under the new law the selection map IS the
  param→value query map; no hardcoded mapping remains anywhere.
- **D8 — The `keys` chip prop becomes an endpoint-exclusion note**: the SPA
  renders served facets whose param the riding endpoint accepts;
  `/items` excludes `status` (the surviving pin), `/series` excludes
  nothing. Everything else is served-driven (AC-8).

## Interfaces

### The facts group contract (internal/naming)

- `metadataFactKeys` := `genres, score, kind, status, episodes, aired_on,
  studio` (studio added).
- `MetadataFor(raw json.RawMessage) map[string]any` — signature unchanged;
  the output map gains `"facts"`: `map[string]any{"source": <winner id>,
  <fact key>: <verbatim member>…}`. Carrier: the FIRST effectively-enabled
  chain namespace carrying ≥1 fact key (`verbatimMember` law — an empty
  string is absent); members are exactly that namespace's fact keys (honest
  partial); a namespace carrying none is skipped. The early break keeps its constant
  at 3 and now covers the facts group — about and episode are mutually
  exclusive per document (`metadata.go:51-74`), so at most three groups ever
  resolve.

### The browse key-set seam (internal/browse)

- `browse.Deps` gains: `FacetKeys func(libraryID string) []string` — the
  ordered declared facet keys for the library, resolved cmd-side from module
  config. Nil floor = the implicit trio (`genres, kind, status`) — nil-safe
  posture preserved, existing unwired tests stay green.
- `buildFacets(resolver, keysFn, docs)` / `countLibraryFacets` generalize
  from three fixed maps to per-declared-key extraction over the ONE resolver
  output (block per D2's table). `Facet`/`FacetValue` shapes unchanged;
  serving order unchanged (count desc, value asc; zero never materialized).

### The facetDTO + param wire shape (internal/api)

- `facetDTO` := `{key, param, values:[{value,count}]}` — `param` additive.
- `api.Deps.LibraryFacets` := `func(libraryID int64) (keys []string, params
  []string, values [][]string, counts [][]int)` — the params leg joins at
  the cmd closure (each served key mapped through the library's declaration).
- `api.Deps.FacetIDs` := `func(ctx, libraryID int64, filters
  map[string]string) (seriesIDs, itemIDs map[string]bool, err error)` —
  filters keyed by PARAM name.
- `api.Deps.FacetParams` (new) := `func(libraryID int64) map[string]string`
  — the param→key vocabulary for the library's module (implicit trio
  applied); nil/empty ⇒ no facet params.
- `parseFacetFilters(r, vocab)` collects `{param: value}` for present,
  non-empty query params in the vocabulary; all other params keep their
  existing meanings (unknown params stay ignored — today's posture). The
  `/items` handler drops `"status"` from the parsed set (the endpoint pin,
  successor of today's `facets.status = ""`). `facetFilter` unchanged.

### The filter_fields module decode contract (internal/module)

- Config member (module-level, optional):
  `"filter_fields": [{"key": "...", "param": "..."}]`.
- `Module.FilterFields []FilterField`; `FilterField{Key, Param string}`.
  Absent/empty ⇒ nil — stored config stays honest; the implicit-trio default
  is a resolution law applied cmd-side, never stored state. A declaration
  REPLACES the implicit set.
- Decode-time refusal (module keeps prior config): duplicate params; params
  in the reserved set `status, library, sort, path` — EXCEPT the
  canonical-param exemption: a trio key carrying its canonical param
  (`genres`→`genre`, `kind`→`kind`, `status`→`status` — the load-bearing
  implicit wire names) alone passes the reservation, while `library`,
  `sort`, `path` stay unconditionally reserved and any non-trio key claiming
  a reserved param refuses; a trio key mapped to a non-canonical param
  refuses; a key outside the vocabulary `genres, kind, status, cast, studio,
  aired_on` refuses (D5/PQ-1).
- `serialConfigJSON` gains the explicit trio and the serial module's schema
  version bumps with a v4→v5 promotion SQL (the established seed-upgrade
  pattern) so existing stores converge — behaviorally identical to the
  implicit default either way; the promotion proves the declared path in
  production before the operator PUT.

### The SPA contract (web)

- `FacetDTO` gains `param: string`; the `FacetKey` hardcoded union retires
  (served keys are strings); `FacetSelection` becomes a param-keyed record
  (`Record<string, string>`); listing-query builders append selected params
  from the record.
- `FacetChips` props: `facets?`, `exclude?: readonly string[]` (params the
  riding endpoint does not accept — MoviesBody passes `["status"]`,
  SerialsBody none), `active`, `onToggle(param, value)`. The `PARAM_OF` map
  dies; served-bytes-only and absence laws unchanged.

### The TV contract (android)

- `FacetDto(val key: String, val param: String, val values:
  List<FacetValueDto> = emptyList())` (mirrors the SPA DTO; blank param ⇒ no
  chips — the absence law).
- `Api.series(@Query("library") libraryId: Long, @QueryMap facetParams:
  Map<String, String> = emptyMap())` — the positional genre/kind/status
  params retire; `NextUp`/`PlayerInfo` callers are untouched (default).
- `FacetChipsRow` keys active/toggle by `facet.param`; `loadSerialGrid`
  passes the selection map straight through — the map IS the query.
- `CollectionsWireJointTest` extends to the declared-key mapping.

### The AC-5 joint (internal/itest)

- Tier-1 joint, real instances, no mocks: a contract-conformant stub plugin
  (the `externalstubbin` harness) emits euro-parser-shaped namespaces
  (`{title, studio, cast:[{name}], parsed_from}`) against an adult-module
  library whose module config declares cast/studio/genres; enrich merge →
  reconcile tick → `/facets` reflects the changed aggregates; the cast facet
  counts the `[{name}]` members; zero core code mentions any plugin id.
- Test: `internal/itest/dynamic_filters_joint_test.go::TestDynamicFiltersJoint`.

## Risks / Trade-offs

- [RFC3339 same-second watermark edge — two content updates within one
  second may race the watermark walk's `after` comparison (pre-existing
  posture, `internal/browse/service.go:24-39`)] → this change rides the walk
  without worsening it; recorded as residual OQ-1, not addressed here.
- [Mirrored key law can drift between browse counting and cmd matching] →
  the AC-2 byte-match tests (naming, browse, api) plus the itest joint pin
  both sides to the same fixtures; D4 keeps the mirrors to two, as today.
- [About-blast: a FUTURE description-carrying winner on an adult library
  changes the About panel and becomes the legacy trio's source] → the
  two-block law keeps facets correct either way; one line in the operator
  PUT note (operator-facing, outside this change's tasks).
- [Cast serve-all cardinality at much larger libraries] → serve-all MVP per
  D6; top-N is a P3 follow-up if a lane gets unwieldy.
- [Signature changes touch test wiring in four files] → both api/cmd tasks
  carry their consumer updates atomically (the blast radius is verified:
  `main.go:663,679`, `browse_wiring.go`, `browse_wiring_test.go`,
  `facets_test.go`, `browse_scale_joint_test.go`).

## Migration Plan

1. Deploy core + SPA + TV (one release): the implicit-trio default means no
   library changes behavior; serial stores converge on the explicit trio via
   the v5 promotion (behaviorally identical).
2. The operator PUT declaring the adult module's `filter_fields`
   (`cast→cast, studio→studio, genres→genre`) activates the adult facets —
   NOT a task of this change; ships second by the deploy-order constraint.
3. Rollback: revert the release (implicit default = pre-change bytes);
   removing `filter_fields` from the module config restores the implicit
   trio without a redeploy.

## Open Questions

- None blocking. Recorded residuals from the design draft (§8): the
  RFC3339 watermark edge (P3, pre-existing), cast serve-all vs top-N (P3),
  the About-blast operator note, and phase 2 (Branch B census + range
  filters activating aired_on and the advisory members). PQ-1 (unknown
  declared key) is adopted as decode-time rejection per D5; GATE 1 may
  override before approval.
