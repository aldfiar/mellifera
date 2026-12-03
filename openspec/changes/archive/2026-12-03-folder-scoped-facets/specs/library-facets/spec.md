# Spec Delta

## MODIFIED Requirements

### Requirement: Library facets endpoint

The API SHALL expose `GET /api/v1/libraries/{id}/facets` (browse group,
admin+client) returning `{"facets":[{"key":<served key>,
"param":<served param>,"values":[{value,count}…]}]}`. The facet KEY SET SHALL
be the library's module `filter_fields` declaration; a module with no
declaration SHALL serve the implicit trio — `genres` (param `genre`), `kind`
(param `kind`), `status` (param `status`) — byte-identical to the
pre-declaration behavior. Each facet key SHALL read exactly ONE block of the
ONE resolver output the About panel serves, pinned per key: the implicit trio
read the About block; `cast` reads the cast block's `name` members; `studio`,
`genres`, and `aired_on` read the facts block. Facet values SHALL be the
document facts rendered verbatim (never transliterated, re-cased, or
fabricated) with per-value counts. Without a folder filter the counts SHALL
be the prebuilt per-library aggregates, computed at rebuild time by running
the SAME metadata resolver the About panel uses — never a divergent
namespace walk. With a folder filter the counts SHALL be computed per
request by running the SAME resolver over the SAME facet corpus — the
module's grain (series documents for serial modules, live item documents
otherwise, tombstones never counting) — narrowed to the folder by the
path filters below, so a folder-scoped chip count and the folder-filtered
`/items` grid answer from the same slice of the library; the same-resolver
law extends to the facts and cast blocks of that one output: a facet's
values are always values of the SAME resolver output the served metadata
blocks come from. The endpoint SHALL accept the folder filters as query
params — `path_prefix` (a relative folder path) and `top_level` (root
files only) — parsed by the SAME law `/items` applies: leading and
trailing slashes trimmed, a slash-only value, an interior-empty/`.`/`..`
segment, or both params at once SHALL serve the canonical 400
`bad_request` exactly as `/items` serves it. `path_prefix` selects the
corpus rows whose relative path is the folder itself or under it
(a series folder AT the picked prefix carries its own episodes' facets);
`top_level` selects the rows with no folder segment at all. A document
whose pinned block carries no usable value for a key SHALL contribute
nothing to that key (an honest partial; the facet side owns the
usable-value test — a non-empty string counts, a cast entry counts its
non-empty string `name`, a non-conforming entry floors). A facet key with
no carriers SHALL be absent from the response; a value counted zero SHALL
be omitted — per request scope, so a value no in-folder document carries
is never served for that folder; a declaration whose keys resolve no
values anywhere SHALL serve an empty facet list — never an error. A photo
library SHALL return an empty facet list (honest absence). Facet serving
SHALL be visibility-conjunct to the calling viewer — a library outside the
caller's visible set serves like every other denied library-scoped view:
no counts, no keys, no existence leak. The restricted floor composes
before counting: a non-admin caller's visible set excludes restricted
libraries, so their documents contribute nothing to any served facet
count, and a genre carried ONLY by restricted documents yields no chip
anywhere (counted zero → omitted — the shipped zero-omission law holding
by mechanism). The serving order SHALL stay count descending, value
ascending within a tie, and each facet carries the declared param its
module names (the trio their canonical params).

#### Scenario: Facet values match the About panel

- **WHEN** a series' About panel shows genres from its winning namespace and
  its library's facets are fetched
- **THEN** every About-shown genre appears among the library's genre facet
  values, counted from the same resolver's output

#### Scenario: Description-only namespace contributes no genres

- **WHEN** a series' document carries an earlier namespace with a synopsis but
  no genres, and a later namespace carries genres
- **THEN** the facet counts read the genres from the namespace the About
  resolver resolves — never the first namespace that merely exists

#### Scenario: Photo library is honestly empty

- **WHEN** the facets of a photo library are fetched
- **THEN** the response is 200 with an empty facet list — no fabricated keys

#### Scenario: A library outside the viewer's visible set serves nothing

- **WHEN** a viewer without the grant on a media library fetches that
  library's facets
- **THEN** the response serves like every other denied library-scoped view —
  no counts, no keys, no leak of the library's facet existence

#### Scenario: New keys match the facts and cast blocks of the same walk

- **WHEN** a declared module's documents resolve facts (studio, genres) and
  cast blocks from their winning namespaces, and the library's facets are
  fetched alongside the served metadata of a document
- **THEN** every served cast value is a `name` member of that document's
  served cast block, every served studio value is that document's served
  facts member's studio — all counted from the ONE resolver output, with no
  second namespace walk anywhere

#### Scenario: A declared key with no carriers is honestly omitted

- **WHEN** a module declares cast among its filter_fields but its documents
  carry no cast anywhere
- **THEN** the response omits the cast key entirely and serves the remaining
  declared keys — 200, never an error, never an empty value list

#### Scenario: A declaration whose keys resolve nothing serves an empty success

- **WHEN** a module declares filter_fields whose keys resolve no usable
  values on any document in the library
- **THEN** the response is 200 with an empty facet list — the same honest
  emptiness as a photo library, never an error body

#### Scenario: A restricted-only genre yields no chip

- **WHEN** a non-admin caller fetches a visible library's facets while a genre value exists only in a restricted library's documents
- **THEN** no chip carries that value — restricted documents contribute zero to every served count and a zero-count value is omitted — while the admin caller's facet set includes it

#### Scenario: Folder-scoped counts aggregate over the folder

- **WHEN** a library's facets are fetched with `path_prefix=vr/japan-style`,
  where the in-folder documents carry genre values the whole-library
  aggregates also count
- **THEN** every served count is the number of in-folder facet-grain
  documents carrying that value — series folders at the picked prefix count
  their own documents — and a value the whole library serves but no
  in-folder document carries is absent from the response

#### Scenario: Top level re-scopes to its own aggregation

- **WHEN** a library's facets are fetched with `top_level=true`
- **THEN** the counts aggregate over exactly the facet-grain rows with no
  folder segment in their relative path — never the library-wide counts

#### Scenario: The folder parse inherits the items law

- **WHEN** a facets request carries a slash-only `path_prefix`, a prefix
  with a `.`/`..`/empty segment, or `path_prefix` together with
  `top_level=true`
- **THEN** the response is the canonical 400 `bad_request` with the same
  messages `/items` serves for the same inputs

#### Scenario: No folder param serves today's aggregates verbatim

- **WHEN** a facets request carries neither `path_prefix` nor `top_level`
- **THEN** the response is the prebuilt per-library aggregate serve — the
  rebuild-time counts, order, and shape byte-identical to the pre-change
  endpoint
