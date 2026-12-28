# Mellifera API Reference

> Scope: the current HTTP edge of the single Go binary. Grounded in
> `internal/api/{router,handlers,playback,playback_events,parsers,middleware}.go`,
> `internal/web/{web,swagger}.go`, `internal/stream/{doc,describe,codecs,pack,master}.go`,
> `internal/refusal`, `internal/enrich/state.go`, `internal/api/{identify,source_admin,plugin_admin}.go`, and `cmd/mellifera/main.go`. Authoritative design:
> `docs/architecture.md` (§2 protos, §3.1 document model, §7.3 restart, §9.1
> schema, §11.5 Principal, §11.6 errors); behavioral requirements:
> `openspec/specs/` (scan-library, plugin-pipeline, async-enrichment,
> image-enrichment, web-ui, serial-library, media-serving, playback-progress,
> packaged-playback, parser-display). Operations (env
> knobs, build, plugins, async queue):
> [`operator-runbook.md`](operator-runbook.md).
>
> Consolidated 2026-10-06 from the per-feature references that shipped with
> scan-library → plugin-pipeline (Phase A) → async-enrichment (B1) → web-ui
> (Phase 1/2a); re-actualized 2026-10-09 for web-ui 2b+2c → serials-library →
> web-ui-phase-3 → media-preview; re-actualized 2026-10-10 for packaged-playback
> + element-pages; re-actualized 2026-10-31 for playback-capability-gate
> (the descriptor's `codecs`, the play retry's 400 refusal family, the
> `device-cannot-decode` beacon); re-actualized 2026-11-01 for
> pack-manifest-audio (the play URL now serves a lane-composed RFC 8216
> master playlist — video variants under `rend0/` — and the legacy
> read-side codecs composition); **partially re-actualized 2026-11-10 for
> tmdb-enrichment** (the two new routes + the aggregate's secret verdicts/
> redaction only — the file's total-path reconciliation is a separately
> seeded docs pass; the committed openapi carries 69 paths while §2's
> narrative still lags); re-actualized 2026-12-02 for adult-gate-rebase
> (the PATCH `restricted` floor + the visibility-explain surface — still
> partial, the path-count reconciliation remains the seeded docs pass);
> the per-feature records live in git history
> and `openspec/changes/archive/`.

## 1. Surfaces and authentication

| Surface | Auth | Serves data? |
|---|---|---|
| `/` (SPA shell) | **public** | no — static HTML/JS only |
| `/assets/*` (hashed JS/CSS) | **public** | no — static assets (`immutable`, 365d) |
| `/openapi.yaml`, `/openapi.json` | **public** | no — the API contract (no row data) |
| `/docs/` (Swagger UI, `swaggo/http-swagger`) | **public** | no — static UI (calls `/openapi.json`) |
| `/media`, `/media/*` (packaged-playback) | **media-token** | yes — fMP4-HLS playlists + segments, direct originals with `Range` (HMAC media token, cookie-first + query fallback, 4 h — never the admin secret; `packaged-playback` spec) |
| `/api/v1/*` (all data) | **role-gated** | yes — `Authorization: Bearer <token>` |

Every `/api/v1` route requires the admin bearer token. A missing, malformed, or
wrong token yields `401` with the canonical error body and the handler is never
invoked:

```json
{ "error": { "code": "unauthenticated", "message": "missing or invalid admin token", "retryable": false } }
```

A valid token resolves a `Principal{Role}` into the request context
(arch §11.5): a valid **admin** token → `RoleAdmin` (everything). `RoleClient`
exists and the browse routes admit admin+client, but no resolver mints client
tokens yet (the D18 multi-user swap point). Handler groups
(`internal/api`): **browse** = admin+client (the read-only views plus the
viewer actions — `PUT /progress/{item_id}`, `GET /items/{id}/playback`,
`POST /items/{id}/play`); **admin** = admin-only
mutating + liveness (library create/edit/scan, the item parser-attachment
endpoints, `GET /admin/status`). Handlers never fork on `Role`.

## 2. Endpoints

All routes are mounted under `/api/v1` (`internal/api/router.go`) — 17 paths
(18 registrations: `HEAD /items/{id}/media` is served beside its GET). Handlers
are pure delegation: parse → call ONE domain function → write the response
(ai-arch §3). Several handlers read cmd-built closures instead of domain packages
(the INV2 anti-corruption seams, each nil-safe with a defined degradation):
`Status` (`/admin/status`, nil → `503`), `Playback`/`Play` (packaged-playback,
nil → `503`), `ModulePresentation` (nil → the `module` block is omitted), and
`PluginCapabilities` (nil → parser validation is skipped); tmdb-enrichment adds
the source-search/identify trio and the module-binding-options write (below —
all nil-safe Deps closures, the unconfigured-source classification riding the
`internal/sourcestate` sentinel leaf).

