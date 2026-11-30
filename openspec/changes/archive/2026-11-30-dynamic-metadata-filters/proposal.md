# Proposal

## Why

Plugins parse rich metadata (cast, studio, genres, aired dates) into per-plugin
namespaces, but the facet machinery is a fixed three-key, About-block-only
machine — the adult library's description-less facts never surface as filters,
and every new filterable key costs core and SPA code paths. The browse RAM
model already caches per-library facet aggregates and refreshes them within one
reconcile tick on re-enrichment (verified: `internal/browse/service.go:84-100`,
`:189-198` on the worktree @ f67645d), so what is missing is (a) a resolver
path that surfaces facts without a description carrier, (b) typed counting for
more than three keys, and (c) a declared, dynamic key set crossing to wire and
UI without per-key code.

## What Changes

- **media-data-convention**: `studio` joins the convention's series field
  vocabulary; a new **facts group** resolves WHOLE from the first
  effectively-enabled chain namespace carrying at least one fact key —
  independent of `description` (the adult unlock, never stitched); the served
  metadata block gains the additive `facts` member; a facet-side usable-value
  law for cast entries (a non-empty string `name` counts; non-conforming
  entries floor to absent).
- **library-facets**: the facet key set becomes a module-level
  `filter_fields` declaration (beside the per-binding `display_fields`
  precedent) with the **implicit-trio default** `{genres→genre, kind→kind,
  status→status}` — an absent declaration reproduces today's behavior
  byte-for-byte; the **two-block facet law** with per-key block source pinned
  (legacy trio → the About block, unchanged; `cast` → the cast block's `name`
  members; `studio`/`genres`/`aired_on` → the facts block); the wire's
  `facetDTO` gains an additive `param` (solving the irregular
  `genres`→`genre` mapping honestly); `/series` and `/items` accept declared
  params additively — one value per param, conjunct across keys, `status`
  reserved module-wide (the `/items` enrichment-lifecycle pin).
- **Go core**: `internal/naming` facts group; `internal/browse` typed counting
  (multi-value object arrays, scalar strings, arrays of strings) with the key
  set crossing the `browse.Deps` seam; `internal/api` wire + generalized
  filter params; `cmd/mellifera` closures join module config (browse stays
  param-blind); `internal/module` decodes `filter_fields` under the collision
  law.
- **SPA**: the served `param` drives the chip lane (the hardcoded `PARAM_OF`
  map retires); `FacetSelection` re-keys to a param-keyed record; Collection
  bodies render every served facet whose param the riding endpoint accepts.
- **TV — user ruling, IN SCOPE**: the android `FacetDto` gains `param`;
  `FacetChipsRow` and the `/series` conjunct builder read the served param
  instead of hardcoded key mapping.
- **aired_on is MACHINERY-ONLY — user ruling**: its counting path and filter
  matching carry tests; the operator's MVP declaration set is cast, studio,
  genres (aired_on activates with phase-2 range filters).
- **Deploy order (constraint)**: core + SPA + TV ship first — the
  implicit-trio default changes nothing anywhere; the operator's module-config
  PUT declaring the adult facets ships SECOND. The operator PUT itself is NOT
  a task of this change.
- **Non-goals**: doc-level cross-namespace union (the group-integrity law
  forbids stitching; the union is LIBRARY-level — same convention key = same
  facet bucket across docs); euro-parser's `series` and the javinizer
  `advisory` block (not convention keys — phase 2, beside each other in the
  non-goal set); range filters and per-key census discovery (Branch B —
  phase 2 on this counting substrate).

## Capabilities

### New Capabilities

(none — both deltas modify existing capabilities)

### Modified Capabilities

- `media-data-convention`: `studio` added to the series vocabulary; the facts
  group added to the group-integrity law (first fact-carrying namespace wins
  WHOLE, `description` plays no role, members never stitch); the served
  metadata block carries the additive `facts` member; the cast usable-value
  law for facet-side consumers.
- `library-facets`: the facet key set is the module `filter_fields`
  declaration with the implicit-trio default; the two-block law with per-key
  block source pinned; a per-key `param` on the served facets and declared
  filter params on the listings; the collision law (unique params, reserved
  set, canonical trio params); the same-resolver law restated over the ONE
  walk's facts/cast output.

## Impact

- **Code**: `internal/naming/metadata.go` (facts group, `metadataFactKeys` +
  `studio`); `internal/browse/facets.go` + `service.go` (typed counting, Deps
  key-set seam); `internal/api/facets.go` + `router.go` + `handlers.go`
  (facetDTO `param`, params leg, vocabulary-driven filter parsing); 
  `cmd/mellifera/browse_wiring.go` (declaration resolution + closures);
  `internal/module/registry.go` (decode + serial seed trio);
  `web/src/lib/api.ts`, `web/src/lib/queries.ts`,
  `web/src/components/FacetChips.tsx`,
  `web/src/pages/collections/Collection.tsx`;
  `android/.../net/Dtos.kt`, `net/Api.kt`, `browse/BrowseFlow.kt`,
  `browse/BrowseScreen.kt`, `joint/CollectionsWireJointTest.kt`;
  `internal/itest/` (the AC-5 joint).
