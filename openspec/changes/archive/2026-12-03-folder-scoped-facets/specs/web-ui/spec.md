# Spec Delta

## MODIFIED Requirements

### Requirement: Collection pages

The SPA SHALL serve `/collections/{id}` (auth-wrapped) as the per-collection
page: a header from `GET /api/v1/libraries` + `GET
/api/v1/libraries/{id}/summary` (name, pastel type badge, description, item
count, updated date — no root path, no status pills; an explicit empty state for
zero-item collections) and a body keyed by the library's `module_id`:

- `tv` (movies) — a card grid over `GET /api/v1/items?library={id}`,
  paginated limit/offset; each card renders the item's frame-grabber
  thumbnail from the media endpoint (thumb variant) when the document carries
  one, over the placeholder fallback, the served `display_name` as its title,
  and ONE muted dot-separated meta line from the parsed facts (resolution ·
  duration — the season/episode token is never rendered as a chip, the
  display name already carries it). A folder chip row from
  `GET /api/v1/libraries/{id}/folders?depth=2` sits above the grid (the
  photos lane's mount at depth 2): a chip pick is SERVER-side — `path_prefix`
  on the paged listing, never a client-side post-filter — and composes
  CONJUNCTIVELY with the facet chips (both ride the one request), a pick
  restarting the page at offset 0. The facet chips re-scope to the picked
  folder: the facets query carries the active folder — a named folder as
  `path_prefix`, the top-level chip as `top_level=true`, no folder sending
  neither param (the folders read's ride-only-when-set idiom) — and folds it
  into its cache key, so a folder pick fetches folder-scoped counts, All
  restores the library-wide read, and a chip that would empty the folder
  grid never renders (the served counts omit it); the serial body keeps
  its library-wide facets (no folder lane mounts there) and the photos
  body mounts no facet lane;
- `image` (photos) — a subfolder chip row from
  `GET /api/v1/libraries/{id}/folders?depth=2` (the movies lane's depth:
  server-side filtering — `path_prefix` for a named folder, `top_level` for
  root files — riding the paged listing; second-level prefixes serve as
  chips, the store's shallow-file rule keeping loose files under their folder
  entry and top-level files under the `""` entry) sits above a masonry
  grid of item tiles with capture-date footers; each tile renders the item's
  media from the media endpoint — thumb variant when the document carries the
  frame-grabber fact, else the original — over the ratio-correct placeholder
  fallback; a tile renders NO filename row and NO title row (the thumbnail is
  the photo's identity). The chip row renders in EVERY body state — loading,
  error, empty, and grid — the controls driving the listing's query never
  unmount behind the refetch they triggered (the movies lane's law);
- `serial` — a series grid from `GET /api/v1/series?library={id}` (the
  serials-library surface) whose cards open the series' episode flow; episode
  cards render the episode's frame-grabber thumbnail when the document carries
  one, over the placeholder fallback, and follow the Serial title fallback
  chains requirement;
- unknown module ids — the generic item grid, one card per item with the
  served `display_name` as its title.

No collection card surface SHALL render the raw system filename — the
filename stays reachable in the item's Technical details. Card titles follow
the surface-scoped floor rule of the Serial title fallback chains
requirement: a card hosting the management menu floors an empty-or-filename
`display_name` to the extension-less stem plus a muted "Not identified"
marker; a card without the menu (the generic grid) floors to the stem with NO
marker; photo tiles render no title at all. No menu-bearing card (the
rename/identify/refresh menu hosts) and no series or episode card renders a
lifecycle status pill. Items whose documents carry no resolvable media fact
keep their placeholders — never a broken-image state. The shared empty,
loading, and error states, the pagination controls, and the metadata-fidelity
rules (verbatim values, per-source namespaces) SHALL apply to every layout.

#### Scenario: Movies collection page

- **WHEN** the operator opens `/collections/{id}` for a `tv` library
- **THEN** the page renders the collection header and a paginated card grid whose cards show the served `display_name` and ONE muted dot-separated meta line (resolution · duration), and no card carries the raw filename, an `SxxExx` chip, or a lifecycle status pill — the filename stays reachable in the item's Technical details

<!-- wf:probe id=1f07de8991d99bb5 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Movies folder chips filter server-side and compose with facets

- **WHEN** the operator opens a movies collection, picks a folder chip, then picks a facet chip
- **THEN** one `/items` request carries both `path_prefix` and the facet param and the page restarts at offset 0, a folder chip picked alone pages exactly that folder — the chip's count is the stream's total — and no filter ever post-filters the page client-side

#### Scenario: Facet chips re-scope to the picked folder

- **WHEN** the operator opens a movies collection, picks a folder chip, and the facets read for that folder arrives
- **THEN** the facets request carried the folder's filter (`path_prefix` for a named folder, `top_level=true` for the top-level chip, neither for All), the rendered chip counts are the folder-scoped ones, picking a facet chip still rides the ONE `/items` request beside the folder param, and All restores the library-wide chips

#### Scenario: Photo tiles render no filename row

- **WHEN** the photos masonry renders tiles for items with and without a capture date
- **THEN** every tile renders no filename row and no title row, the capture-date footer appears only when a date exists, and the tile's accessible name no longer carries the raw filename

<!-- wf:probe id=7c2cd6378fdab521 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Episode cards collapse the chip row into the meta line

- **WHEN** the episode flow renders cards whose documents carry season/episode facts, a resolution, and a duration
- **THEN** each card shows ONE muted dot-separated meta line (resolution · duration) with no `SxxExx` chip — the display name already carries the season and episode — and no status pill

<!-- wf:probe id=9cc379d7c17f9ed1 -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Generic grid floors an unnamed item to the stem

- **WHEN** the generic item grid renders an item whose served `display_name` is empty or equals the item's relative_path final segment, beside an item with a real `display_name`
- **THEN** the unnamed card's title renders the extension-less stem with NO "Not identified" marker — the surface hosts no menu — and the named card renders its `display_name` verbatim

<!-- wf:probe id=ba089b33b54631fd -->
```bash
set -e
cd web && npx vitest run src/pages/collections/Collection.test.tsx
```
<!-- /wf:probe -->

#### Scenario: Photos collection page with subfolder chips

- **WHEN** the operator opens a photos collection and picks a subfolder chip
- **THEN** the paged masonry listing carries the folder server-side — `path_prefix` for a named folder, `top_level` for root files — at offset 0 with no client-side post-filter, and the chip row renders from `GET /api/v1/libraries/{id}/folders?depth=2`

<!-- wf:probe id=b44fac0b43f4f086 -->
```bash
set -e
grep -q 'folders' web/src/pages/collections/Collection.tsx
grep -q 'masonry' web/src/pages/collections/Collection.tsx
```
<!-- /wf:probe -->

#### Scenario: Photos chip row persists across body states

- **WHEN** the photos listing moves through its loading, error, empty, and grid states — the initial fetch, a failed fetch, a folder filter with no matches
- **THEN** the subfolder chip row renders in every one of them — the controls driving the query never unmount behind the refetch they triggered

#### Scenario: Serial collection page lists series

- **WHEN** the operator opens a serial collection
- **THEN** the page renders one card per series from `GET /api/v1/series?library={id}` linking into the series' episode flow

<!-- wf:probe id=df3ca14e8db184a5 -->
```bash
set -e
grep -q 'series' web/src/pages/collections/Collection.tsx
```
<!-- /wf:probe -->

#### Scenario: Tiles and cards render real media with a placeholder fallback
- **WHEN** a photos masonry, a movies grid, and a serial episode flow render items whose documents carry resolvable media facts alongside items that carry none
- **THEN** tiles with a resolvable fact render an image loaded through the authenticated media fetch and items without one keep the ratio-correct placeholder — never a broken-image state

<!-- wf:probe id=5c27ecc8715cde3b -->
```bash
set -e
grep -qE 'itemMedia|/media' web/src/lib/api.ts
grep -q '<img' web/src/pages/collections/Collection.tsx
grep -qE 'itemMedia|/media' web/src/pages/collections/Collection.tsx
```
<!-- /wf:probe -->