### `POST /api/v1/libraries` — create a library

```json
{ "module_id": "tv", "root_path": "/media/TV", "display_name": "TV" }
```

- `module_id` names a module config row (the seeded `tv` and `image` modules
  exist at startup); `root_path` is the scan root; `display_name` is a label.
- Success: `201 Created` with the library. Errors: `400 bad_request`;
  `500 internal_error` (retryable).

### `POST /api/v1/libraries/{id}/scan` — trigger a scan (non-blocking)

- Success: `200 OK` with the scan result — returned as soon as discovery has
  **persisted every item at `status:"pending"`**. Enrichment is **not awaited**:
  the background worker pool drains it (see §4). Soft per-file probe failures do
  not abort the scan — they are aggregated into `warnings`. Hard failures
  (library/module/scanner unresolvable, stream error, cancelled context) return
  the error with a partial result.
- Observe progress by polling `GET /api/v1/items` with `?status=` (§4).

```json
{ "library_id": 1, "discovered": 12, "persisted": 11, "warnings": [] }
```

### `GET /api/v1/libraries` — list libraries

`200 OK` with `{"libraries":[{ "id":1, "module_id":"tv", "root_path":"/media/TV",
"display_name":"TV", "description":"" }]}`.

### `GET /api/v1/libraries/{id}` — fetch one library (browse group)

`200 OK` with the bare library DTO plus the ADDITIVE `module` presentation
block (element-pages):
`{…,"module":{"identity_fields":["title","year"],"parsers":[{"id":"tv-parser",
"capability":"default","display_fields":[…]},…]}}`.
`identity_fields` names the element page's mandatory identity badges;
`parsers` is the ordered parser chain — the stored per-library chain when one
was set via `PATCH …parsers`, else the module seed config's order — each entry
carrying its `display_fields` declaration (the footer render order, config
data per `parser-display`). The block comes from the `Deps.ModulePresentation`
closure built in `cmd/mellifera` over `module.Registry`; a nil closure serves
the row without the block (the SPA degrades, never errors). `404` for an
unknown id. List/create/patch responses never carry the block.

### `PATCH /api/v1/libraries/{id}` — edit a library (admin-only)

Body carries only the fields being changed (Go decodes pointers; an absent
field stays unchanged): `{"display_name":"…","description":"…"}`.
`root_path`/`module_id` are immutable — including them is `400 bad_request`;
`404` for an unknown id. Success: `200 OK` with the updated library.

Optional ordered `parsers` (element-pages): a PRESENT list replaces the
library's parser chain — FULL replacement, order defines the footer group
order and the enrichment-queue priority. An explicitly EMPTY list is
`400 bad_request` (a chain is reordered, never cleared — the module seed's
chain is the floor); an unknown or non-parser plugin id (serves neither
`scanner` nor `metadata_source`) is `400` via the `Deps.PluginCapabilities`
closure; validation runs BEFORE any write, so a rejected body leaves the row
and chain untouched. A nil `parsers` field changes nothing.

Optional `restricted` (adult-gate-rebase): the per-library visibility floor.
`true` marks the library restricted — an admin viewer sees it everywhere;
every non-admin viewer (user or legacy device, in account and zero-user modes
alike) gets the same unknown-`404`/empty answers as for a library that does
not exist, and group grants do NOT lift the floor. An absent field stays
unchanged; an explicit `false` clears it. Library responses carry the flag
(`restricted` on the library DTO). Diagnostic:
`GET /api/v1/admin/visibility-explain` reports `restricted_floor`.

### `GET /api/v1/libraries/{id}/summary` — items count + last update

Constant-time aggregate (no row scan): `200 OK` with
`{"library_id":1,"items":12,"updated_at":"2026-10-08T10:00:00Z"}` (`updated_at`
is `""` for a library with no items); `404` for an unknown library.

### `GET /api/v1/libraries/{id}/folders` — folder prefixes

Optional `depth` query param (integer, default `1`; absent, non-integer, or
negative ⇒ `1`; capped at `5`). `depth=1` returns
`{"folders":[{"path":"Season 1","items":8},{"path":"","items":3}]}`
— depth-1 subfolder prefixes path-sorted with item counts; top-level files
report `path:""`. `depth=N > 1` descends N levels via recursive CTE —
shallow files group under their folder segment. `404` for an unknown library.