- **Evidence (verified on the worktree @ f67645d)**: facet keys and counting —
  `internal/browse/facets.go:22-26,:72-116`; resolver groups —
  `internal/naming/metadata.go:16-19,:26,:83-105`; Deps seam —
  `internal/browse/service.go:48-85`; wire DTO + filters —
  `internal/api/facets.go:40-43,:100-156`; Deps closures —
  `internal/api/router.go:112-119`; endpoint call sites —
  `internal/api/handlers.go:1004-1006,:1381`; cmd matching —
  `cmd/mellifera/browse_wiring.go:224-303`; module decode + seed —
  `internal/module/registry.go:224,:254,:1068-1115`; SPA types + chips —
  `web/src/lib/api.ts:684-714`, `web/src/components/FacetChips.tsx:15-17,:42-46`;
  Collection arms — `web/src/pages/collections/Collection.tsx:434,:1134,:1651`;
  TV state + mapping — `android/src/main/java/tv/mellifera/browse/BrowseFlow.kt:141,:432-437`,
  `BrowseScreen.kt:520,:1019`, `net/Dtos.kt:89`.
- **Wire**: `GET /libraries/{id}/facets` gains `param` per facet (additive);
  `/series` and `/items` accept declared facet params additively. No breaking
  wire change — the implicit default reproduces today's bytes, and `status`
  on `/items` stays pinned to the enrichment-lifecycle filter.
- **Surface finding (verified)**: the TV lane's current key-vs-param handoff
  is inconsistent — `FacetChipsRow` toggles by facet key (`"genres"`,
  BrowseScreen.kt:1022) while `loadSerialGrid` reads the param names
  (`selection["genre"]`, BrowseFlow.kt:434) — so the irregular
  `genres`→`genre` mapping already bites the TV lane today (a picked genres
  chip never reaches the `/series` query). The served-`param` law resolves
  this structurally: both sides read the served param, no hardcoded mapping
  remains.
- **Dependencies**: none added — Go stdlib, existing npm/gradle toolchains.
  The dependency-surface check (`wf index surface`) lists only the wf
  tooling's own Python packages; nothing authored here leans on a
  surface-listed or unlisted API outside the verified in-repo seams.

## Acceptance Criteria

- **AC-1** — A viewer filters the adult library by cast, studio, and genres
  values derived from plugin namespaces, with counts; the filtered listing
  matches the chips. Zero core code mentions any plugin id.
- **AC-2** — Two pinned joints, ONE walk: the legacy trio's facet values
  byte-match the About panel's facts; the new keys' values byte-match the
  served facts/cast blocks of the same resolver output. No second namespace
  walk anywhere.
- **AC-3** — Serial libraries' facet VALUES and About panels stay
  byte-identical; serial surfaces change only by additive members — `facts`
  on the metadata block, `param` on the `/facets` facet objects.
- **AC-4** — Honest absence: no carrier ⇒ no key; zero-count values never
  served; photo libraries still serve `{"facets":[]}`; a declaration whose
  keys resolve nothing serves an empty (not erroring) list.
- **AC-5** — Re-enrichment that changes plugin metadata updates that
  library's aggregates within one reconcile tick, no restart (the existing
  watermark path exercised for facts/cast keys).
- **AC-6** — Composition + scope: filters compose with library/sort/visibility;
  unknown value ⇒ 200 empty; invisible library ⇒ 404, no leak; `/items`
  rejects only `status` among facet params.
- **AC-7** — MVP typing proven in production declaration: multi-value list
  (cast), plain string (studio), array-of-strings via facts (genres);
  aired_on machinery proven in tests only.
- **AC-8** — The chip lane renders ANY served key via the served param
  without per-key web code paths (component test with a synthetic
  `{key:"studio", param:"studio"}`).

## Proposal Questions

- **PQ-1 — A `filter_fields` declaration naming a key outside the facet-key
  vocabulary** (`genres`, `kind`, `status`, `cast`, `studio`, `aired_on`):
  reject at decode (recommended — a silently-ignored declared key serves no
  chips and no param, and the omission would be invisible and confusing;
  decode-time rejection matches the collision law's posture and
  `parseModule`'s existing error-on-bad-config behavior), or floor silently
  (honest absence). The deltas below adopt the recommended default; GATE 1
  may override.