### `GET /api/v1/libraries/{id}/facets` — a library's facet aggregates

`200 OK` with `{"facets":[{"key":"genres","param":"genre","values":[{"value":"Action","count":12}]}]}`
— only keys some document carries (honest absence), values sorted count desc
then value asc. Without folder params this serves the prebuilt per-library
aggregate. Two optional folder params, same semantics as on
`GET /items`:

- `path_prefix` (string) — restrict the counts to items whose `relative_path`
  is under this folder (leading/trailing slashes trimmed, `.`/`..` segments
  rejected).
- `top_level` (boolean) — restrict counts to items with no subfolder;
  mutually exclusive with `path_prefix`.

A malformed combination (`path_prefix` + `top_level`, `.`/`..` or empty
interior segments) is `400 bad_request` with the same messages as
`/items`, parsed before the viewer check. With either param present the
server re-aggregates over just that folder's items at serve time — counts
consistent with the folder-filtered grid (a serve-time walk failure floors
to empty facets, `200` not an error). The endpoint is `503 unavailable`
when its facet closures are unwired. Viewer-scoped like the browse group:
an invisible library is `404 not_found`. The SPA sends the folder params on
movies libraries only (serials have no folder lane, photos no facet lane).
(Facet *filters* on listings — the `param` names above as query params —
filter `GET /items` and `GET /api/v1/series`; NEITHER listing takes a
facet-`status` param — `status` is pinned to the enrichment-lifecycle
filter on both grids. See the browse-scale notes.)

### `GET /api/v1/items?library={id}&status=&limit=&offset=` — list/filter items

- `library` (required, integer), `limit` (default `50`, capped at `200`),
  `offset` (default `0`), `status` (optional lifecycle filter — §4; absent or
  empty ⇒ all; an unknown value matches no rows, it is not an error).
- **Ordering (recommendation-sorting).** The scored default: recommendation
  score descending, ties by the served `display_name` ascending then id.
  `sort=path` restores the store's path order; any other `sort` value is
  `400 bad_request`. Each row carries `rec_score` (number, omitempty — absent
  when unscored or zero; present only under the scored default). Photo-module
  libraries (`module_id: "image"`) always serve path order regardless of
  scores; `GET /series/{id}/episodes` keeps its narrative order.
- `400 bad_request` on a non-integer `library`; `500 internal_error`
  (retryable). Each item:

```json
{
  "id": "itm_1_<file_id>",
  "module_id": "tv",
  "library_id": 1,
  "file_id": "<file_id>",
  "relative_path": "Show.Name.S01E02.1080p.mkv",
  "media_type": "tv",
  "document": { "file_id": "...", "module_type": "tv", "schema_version": 1,
                "parsed": { "title": "Show Name", "season": 1, "episode": 2 },
                "ffprobe": { "...": "..." },
                "sources": { "tv-parser": { "title": "Show Name", "season": 1, "episode": 2 } },
                "_provenance": { "title": { "plugin_id": "tv-parser", "confidence": 1.0 } },
                "_view": { "title": { "value": "Show Name", "source": "tv-parser" } },
                "_stages": [ { "stage": "metadata_source", "plugin_id": "tv-parser",
                               "status": "ok", "advanced_to": "ready" } ] },
  "schema_version": 1,
  "status": "ready"
}
```

> `id` is the deterministic composite `itm_<libraryID>_<fileID>` — idempotent
> re-scan maps a file back to the same item. `document` is opaque bytes on the
> wire (`json.RawMessage`); §5 explains its internal keys.

### `GET /api/v1/items/{id}` — fetch one item

`200 OK` with the same item shape as above; `404` with
`{"error":{"code":"not_found", ...  "retryable":false}}` when absent.
Additive (element-pages): `extra_parsers` — the item's element-attached
parser ids in attachment order (`[]string`, absent until a first attachment).
Populated ONLY by this detail handler; the listings stay N+1-free.

### `PUT /api/v1/items/{id}/parsers` — replace an item's parser attachments (admin-only)

Body: `{"parsers":["tv-parser","anitomy"]}` — the FULL replacement attachment
list, in order (element-pages). An empty (or missing) array clears the
attachments entirely (`DELETE` is the named affordance for that). Validation
is the parse step, BEFORE any write: an unknown plugin id or one serving
neither `scanner` nor `metadata_source` is `400 bad_request` via the
`Deps.PluginCapabilities` closure (a nil closure degrades to accept — the
closure is the loaded-plugin knowledge wired in `cmd/mellifera`). Unknown item
→ `404 not_found` with nothing written. Success: `200 OK` with
`{"parsers":[…]}` — the stored list in attachment order.

### `DELETE /api/v1/items/{id}/parsers` — clear an item's parser attachments (admin-only)

The clearing affordance (element-pages): the same full-replacement store call
with an empty list, so the unknown-item `404` and nothing-written guarantee
are identical to `PUT`. Success: `200 OK` with `{"parsers":[]}`.

Behavior requirements: `openspec/specs/parser-display/spec.md` (attachments
follow the item's identity — they survive id-preserving re-scans and die with
a re-identified item).

### `PUT /api/v1/items/{id}/identify` — re-anchor an item's identity (admin-only)

tmdb-enrichment: the series identify override generalized over ANY item row
(films are items in tv libraries — the same identify overlay picks the
candidate). Body mirrors `PUT /series/{id}/identify` byte-for-byte:

```json
{ "source_id": "tmdb", "external_id": "12345" }
```

Both fields are required non-empty strings. The action runs under the row's
own lease: it OVERWRITES the item document's `identifiers.<source_id>_id`
with the picked id, strips ONLY that source's namespace (`identifiers` and
every other plugin's namespace untouched), clears the source's ledger
cooldown for the row, and notifies the library so the next derivation run
fetches BY the picked id. Success: `202 Accepted` with
`{"queued":true,"stripped":2,"deferred":0}` — `queued` reports the anchor
write + strip landing, `stripped` the rows re-deriving now, `deferred` the
lease-held rows that kept their namespace (a deferred answer wrote NOTHING).
After a successful re-anchor the title-invalidation seam fires with the item
id (the anchor may rename the composed display name). Errors — nothing is
written on any of them: `404` unknown item; `400` unknown or non-search
source, empty field, or malformed body; `503 unavailable` for an
UNCONFIGURED source (its declared required secrets resolve from no binding
options — the dormant tmdb state; deliberately NOT `502 upstream_error`,
which names the upstream itself); `500 internal_error` otherwise; `503` nil
closure. Behavior: `openspec/specs/async-enrichment/spec.md`.

### `GET /api/v1/items/{id}/media` — serve the item's media bytes

Browse-group byte serving for the SPA's `<img>` surfaces (media-serving spec).
`http.ServeContent` semantics: `Content-Type` by file extension, a strong
`ETag` + `Cache-Control: private, immutable` (`If-None-Match` → `304`), and an
explicit `HEAD` route answering headers-only.

- No variant: the item's original file, resolved ONLY from the stored
  document's `parsed.absolute_path`.
- `?variant=thumb`: the frame-grabber JPEG from
  `sources["frame-grabber"].thumbnail_path` — a thumb the document does not
  name is `404` (no server-side fallback to the original).
- Errors: `404` unknown id / no path fact / file missing on disk; `400`
  unknown `variant` value. Client-supplied values never steer path resolution.
- Content-Disposition: `inline` for image content; `attachment` otherwise —
  **video files download, they do not stream** (no range-seeking UI, no
  transcode; `internal/stream` stays deferred).

The SPA never points an `<img src>` at this route (that channel cannot carry
the bearer header) — it fetches the bytes through the authenticated wrapper
and renders the resulting object URL.

### `GET /api/v1/series?library={id}` — list a library's series

Serial-level views (`serial-library` spec). `library` is required (a
non-integer value is `400`); the list comes back whole — no limit/offset —
scored-ordered by default (recommendation-sorting: recommendation score
descending, ties by served `display_name` then id; `sort=path` restores the
path order; any other `sort` value is `400`), `{"items":[seriesDTO]}`. A
seriesDTO mirrors itemDTO: `id` is the opaque `ser_<libraryID>_<sha16>`, plus
`module_id`, `library_id`, `relative_path`, the additive `rec_score`
(number, omitempty — present only under the scored default), the full
serial-level `document` (opaque bytes), `schema_version`, and the series
lifecycle `status` (`pending`/`stale`/`ready`/`deleted`).

The optional `status` query param is the ROW-lifecycle filter (the
tombstone serve law): absent or empty — the default — serves ACTIVE rows
only, so a series whose folder vanished and whose row was swept to
`deleted` never lists by default; a non-empty value is an exact-match
passthrough, so an explicit `?status=deleted` serves tombstoned rows (the
operator audit lane). No facet-`status` filter exists on this listing: the
`status` param name is pinned to the lifecycle filter (the facet-status
chip is excluded on the serial grid — the movies grid's exclusion law now
on both grids); the library's declared genre/kind facet params still
compose additively.

### `GET /api/v1/series/{id}` — fetch one series

`200 OK` with the seriesDTO; `404 not_found` with the canonical error body
for an unknown series id — and for a tombstoned (`deleted`) series, which
is indistinguishable from an unknown one (no existence signal, never
`403`, never an empty marker).

### `GET /api/v1/series/{id}/episodes` — a series' episode items

`200 OK` with the SAME wire shape as `GET /api/v1/items`
(`{"items":[itemDTO]}`); `404` for an unknown series id. A tombstoned
series' episode listing is the documented `200`-EMPTY law: the endpoint's
item join already excludes deleted items, so it serves the empty set
rather than an error.

### `GET /api/v1/items/{id}/playback` — the playback descriptor (browse group)

Packaged-playback verb split — the read half. `200 OK` via the
`Deps.Playback` closure (built in `cmd/mellifera` over `stream.Service`'s
`Describe`; nil closure → `503`):

```json
{ "mode": "direct" | "hls", "state": "none|partial|complete|failed",
  "play_url": "/media/<id>/<nonce>/index.m3u8", "sections": [ … ],
  "codecs": ["avc1.640028", "mp4a.40.2"] }
```

`sections` carries the container-chapter projection. The fresh HMAC media
token rides the `Set-Cookie` header — deliberately NEVER a body field.
`404` for an unknown item.

Additive marker sections (`skip-segments`, additive — existing clients keep
working): beside the container-chapter projection, `sections` carries
marker-kind sections projected from the stored detection envelope
(`doc["markers"]`, `internal/segments`) — each usable segment renders
`{ "kind": "marker", "start", "end", "title" }` with `title` carrying the
classification, `intro` | `credits` (the closed vocabulary — a segment
outside it, without a usable start, or with `end <= start` drops; the
SPA classifies marker sections through its existing section lexicons, the
skip chip). Stored facts only — never a re-probe: the envelope's own
fields (the rule version `v`, the per-segment consensus `matches`) never
project. A detected credits segment also floors the watched predicate when
no chapter-kind credits classifies (chapter priority explicit).

Additive `codecs` field (`playback-capability-gate`, additive — existing
clients keep working): on an `hls` answer only, the RFC 6381 codec strings
of the published pack — video first, then audio in rendition order.
Recorded at publish into `doc["streams"].codecs` by ffprobe-probing each
variant playlist — at the head-first publish, over the finalized scratch
copies (one ffprobe per variant per pack; the MP4 muxer's sample entries,
not the source's — `internal/stream/codecs.go`); a streams namespace
predating the record composes the same strings read-side from the stored
source ffprobe facts (a remux carries the source's streams; a hevc source
tag already naming a sample entry — `hvc1`/`hev1` — composes verbatim,
anything else — e.g. a Matroska container artifact — composes as `hvc1` —
`pack-manifest-audio`). When neither
composes, the field is simply absent (fail-open — never a failed pack,
never a wrong refusal). Direct answers never carry it, and `Describe`
never re-probes: stored facts only.

Additive `layout` field (`fix-tv-unblock-2`, additive — existing clients
keep working): on an `hls` answer only, the audio layout the pack lane
decided at publish — `single-variant` (total audio ≤ 1: one muxed variant)
or `rendition` (total audio > 1: the video variant + one audio rendition
per stream, embedded and sidecar alike). Persisted into
`doc["streams"].layout` at the success write and threaded through
`Describe`'s 9th return; omitted for builds predating the record
(fail-open — such builds re-heal via the lazy repack wave, and the
descriptor GET that precedes mounting is itself the wave's trigger, so the
field appears on the next fetch). Direct answers never carry it.

Master-playlist note (`pack-manifest-audio` — playlist shape only, no field
changes; DEFAULT rule amended by `fix-tv-unblock-2`): the play URL keeps
naming `index.m3u8`, which is now the lane-composed RFC 8216 master playlist
on every pack — one `EXT-X-STREAM-INF` variant (the video, published under
`rend0/`, with CODECS when composed) and audio renditions only as
`EXT-X-MEDIA` group members. Exactly one `DEFAULT=YES` rides the most
compatible track — the first AAC audio rendition in rendition order (embedded
audio in source order, then voiceover sidecars in document order; ties →
source order; no AAC anywhere → the first rendition). Every other audio
rendition is `DEFAULT=NO,AUTOSELECT=YES` — voiceovers stay selectable.
Builds published before the master shape keep their legacy flat-root layout
and serve untouched; they heal by repack — the lazy repack gate
(`cmd/mellifera/playback.go`) reads the stored packaging marker as a RULE
VERSION (boolean `true` = version 1, a JSON number = its version, absent =
0) and re-packs once when it predates `enrich.MasterRuleVersion` (2), so
every previously-packed build re-heals on its next play or descriptor GET.

Honest-descriptor addition (`tv-playback-unblock`, additive — existing
clients keep working): a direct floor whose source container is not
`<video>`-native (mp4/webm) carries a descriptor-only state instead of the
bare packaging state — `preparing` (a pack can land) or `unsupported` (it
cannot) — plus an additive `state_reason`
(`non_native_container` | `codec_not_opted_in` | `codec_unsupported`); the
direct floor's `play_url` is always present, and `<video>`-native floors
keep the classic shape with no `state_reason`.

Additive `caps` query parameter (capability-driven-serving, additive —
parameterless requests stay byte-identical legacy): raw comma-separated
client capability tokens, passed through split-only (the api never judges
them; `stream.ParseCaps` owns the closed vocabulary — containers
`mp4`/`matroska`/`webm`, video `h264`/`hevc`/`vp8`/`vp9`/`av1`, audio
`aac`/`mp3`/`ac3`/`eac3`/`flac`/`opus`/`vorbis`/`dts`/`truehd`, plus the
TV-only limits `max-width=`, `max-height=`, `profiles=<name>`; unknown
tokens are ignored and zero tokens parse to the legacy caps-absent path).
The parsed declaration applies the monotone caps floor — UPGRADE-ONLY: a
stored answer the declaration covers (container native or declared, the
declared codecs covering the pack output's exact streams, no audio
sidecars, no fact veto — ten-bit H.264, the TV decode limits, named
profiles) is answered as `mode: direct` with the direct floor's original
play URL; anything not covered comes back untouched (the rule never
downgrades). The SPA composes its tokens once per session from a
`MediaSource.isTypeSupported` probe (`web/src/lib/playerCaps.ts`); the
Android TV client sends its device-facts-derived set. Side effect carried
over from the lazy-repack law, extended by the same change: under
`MELLIFERA_STREAM_TRANSCODE=on`, a GET whose caps lack `hevc` against a
COMPLETE pack that names hevc enqueues exactly ONE transcode repack (the
per-item lease absorbs repeats) — the answer still serves the old build.

### `POST /api/v1/items/{id}/play` — play / retry packaging (browse group)

The write half. Body: `{}` (plain play acknowledgement; the SPA's
pack-on-play also sends `{"retry":false}` when the descriptor says the
floor is preparing) or `{"retry":true}` (re-enqueue a failed packaging
run — `{"queued":true}` when one existed) or `{"from_seconds":…}`
(accepted, reserved — a v1 no-op). Same additive `caps` query parameter as
the descriptor GET. `404` unknown item; nil closure → `503`.

Payload law (capability-driven-serving): the request's parsed caps decide
the build mode every enqueue this play makes — under the enabled
`MELLIFERA_STREAM_TRANSCODE` knob, a caps-present request whose declaration
lacks a codec the stored pack names judges as a TRANSCODE dispatch (riding
the forced seam, the opt-in codec gate out of the way; the build-time gate
re-judges the transcode mode); everything else stays the remux default.

Refusal family (`playback-capability-gate`; build-time judging unified by
capability-driven-serving's single `packGateVerdict`): when the pack gate
refuses the retry, the answer is `400` in the same family as
`nothing_failed` — `error.code` is the gate token
(`codec_not_opted_in` | `codec_unsupported`, exactly the descriptor's
`state_reason` vocabulary) with `retryable: false` (the typed
`refusal.PlayRefusal`, `internal/refusal`). Nothing is re-enqueued; the SPA
renders the descriptor's matching unsupported banner. The build-time half:
a job enqueued under an enabled knob re-consults the same judge right
before Pack — a transcode-mode job answers to the transcode knob alone
(knob flipped off between enqueue and build → `transcode_disabled` on the
persisted failed state, NO `pack_failed` ledger row; re-enabling the knob,
the next ratchet-triggering request re-enqueues with no manual step), a
remux-mode job keeps the opt-in gate verbatim. The refusal vocabulary is
unchanged by that flip token — a failed state keeps its value and its
retry affordance.

### `POST /api/v1/playback-events` — playback failure beacon (browse group)

Best-effort, rate-limited diagnostics firehose from the SPA: on playback
failure edges (fatal hls error, direct-lane media-element error,
preparing-state stall) the player sends one
`{item_id, mode, phase, code, detail}` beacon (`phase` `fatal` /
`video-error` / `stalled`). Never load-bearing: a dropped or rejected
beacon is swallowed — no retry, no auto-requeue, no user-visible error;
the payload carries data only, never token or credential material.

The `code` value is open-form (any non-empty string — only `mode` and
`phase` are closed vocabularies; an unknown value there is `400` bad_request).
Additive sender (`playback-capability-gate`): the SPA's pre-mount
`MediaSource.isTypeSupported` probe — refusing to mount an HLS stream the
device cannot decode, in favor of an honest unsupported banner — rides the
same shape once as `{mode:"hls", phase:"video-error",
code:"device-cannot-decode", detail:<probed mime>}`. Additive sender
(`fix-tv-unblock-2`): an MSE-less device (native HLS only) facing a
descriptor with `layout:"rendition"` refuses pre-mount with a classified
banner and one beacon — `{mode:"hls", phase:"video-error",
code:"rendition-layout-unsupported", detail:"rendition"}` — mounting
nothing; `single-variant`/absent layouts mount the direct floor as before.

### `GET /api/v1/progress?limit=` — the continue surface

Scored newest-first (recommendation-sorting): `rec_score` descending with an
`updated_at`-descending tiebreak, positive positions only — `sort=recent`
restores pure recency (any other `sort` value is `400`). `200 OK` with
`{"items":[{"item_id":"itm_…","position_seconds":42,"rec_score":1500,
"updated_at":"…"}]}` — each row carries the additive `rec_score` (number,
omitempty: absent when unscored or zero, e.g. under `sort=recent`).
`limit` defaults to `20`, clamps to `100`; a PRESENT non-integer or
non-positive limit is `400` (stricter than the item tables' silent fallbacks —
this feeds a user-facing rail).

### `GET /api/v1/progress/{item_id}` — one stored position

`200 OK` with the progressDTO; `404` when the item has no stored position.

### `PUT /api/v1/progress/{item_id}` — save a playback position

Browse-group BY DESIGN — writing a position is a viewer action, not an
operator mutation. Body: `{"position_seconds":42}` (`>= 0`; missing or
negative is `400`; malformed JSON is `400`); `404` for an unknown item.
Success: `200 OK` with the stored progressDTO.

### `GET /api/v1/admin/status` — liveness snapshot (admin-only)

`200 OK` with a best-effort snapshot built in `cmd/mellifera` over
`plugin.Manager.Status` + `enrich.Queue.Stats`: per-plugin health plus the
enrich-queue counters (`pending`/`in_flight`/`done`/`failed`), RFC3339
timestamped at the edge. Returns `503` when the snapshot is unavailable. The
closure is the anti-corruption seam that keeps `internal/api` free of
plugin/enrich imports.

### `PUT /api/v1/admin/modules/{module_id}/sources/{plugin_id}/options` — write one module binding's options (admin-only)

tmdb-enrichment (the plugin-admin delta's write endpoint): the store-backed
home the SERVER-mode auth resolution reads binding secrets from. Body:

```json
{ "options": { "api_key": "…", "language": "ru-RU" } }
```

`options` must be a present, valid JSON OBJECT (a missing, malformed, or
non-object body is `400`). Success: `204 No Content` — exactly that module
binding's options JSON is replaced inside the module row's stored config
(schema_version and every sibling binding byte-untouched; the registry's
in-memory cache refreshes in the same call). Errors: `404` unknown module id;
`400` a plugin the module does not bind as a metadata source; `503` nil
closure; other closure errors `500`. The write WAKES NOTHING — dormancy is
judged read-time, so the next derivation run picks up the new options (a
newly configured SERVER source starts enriching without a scan or notify; a
stripped one goes dormant). Options are stored VERBATIM — secret redaction is
serve-side (see the aggregate note below). Behavior:
`openspec/specs/plugin-admin/spec.md`.

> **`GET /api/v1/admin/plugins` (the plugins aggregate) — tmdb-enrichment
> delta.** Each METADATA binding row (keyed by module id — the row whose
> config SERVER-mode dormancy is judged from) gains an ADDITIVE
> `required_secrets` verdicts object: the secret names the plugin's handshake
> declares, each mapped to whether a value resolves from THAT binding's
> options (`{"api_key": true}` — the operator-visible "needs config" state).
> Verdicts are PER BINDING: a plugin bound by two modules (tmdb binds the tv
> module at priority 3 and the serial module at priority 4) renders each
> binding's own verdicts, and a plugin row carries NO single provided-bool.
> Serve-side redaction rides the same verdicts: the binding options JSON the
> aggregate serves OMITS every secret-named key entirely (presence lives in
> the verdicts, never in the served bytes), ordinary keys verbatim; a
> non-object payload serves verbatim rather than lying. Plugins without
> handshake declarations keep today's row shape byte-identically. The
> endpoint stays read-only. (This reference's per-route reconciliation of the
> remaining admin/browse surfaces is a separately seeded docs pass.)

### `GET /api/v1/admin/visibility-explain` — explain a user's visibility over a library (admin-only)

The accounts spec's "silent-nothing antidote": `?user_id=&library_id=` (both
required integers; missing/non-integer `400`, unknown user `404`) answers
WHY the named user sees or does not see the named library, computed by the
SAME `identity.ResolveViewer` a request from that user rides (one
resolution, never a second derivation):

```json
{ "user_id": 2, "library_id": 7, "visible": false,
  "granting_groups": [{"group_id": 3, "group_name": "adult", "position": 0}],
  "restricted_floor": true, "visible_library_ids": [1, 2],
  "chain_mutes": {} }
```

An unknown LIBRARY is NOT a `404` — it answers `visible:false` with empty
facts exactly like an uncarried grant (the resolved intersection cannot
distinguish a deleted row from an uncarried grant, and the explain mirrors
the viewer's truth). The `restricted_floor` marker (adult-gate-rebase)
separates the two invisible shapes: a granted-but-restricted library names
its carrying groups AND sets `restricted_floor` (the floor hides the row
without touching its grant rows); a truly uncarried or deleted library keeps
the empty grant list and `restricted_floor:false`.

## 3. Error model

Canonical body on every error path (arch §11.6):

```json
{ "error": { "code": "internal_error", "message": "...", "retryable": true } }
```

Codes in use: `bad_request`, `unauthenticated`, `not_found`,
`internal_error` (domain errors map here, `retryable: true`).

## 4. Item lifecycle (`status`)

Statuses are owned by `internal/enrich/state.go`; the store holds the indexed
column and is value-agnostic. Full set:
`new, pending, parsed, enriched, ready, stale, failed, deleted`.

```
new      --begin----> pending        pending --parsed---> parsed
parsed   --begin----> pending        pending|parsed --enriched--> enriched
enriched --settled--> ready          * --stale-----> stale          (re-scan change)
stale    --rehydrate> pending        * --failed---> failed
failed   --retry----> pending        * --deleted---> deleted        (file gone on re-scan)
```

- **scan** writes: `pending` (first scan), `stale` (re-scan whose
  `parsed`+`ffprobe` base identity changed), or preserves the prior status
  (unchanged re-scan never regresses a `ready`/`enriched` item).
- **worker** writes: `pending → parsed → enriched → ready`; `→ failed` only on
  a cancelled context; `failed → pending` on the next derive pass (retry).
- **Composition**: `enriched` requires ≥1 source succeeded ∧ 0 failed;
  `ready` requires **all queueable sources terminal** (namespace written, in
  ledger cooldown, or ran-but-unavailable).

Verify the live set: `sqlite3 ./data/mellifera.db "SELECT DISTINCT status FROM items ORDER BY status"`.

## 5. The item document (sources / provenance / view / stages)

The `document` is opaque dynamic JSON (arch §3.1) — the store only projects
small generated-column paths. Internal keys:

| Key | Meaning |
|---|---|
| `parsed` | base identity from identification (title/season/episode, `absolute_path`, image base dims, …) |
| `ffprobe` | the verbatim probe blob (video) |
| `sources.<plugin_id>` | lossless per-source namespace (D3) — e.g. `tv-parser`, `image-enricher`; plugins write ONLY here |
| `_provenance.<field_path>` | per-field source audit `{plugin_id, plugin_version, fetched_at, confidence, source_url?}` |
| `_view.<field>` | recomputable view `{value, source}`; the generated column projects `$._view.title.value`. Last-writer today (B3 adds arbitration) |
| `_stages[]` | per-stage progress: `{stage:"metadata_source", plugin_id, status: ok\|failed\|unavailable\|skipped, advanced_to, started_at, finished_at, error?}` |

Core stamps `_provenance`/`_view`/`_stages`; namespace isolation rejects and
reverts any foreign write (arch §3.2/§3.3). Read one field's provenance:

```bash
sqlite3 ./data/mellifera.db \
  "SELECT json_extract(document,'\$._provenance.title.plugin_id') FROM items WHERE id='itm_1_<file_id>'"
```

---

**Cross-references:** `docs/architecture.md` (authoritative design) ·
`docs/ai-architecture.md` (§3 pure-delegation, §4 module map) ·
`openspec/specs/` (behavioral requirements per capability) ·
[`operator-runbook.md`](operator-runbook.md) (env knobs, build/run, plugins,
async queue, web delivery, troubleshooting).
