// SPDX-License-Identifier: Apache-2.0
import type { ItemDocument } from "@/lib/document";
import { clearDeviceToken, clearToken, getBearerToken, getToken } from "@/lib/auth";
import { playerCaps } from "@/lib/playerCaps";

// capsSuffix — the additive capability query for the playback verbs
// ("?caps=…", tokens from the once-per-session probe memo) or "" when the
// device answers no probe — the parameterless request is byte-identical to
// the pre-caps wire. An additive declaration only: it feeds the server's
// client-relative honesty projection, it never gates what the SPA renders.
function capsSuffix(): string {
  const caps = playerCaps();
  return caps ? `?caps=${encodeURIComponent(caps)}` : "";
}

// TS mirrors of the Go wire DTOs (internal/api/handlers.go). Field names match
// the JSON tags EXACTLY (module_id, not moduleId) — these ARE the JSON shape;
// drift = bug (INV-verbatim-field-names; conventions §3).

// handlers.go createLibraryRequest — description is optional; an omitted field
// persists as "" (web-ui-phase-3 group 1).
export interface CreateLibraryRequest {
  module_id: string; // "tv" | "image" | "serial" | …
  root_path: string; // absolute OS path — local OR NFS-mounted
  display_name: string;
  description?: string;
}

// handlers.go updateLibraryRequest — the PATCH /api/v1/libraries/{id} body.
// Pointers carry presence on the Go side, so a field is sent ONLY when the
// caller wants it changed; root_path/module_id are NOT part of this shape (the
// server 400s an identity-field attempt — web-ui-phase-3 D2), and the TS type
// omits them so the client cannot even build an immutable-field PATCH.
export interface UpdateLibraryRequest {
  display_name?: string;
  description?: string;
  streams_enabled?: boolean;
  // parsers (element-pages 3.1, ui-management pass 3) — the ordered
  // parser-chain replacement: an absent field changes nothing; a PRESENT
  // list replaces the chain. An explicitly EMPTY list is a server 400 (the
  // chain edit is a reorder, never a clear) — the UI never sends one. The
  // Manage overlay's chain section sends this field ALONE: the Go PATCH
  // writes the row and the chain in two non-atomic store calls, so a section
  // save = one request, never one giant PATCH.
  parsers?: string[];
  // naming_group_style / naming_element_name (display-naming 3.2) — the two
  // display naming options; a non-nil "" resets the column to the module
  // default. The server validates both BEFORE any write (group style "" |
  // "clean" | "raw"; the template's {...} groups exactly {title}/{season}/
  // {episode}); refusals surface through the canonical inline-error path.
  naming_group_style?: string;
  naming_element_name?: string;
  // restricted — the per-library visibility floor: a restricted library is
  // invisible to non-admin viewers (grant-based; zero grants = hidden).
  // Absent changes nothing; the admin edit overlay sends the switch's
  // current state.
  restricted?: boolean;
}

// handlers.go parserBinding — one entry of module.parsers (element-pages 3.4):
// the binding's plugin id plus its ordered display_fields (module seed config
// — config IS the footer render order). capability mirrors the binding's
// capability when the handler includes it; display_fields are additive.
export interface ParserBinding {
  id: string;
  capability?: string;
  display_fields: string[];
}

// handlers.go titleSourceBinding — one entry of module.refresh_sources
// (plugin-admin-surfaces): the source's plugin id and its effective
// enablement. The served list only carries effectively-enabled entries, so
// enabled is true in practice — the field mirrors the wire pair verbatim.
export interface RefreshSourceBinding {
  id: string;
  enabled: boolean;
}

// handlers.go modulePresentation — the additive module block on libraryDTO
// (element-pages 3.4): the module's mandatory identity fields (the element
// page's identity badges) and the collection's ordered parser chain.
// refresh_sources (plugin-admin-surfaces) is the module's refreshable-source
// list — the loaded, effectively-enabled title sources the refresh pickers
// offer (chain parsers and scanners never appear); omitempty on the wire, so
// an empty list arrives as an absent field (optional in TS like every
// additive field).
export interface ModulePresentation {
  identity_fields: string[];
  parsers: ParserBinding[];
  refresh_sources?: RefreshSourceBinding[];
}

// handlers.go libraryDTO — description is always present in responses (""
// when never set; web-ui-phase-3 group 1). streams_enabled is the
// packaged-playback packaging gate (always present; column default true).
// module is the additive presentation block (element-pages 3.4) — absent when
// the endpoint does not carry it.
export interface LibraryDTO {
  id: number; // int64
  module_id: string;
  root_path: string;
  display_name: string;
  description: string;
  streams_enabled: boolean;
  module?: ModulePresentation;
  // naming_group_style / naming_element_name — the library's two display
  // naming options (display-naming 3.2, flat strings on the wire; "" =
  // module default). Optional in TS like the other additive fields: an
  // absent field must mean unset, not a type hole.
  naming_group_style?: string;
  naming_element_name?: string;
  // restricted — the visibility floor echoed with the row (handlers.go
  // libraryDTO.Restricted). Non-admin callers never receive a restricted
  // library at all, so there is no field-level hiding anywhere. Optional in
  // TS like the other additive fields: an absent field must mean unset, not
  // a type hole.
  restricted?: boolean;
}

// handlers.go librarySummaryResponse — the constant-time count + last-update
// aggregate (GET /api/v1/libraries/{id}/summary, group 1). updated_at is the
// raw RFC3339 TEXT from the store ("" when the library has no items).
export interface LibrarySummary {
  library_id: number; // int64
  items: number; // int64
  updated_at: string;
}

// handlers.go folderDTO — one folder prefix + its item count (GET
// /api/v1/libraries/{id}/folders, web-ui-phase-3 group 1): depth-1 prefixes
// by default, deeper composition via ?depth= (server-capped). Top-level files
// report path "".
export interface LibraryFolderDTO {
  path: string;
  items: number; // int64
}

// handlers.go libraryFoldersResponse — folder prefixes, path-sorted; empty
// array, never null
export interface LibraryFoldersResponse {
  folders: LibraryFolderDTO[];
}

// handlers.go:54-56 (librariesResponse) — empty array, never null
export interface LibrariesResponse {
  items: LibraryDTO[];
}

// handlers.go:59-64 (scanResponse) — warnings omitted when empty (omitempty)
export interface ScanResponse {
  library_id: number;
  discovered: number;
  persisted: number;
  warnings?: string[];
}

// handlers.go:86-91 (PluginHealth) — checked_at is RFC3339, "" when zero.
// message (plugin-admin-surfaces, additive) — the plugin's own liveness word
// from the last status probe; the failure reason when not serving. Omitted on
// the wire while "" (omitempty), optional in TS like every additive field.
export interface PluginHealth {
  id: string;
  state: string; // "serving" | "degraded" | "not_serving" | "failed"
  restarts: number;
  checked_at: string;
  message?: string;
}

// handlers.go:97-102 (EnrichStats)
export interface EnrichStats {
  pending: number;
  in_flight: number;
  done: number;
  failed: number;
}

// handlers.go:110-123 (AdminStatus — the /admin/status response body)
export interface AdminStatus {
  plugins: PluginHealth[];
  enrich: EnrichStats;
}

// handlers.go progressDTO — the ONE wire shape for a stored playback position
// (web-ui-phase-3 group 2). updated_at is the raw RFC3339 stamp as persisted.
// rec_score (recommendation-sorting 3.2, additive) — the item's served
// recommendation score; omitted while zero (omitempty). Ordering input only:
// GET /progress serves score-desc/recency by default and consumers may show
// or ignore the number — it is never a UI payload.
// watched (watched-states 1.3/1.1, additive) — the row is a completed watch
// the default listing withdraws; present ONLY on a ?include=watched restore
// (true-only, omitempty): an absent field means not-watched, never a type
// hole. Served state — never derived client-side.
export interface ProgressDTO {
  item_id: string;
  position_seconds: number; // int64, > 0 in list responses
  updated_at: string;
  rec_score?: number;
  watched?: boolean;
}

// handlers.go progressListResponse — newest-first, positive positions only
// (server INV); limit defaults to 20, max 100.
export interface ProgressListResponse {
  items: ProgressDTO[];
}

// handlers.go metadata.go (media-data-convention, additive) — the convention
// projection resolved server-side: each group comes WHOLE from the first
// effectively-enabled source_chain namespace that carries it (never stitched
// across sources), values verbatim, and an absent group means the SPA block
// is absent — never fabricated. Field names match the JSON shape EXACTLY.
export interface MetadataAbout {
  // the winning namespace id — who wrote the block
  source: string;
  description: string; // the carrier: always present on a served about block
  genres?: string[];
  score?: number;
  kind?: string;
  status?: string;
  episodes?: number;
  aired_on?: string;
}

export interface MetadataCastEntry {
  name: string;
  role?: string;
  photo_url?: string;
}

// the episode document's own fields — honest partial: title alone is a
// served episode block
export interface MetadataEpisode {
  title?: string;
  description?: string;
}

export interface ElementMetadata {
  about?: MetadataAbout;
  cast?: MetadataCastEntry[];
  episode?: MetadataEpisode;
}

// handlers.go:129-139 (itemDTO) — the §3.1 document travels as json.RawMessage
// on the Go side (opaque there) and is typed here via ItemDocument. Field names
// match the JSON tags EXACTLY.
export interface ItemDTO {
  id: string; // "itm_<libraryID>_<fileID>" — string UUID form
  module_id: string;
  library_id: number; // int64
  file_id: string;
  relative_path: string;
  media_type: string; // "tv" | "image" | "serial" — the scanner stamps
  // req.GetModuleType(), so the literal "video" never occurs in stored data
  document: ItemDocument; // full §3.1 document — precision-preserved
  schema_version: number;
  status: string; // "new"|"pending"|"parsed"|"enriched"|"failed"|"ready"|"stale"
  // extra_parsers — the element-attached parser ids (element-pages 3.3,
  // additive; absent until a first attachment). The element page renders their
  // footer groups after the collection chain, pill-marked element-only.
  extra_parsers?: string[];
  // title_override — the stored manual display-title override
  // (serial-watch-flow 2.1, additive; "" when unset). Feeds the rename
  // dialog's initial value; the SERVED name itself travels as display_name.
  // Optional in TS (like extra_parsers): the server carries the field on
  // every read, but an absent field must mean unset, not a type hole.
  title_override?: string;
  // display_name — the SERVED display name (display-naming group 1, always
  // present on the wire): title_override > the composed name
  // (`{serial title} · SxxEyy` per the library/module naming template) >
  // `_view.title` > "". Optional in TS like title_override — an absent
  // field means unset, and the caller floors to its own honest fallback.
  display_name?: string;
  // metadata — the served convention projection (media-data-convention,
  // additive; absent when the source chain is unwired or no group has a
  // carrier). Optional in TS: absence means no block, never an empty one.
  metadata?: ElementMetadata;
  // artwork — the SERVED resolved poster proxy (artwork, additive;
  // omitempty: absent = no art → the surface renders the generated
  // fallback). A same-origin /api/v1/art/object/art_<64hex> proxy URL when
  // the tiers hit; the SPA reads ONLY this field and never touches
  // sources.*.poster. Optional in TS like display_name — an absent field
  // means no art, never a type hole.
  artwork?: string;
  // watched — the SERVED watched state (watched-states 1.1, additive;
  // omitempty true-only): the item's ledger records a completed watch.
  // Absent means not-watched, never a type hole. Served state — the SPA
  // renders from this field and never derives watchedness client-side.
  watched?: boolean;
}

// handlers.go itemsResponse — empty array, never null
export interface ItemsResponse {
  items: ItemDTO[];
}

// PlaybackStateReason — the descriptor's honesty-reason vocabulary
// (internal/stream describe.go Reason* constants, tv-playback-unblock): WHY
// the direct floor is not natively playable. non_native_container = the
// container itself is not <video>-native (a pack CAN land — state
// preparing); codec_not_opted_in / codec_unsupported = the codec is not
// packaged-in / not packable (state unsupported); file_missing = the
// resolved source file is absent on disk (tombstone-lifecycle, state
// missing — the between-scans window, nothing a retry could fix). A union
// (not string), the MediaVariant precedent: the SPA's not-playable banner
// wording derives from these exact values — anything else would render a
// lie.
export type PlaybackStateReason =
  | "non_native_container"
  | "codec_not_opted_in"
  | "codec_unsupported"
  | "file_missing";

// handlers.go playbackResponse — the ONE wire shape for GET
// /api/v1/items/{id}/playback (packaged-playback). mode is "direct" | "hls";
// state is the packaging state "none" | "partial" | "complete" | "failed"
// plus the honesty states "preparing" | "unsupported" (tv-playback-unblock:
// the direct floor answers honestly instead of handing over an unplayable
// original) and "missing" (tombstone-lifecycle: the resolved source file is
// absent on disk — the between-scans window, a read-side projection like the
// other honesty states, never stored packaging state); play_url is the
// token-carrying /media URL the player opens (the descriptor ALSO sets the
// cookie-primary media token — the query token in the URL is the cookie-less
// fallback) and is RETAINED on every answer, disclaimed ones included —
// EXCEPT the missing answer, whose play_url is EMPTIED (never a URL that
// 404s behind a mounted player); sections lists the chapter-kind projections.
export interface PlaybackSection {
  kind: string; // "chapter" (ffprobe chapters) | "marker" (projected from the stored markers facts — skip detection; the title is the classification)
  start: number;
  end?: number;
  title?: string;
}

export interface PlaybackDescriptor {
  mode: string; // "direct" | "hls"
  state: string; // "none" | "partial" | "complete" | "failed"
  play_url: string;
  sections: PlaybackSection[];
  // voiceovers — the additive voiceover projection (serial-watch-flow D-2,
  // playback.go Playback.Voiceovers): the episode document's AUDIO sidecars
  // as {index, label} in document order. `index` is the sidecar's DOCUMENT
  // index (the same n= space as itemSidecar); the packaged build maps
  // document order → audio rendition k+1 (0 = embedded audio), the mapping
  // the watch control's selection mirrors onto hls.audioTrack. Optional in
  // TS: an episode without audio sidecars (or a descriptor predating the
  // projection) omits the field — absence is an empty list, never an error.
  voiceovers?: VoiceoverDTO[];
  // state_reason — the additive honesty reason (tv-playback-unblock,
  // omitempty): present ONLY on the honesty answers — preparing/unsupported,
  // missing (tombstone-lifecycle: file_missing), and the failed answer that
  // carries the non-native floor — and names why the direct floor is not
  // natively playable. Absent on hls/native answers, optional in TS like
  // every additive field: absence means "no reason to surface", never a type
  // hole.
  state_reason?: PlaybackStateReason;
  // codecs — the additive capability-probe list (playback-capability-gate,
  // omitempty): the pack's decoded codec names, video FIRST then audio in
  // rendition order — the exact order the Player's pre-mount probe composes
  // ('video/mp4; codecs="<video>,<first audio>"'). Present on hls answers
  // whose codecs could be composed; absent when they could not (fail-open —
  // the legacy packs predate the recording) and on direct answers (the probe
  // gates only the hls mount). Optional in TS like every additive field:
  // absence or an empty list means "no probe possible", never a type hole.
  codecs?: string[];
  // layout — the additive pack-layout record (fix-tv-unblock-2, omitempty):
  // how the packaged build composes its audio — "single-variant" (the flat
  // one-audio master, every device's floor) or "rendition" (one variant per
  // audio stream, only an MSE player can honor the audio groups). Present on
  // hls answers from builds recorded under the current rule; absent on
  // legacy builds (fail-open — they re-heal on the lazy repack wave) and on
  // direct answers (the codecs precedent). Optional in TS like every
  // additive field: absence means "mount the floor as before", never a type
  // hole.
  layout?: "single-variant" | "rendition";
}

// playback.go Playback.Voiceovers — one voiceover entry (serial-watch-flow
// D-2): the sidecar's document index plus its presentation label (stamped
// language, else containing folder, else file name). Field names match the
// JSON shape EXACTLY.
export interface VoiceoverDTO {
  index: number;
  label: string;
}

// handlers.go playResponse — the wire shape for POST /api/v1/items/{id}/play.
// queued reports whether a packaging (re-)enqueue actually happened.
export interface PlayResponse {
  queued: boolean;
}

// handlers.go seriesDTO — the ONE wire shape for a series, mirroring itemDTO:
// row identity fields + the FULL serial-level document carried opaque
// (json.RawMessage on the Go side, typed here via ItemDocument). Field names
// match the JSON tags EXACTLY. status is the series lifecycle: "pending" |
// "stale" | "ready" | "deleted".
export interface SeriesDTO {
  id: string; // "ser_<libraryID>_<sha16>" — opaque string id
  module_id: string;
  library_id: number; // int64
  relative_path: string;
  document: ItemDocument; // serial-level §3.1 document — precision-preserved
  schema_version: number;
  status: string; // "pending" | "stale" | "ready" | "deleted"
  // title_override — the stored manual display-title override
  // (serial-watch-flow 2.1, additive; "" when unset). Feeds the rename
  // dialog's initial value; the SERVED name itself travels as display_name.
  // Optional in TS (like extra_parsers): the server carries the field on
  // every read, but an absent field must mean unset, not a type hole.
  title_override?: string;
  // display_name — the SERVED display title (display-naming group 1, always
  // present on the wire): title_override > the composed chain > "". Optional
  // in TS like title_override — an absent field means unset, and the caller
  // floors to its own honest fallback.
  display_name?: string;
  // metadata — the served convention projection (media-data-convention,
  // additive; the same read-time block ItemDTO carries — one shape, one
  // resolution rule, both wire nouns). Optional in TS: absence means no
  // block, never an empty one.
  metadata?: ElementMetadata;
  // artwork — the SERVED resolved poster proxy (artwork, additive; the same
  // read-time stamp ItemDTO carries — one shape, one resolution rule, both
  // wire nouns). Optional in TS: absence means no art, never an empty one.
  artwork?: string;
  // watched — the SERVED series-level watched state (watched-states 1.2,
  // additive; omitempty true-only): every backing episode's ledger records a
  // completed watch. Absent means not-all-watched, never a type hole.
  // Served state — the SPA renders from this field and never derives
  // watchedness client-side.
  watched?: boolean;
}

// handlers.go seriesListResponse — empty array, never null. GET /series is NOT
// paginated (the server takes only `library`); the list comes back whole.
export interface SeriesListResponse {
  items: SeriesDTO[];
}

// titles.go titleOverrideDTO — the stored override record, the PUT 200 body
// (serial-watch-flow 2.1): the entity id, the title exactly as stored, and the
// raw RFC3339Nano stamp. Field names match the JSON tags EXACTLY.
export interface TitleOverrideDTO {
  entity_id: string;
  title: string;
  updated_at: string;
}

// parsers.go itemParsersRequest / itemParsersResponse — the PUT
// /api/v1/items/{id}/parsers body and 200 body: the FULL replacement
// attachment list in attachment order (an empty array clears — the DELETE
// verb's equivalent write). Field names match the JSON tags EXACTLY.
export interface ItemParsersRequest {
  parsers: string[];
}

export interface ItemParsersResponse {
  parsers: string[];
}

// enrich_admin.go libraryRefreshRequest / ReenrichResult — the POST
// /libraries/{id}/refresh body and 202 body. plugin_id is required (exactly
// one parser per invocation); row_ids are the opaque row ids (items and
// series share the row space) and OPTIONAL (Go `row_ids,omitempty` —
// omitted/empty = the whole-library sweep, which the Manage overlay's
// Refresh metadata section sends; the per-item views scope to one row).
// Field names match the JSON tags EXACTLY.
export interface LibraryRefreshRequest {
  plugin_id: string;
  row_ids?: string[];
}

export interface LibraryRefreshResult {
  queued: number;
  stripped: number;
  deferred: number;
}

// enrich_admin.go EnrichPreview — the GET /libraries/{id}/enrich/preview
// 200 body: the per-plugin drift picture for one library (matches = rows
// carrying the plugin namespace, pending = derivable rows, cooling =
// ledger-held rows, versions = the `_provenance` plugin-version histogram).
// Computed on demand — never stored.
export interface EnrichPreview {
  plugin_id: string;
  matches: number;
  pending: number;
  cooling: number;
  versions: Record<string, number>;
}

// enrich_admin.go enrichFailureDTO — one row of GET /api/v1/enrich/failures
// (client-relayed-fetch D10): the ledger row plus the best-effort row_kind/
// title resolved server-side (items first, then series; neither → "gone",
// never filtered — loop-safety rows stay visible). Stamps are RFC3339
// strings, the titleOverrideDTO convention. Field names match the JSON tags
// EXACTLY.
export interface EnrichFailure {
  row_id: string;
  row_kind: string; // "item" | "series" | "gone"
  title: string;
  plugin_id: string;
  status: string; // "exhausted" | "no_data" | "pack_failed" | "relayed"
  reason: string;
  attempts: number;
  failed_at: string;
  next_eligible_at: string;
}

// enrich_admin.go enrichFailuresResponse — the GET /enrich/failures 200
// envelope; empty array, never null.
export interface EnrichFailuresResponse {
  failures: EnrichFailure[];
}

// listEnrichFailures query params — ALL optional, mirroring the handler
// contract verbatim (enrich_admin.go enrichFailures): plugin_id absent = the
// FULL unfiltered ledger; limit absent = the server's default 50 (capped at
// 200 server-side); offset absent = 0. Present values are sent through
// untouched — an invalid numeric is a server 400, the client never clamps.
export interface ListEnrichFailuresParams {
  plugin_id?: string;
  limit?: number;
  offset?: number;
}

// source_admin.go sourceAdminChain — one metadata-chain position of one
// plugin: the module that binds the plugin as a metadata source plus the
// binding's config priority (1-based, the enrichment chain order).
export interface SourceAdminChain {
  module_id: string;
  position: number;
}

// source_admin.go sourceAdminEffective — one plugin's effective-enabled
// resolution: modules keys module-scope verdicts by module id, libraries keys
// per-library verdicts by DECIMAL library id (the Go int64 is formatted). A
// gate can only mute a config-enabled source, so true means "serves this
// scope". The SPA renders these verdicts verbatim — it never resolves gates
// client-side.
export interface SourceAdminEffective {
  modules: Record<string, boolean>;
  libraries: Record<string, boolean>;
}

// source_admin.go sourceTitleCounts — one plugin's on-demand title tally
// (GET /admin/sources?title_counts=true): stored item rows and series rows
// carrying the plugin's namespace WITH title data.
export interface SourceTitleCounts {
  items: number;
  series: number;
}

// source_admin.go sourceAdminSource — one loaded plugin's row of the GET
// /admin/sources aggregate: boot-literal identity, the health snapshot when
// the plugin reported, capability chips, metadata-chain positions, and the
// effective gate resolution per module and per library. health/title_counts
// are optional in TS like every additive field — an absent field means
// "not reported / not asked", never a type hole.
export interface SourceAdminSource {
  plugin_id: string;
  name: string;
  description: string;
  health?: PluginHealth;
  capabilities: string[];
  chains: SourceAdminChain[];
  effective: SourceAdminEffective;
  title_counts?: SourceTitleCounts;
}

// source_admin.go sourceAdminResponse — empty array, never null
export interface SourcesResponse {
  sources: SourceAdminSource[];
}

// source_admin.go sourcePatchResponse — both PATCH outcomes: how many
// libraries the enable woke (the queue re-derives each without a scan). A
// disable always answers queued=0 — it notifies nothing.
export interface SourcePatchResponse {
  queued: number;
}

// source_admin.go sourcePreviewRequest — the POST /admin/sources/preview
// body: library_id names the one library whose rows are composed; gates is
// the HYPOTHETICAL gate vector keyed by plugin id — a present key pins that
// source's walk binding to the requested enablement for the after pass only;
// keys absent keep the live resolution.
export interface SourcePreviewRequest {
  library_id: number;
  gates?: Record<string, boolean>;
}

// source_admin.go sourcePreviewRow — one composed row of one preview pass:
// the row id (ser_/itm_ id space — both row kinds compose here), the name the
// production composer produced under that pass's gates, and the no_data
// marker (true when the composition had no title-source data to compose
// from). Rendered verbatim — the SPA mirrors served pairs, never re-walks.
export interface SourcePreviewRow {
  item_id: string;
  name: string;
  no_data: boolean;
}

// source_admin.go sourcePreviewResponse — the SAME rows composed under the
// live gates (before) and the request's hypothetical vector (after) —
// symmetric by construction (one row slice, composed twice), so before[i]
// and after[i] are the same row.
export interface SourcePreviewResponse {
  before: SourcePreviewRow[];
  after: SourcePreviewRow[];
}

// plugin_admin.go pluginAdminBinding — one module binding row of one plugin's
// config block (plugin-admin-surfaces): module_id binds kind ("scanner" |
// "metadata"). Metadata rows additionally carry the chain priority, the
// config-enabled flag (pre-gate), the auth mode, and the declared display
// fields; every row carries its options. display_fields / options travel as
// raw JSON on the Go side (json.RawMessage — embedded, never re-marshaled), so
// after the verbatim parse they arrive as plain JSON values: typed `unknown`
// because the SPA renders them verbatim (pretty-printed) and NEVER interprets
// config semantics. Optional in TS like every omitempty field.
export interface PluginAdminBinding {
  module_id: string;
  kind: string; // "scanner" | "metadata"
  priority?: number;
  enabled?: boolean;
  auth_mode?: string;
  display_fields?: unknown;
  options?: unknown;
  // required_secrets — the additive per-binding verdicts object
  // (plugin_admin.go:41-48): the plugin's declared secret names mapped to
  // whether THIS binding's options provide each (per-binding options make
  // per-binding verdicts). Omitted entirely when the plugin declares no
  // secrets — absence means "no declarations", never a type hole. The
  // redaction law holds on the serve side: the served options omit secret
  // VALUES; presence lives here, in the verdicts.
  required_secrets?: Record<string, boolean>;
}

// plugin_admin.go pluginAdminEffective — one plugin's module-scope
// enabled verdicts (the same gate resolution /admin/sources serves, keyed by
// module id). Absent from the wire when no module's metadata chain binds the
// plugin (a scanner-only plugin carries no verdicts) — optional in TS.
// Rendered verbatim: the SPA never resolves gates client-side.
export interface PluginAdminEffective {
  modules: Record<string, boolean>;
}

// plugin_admin.go pluginAdminPlugin — one loaded plugin's row: boot-literal
// identity, the health snapshot when the plugin reported, capability chips,
// module-scope effective verdicts, config bindings, and the per-plugin
// failure count. Optional health/effective/failures in TS like every
// additive field — absence is "not reported / no verdicts / no rows", never
// a type hole.
export interface PluginAdminPlugin {
  plugin_id: string;
  name: string;
  description: string;
  capabilities: string[];
  health?: PluginHealth;
  effective?: PluginAdminEffective;
  config: PluginAdminBinding[];
  // failures — the additive per-plugin ledger count (client-relayed-fetch
  // D10): the enrichment-failure rows CURRENTLY STORED for the plugin,
  // never a lifetime total (the ledger keeps none). Always on the wire (the
  // Go field has no omitempty — a plugin the ledger holds nothing for
  // serves 0); optional in TS so an absent field floors to 0, never a type
  // hole. Rendered verbatim by the Plugins page's «Ошибки» column.
  failures?: number;
}

// plugin_admin.go pluginAdminResponse — empty array, never null
export interface PluginsResponse {
  plugins: PluginAdminPlugin[];
}

// plugin_admin.go pluginLogsResponse — the plugin's host-captured bounded
// stderr tail, oldest line first (in-memory: a server restart empties it).
export interface PluginLogsResponse {
  plugin_id: string;
  lines: string[];
}

// handlers.go itemResponse
export interface ItemResponse {
  item: ItemDTO;
}
// ListItemsParams carries the /items query: the library page context, the
// status filter ("" / undefined = all statuses), and the folder filters of the
// photos chip lane — path_prefix pages only items under that folder (any
// depth), top_level=true only "/"-free paths. They are mutually exclusive on
// the wire (api 400s on both) and the request omits whichever is unset.
//
// facets (additive facet filters): the movies grid's
// facet chips ride here as the param-keyed FacetSelection record — every
// selected entry is appended verbatim as ?{param}={value}. NO per-key fields:
// the served param names ARE the wire contract (zero per-key code paths).
// The endpoint-exclusion law lives at the chip lane (FacetChips' exclude),
// not in this shape — /items ignores a facet `status` param server-side (its
// `status` name is pinned to the enrichment-lifecycle filter), so the lane
// never renders nor sends one.
export interface ListItemsParams {
  library: number;
  status?: string;
  path_prefix?: string;
  top_level?: boolean;
  facets?: FacetSelection;
  limit?: number;
  offset?: number;
}

// FacetSelection — a grid's active facet chips, keyed by the SERVED param:
// one picked value per param at most (the server
// takes a single value per param), absent = unselected. The record IS the
// query — the listing builders append every entry verbatim — so the grid
// never re-derives a key→param mapping client-side.
export type FacetSelection = Record<string, string>;

// FacetValueDTO — one counted facet value (facets.go facetValueDTO): the
// served fact rendered verbatim with its per-library count. Count >= 1 always
// (the browse-side build never materializes a zero).
export interface FacetValueDTO {
  value: string;
  count: number;
}

// FacetDTO — one facet key's counted values (facets.go facetDTO): only keys
// some document's resolved fact block carries are present; a photo library
// serves an empty list. param is the served query parameter the facet's
// filter rides on the listing endpoints — the chip lane keys selection and
// toggles by it, never by the key.
export interface FacetDTO {
  key: string;
  param: string;
  values: FacetValueDTO[];
}

// FacetsResponse — the GET /libraries/{id}/facets wire shape (facets.go
// facetsResponse): facets is never null — an empty list, never a type hole.
export interface FacetsResponse {
  facets: FacetDTO[];
}

// SearchCandidate — one served candidate of the interactive source search
// (identify-match-override): the convention field names verbatim, the
// optionals ABSENT when the source did not serve them. The client renders
// the served order and never re-scores.
export interface SearchCandidate {
  external_id: string;
  title: string;
  kind: string;
  russian_title?: string;
  year?: number;
  episodes?: number;
  poster?: string;
}

// SearchCandidatesResponse — the search passthrough's 200 body: the source's
// candidates in its served order.
export interface SearchCandidatesResponse {
  candidates: SearchCandidate[];
}

// SeriesIdentifyRequest — the PUT /series/{id}/identify body: the source to
// re-anchor under and the picked upstream id, both required non-empty.
export interface SeriesIdentifyRequest {
  source_id: string;
  external_id: string;
}

// SeriesIdentifyResult — the 202 answer: queued reports the anchor write +
// strip landing; stripped rows re-derive now; deferred rows were lease-held
// and kept their data (the overlay surfaces the staleness honestly).
export interface SeriesIdentifyResult {
  queued: boolean;
  stripped: number;
  deferred: number;
}

// auth.go loginRequest / loginResponse (l6-accounts 7.2) — the POST
// /api/v1/auth/login pair, mirrored verbatim. Field names match the JSON
// tags EXACTLY (INV-verbatim-field-names). The response's token is the RAW
// session token — it crosses the wire exactly once and is stored as the
// caller's credential (the mellifera.token slot via lib/auth setToken); only
// its SHA-256 lives at rest server-side.
export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
}

// profile.go profileGroup (l6-accounts 8.1) — one group entry of the
// caller's own profile: the member facts {id, name} only, never a group's
// doc document (that is the admin surfaces' 9.x wire).
export interface ProfileGroup {
  id: number;
  name: string;
}

// profile.go profileResponse (l6-accounts 8.1) — the GET /profile wire
// shape, mirrored verbatim. Field names match the JSON tags EXACTLY
// (INV-verbatim-field-names). kind is the principal's user-backedness fact:
// "admin" (env admin token), "user" (ANY user-backed principal — a login
// session, an admin-role session, or a device bound to a user), "device"
// (an unbound device). user_id is present ONLY on kind "user" (omitempty) —
// absence means no backing user, never a type hole. role is the served
// literal ("admin" for the env admin and admin-role sessions, "user" for
// user-role sessions, "client" for a device). prefs is the caller's stored
// document verbatim ("{}" for the env admin, null for a device) — the SPA
// owns its shape (ProfilePrefs below); the identity block renders none of
// it (the preference document is the playback surface's concern, 8.4).
export interface ProfileDTO {
  kind: "admin" | "user" | "device";
  user_id?: number;
  name: string;
  role: string;
  groups: ProfileGroup[];
  prefs: ProfilePrefs | null;
}

// ProfilePrefs — the SPA-owned shape of the per-user preference document
// (l6-accounts 8.4). The backend stores the bytes VERBATIM and never merges
// (profile.go putProfilePrefs — a PUT is the whole replacement), so this
// shape exists only client-side. `auto_next` is the durable per-user
// auto-next playback flag: absent means the env watch-defaults answer (the
// fallback law — the document overrides a knob only where it carries the
// key); `false` disables the countdown autoplay. Future keys ride the index
// signature WITHOUT touching this interface. Every writer must
// READ-MERGE-WRITE through the shared ["profile"] cache — spread the SERVED
// document and PUT the merged whole (see putProfilePrefs) — so surfaces
// writing different keys can never clobber each other.
export interface ProfilePrefs {
  auto_next?: boolean;
  [key: string]: unknown;
}

// admin_users.go wire shapes (l6-accounts 9.1) — the users admin surface,
// mirrored verbatim. Field names match the JSON tags EXACTLY
// (INV-verbatim-field-names). The list NEVER carries a password hash (the
// hash-at-rest law — the wire row is display facts only).

// admin_users.go adminUser — one user as every users surface sees it:
// display facts + the role (user | admin) + the disable posture. NO hash,
// NO prefs document.
export interface AdminUser {
  id: number;
  username: string;
  display_name: string;
  role: string;
  disabled: boolean;
  created_at: string;
  updated_at: string;
}

// admin_users.go adminUserCreated — the POST /admin/users response: the
// created row's fields flattened plus the ONE-WAY-DOOR notice. notice is
// present ONLY when the create was the FIRST user ever (omitempty — a
// second creation carries no notice field at all); its wording is served
// by the backend and the SPA renders it VERBATIM.
export interface AdminUserCreated extends AdminUser {
  notice?: string;
}

// admin_users.go adminUsersResponse — empty array, never null
export interface AdminUsersResponse {
  users: AdminUser[];
}

// admin_users.go create request — username (lowercase-normalized server-side)
// + password (hashed with argon2id before rest).
export interface AdminUserCreateRequest {
  username: string;
  password: string;
}

// admin_users.go patch request — pointer fields, partial by construction:
// an absent field leaves the column unchanged, so a role change sends ONLY
// {role} and a disable toggle sends ONLY {disabled}.
export interface AdminUserPatch {
  role?: string;
  disabled?: boolean;
}

// admin_groups.go wire shapes (l6-accounts 9.2) — the groups admin surface,
// mirrored verbatim. Groups are id-ADDRESSED (names are case-preserved
// display values; renames never move the id).

// admin_groups.go adminGroup — one group row. doc is the schema-versioned
// mute document stored VERBATIM (shape-only validated server-side — one
// JSON object else 400): the current vocabulary lives under the "mutes" key
// (identity/group.go — {"mutes": {plugin_id: true}}, metadata_source_prefs
// shaped), but the SPA never assumes more keys than it writes; every
// non-mutes key (operator extension or future vocabulary) must survive a
// mute toggle WHOLE. Optional in TS like every additive field — a group
// created without a doc answers without one.
export interface AdminGroup {
  id: number;
  name: string;
  doc?: Record<string, unknown>;
  schema_version: number;
  created_at: string;
  updated_at: string;
}

// admin_groups.go adminGroupsResponse — empty array, never null
export interface AdminGroupsResponse {
  groups: AdminGroup[];
}

// admin_groups.go group member-collections rows (l6-accounts 9.2): one
// member Collection's library id and its display position. The served list
// is position-ordered; the SPA renders the order verbatim.
export interface AdminGroupCollection {
  library_id: number;
  position: number;
}

// admin_groups.go adminGroupCollectionsResponse — empty array, never null
export interface AdminGroupCollectionsResponse {
  collections: AdminGroupCollection[];
}

// admin_scoping.go wire shapes (l6-accounts 9.3) — the bind / adopt /
// visibility-explain surface, mirrored verbatim.

// admin_scoping.go adminVisibilityGroup — one granting group of the explain
// answer: the group's id, display name, and the position its grant carries.
export interface AdminVisibilityGroup {
  group_id: number;
  group_name: string;
  position: number;
}

// admin_scoping.go adminVisibilityExplain — the GET
// /admin/visibility-explain answer: the resolved grant for one
// (user, collection) pair. An UNKNOWN library is NOT a 404 — the orphan law
// mirrored: visible:false with empty granting_groups. chain_mutes is the
// mute-wins merge of the user's groups' mute documents.
export interface AdminVisibilityExplain {
  user_id: number;
  library_id: number;
  visible: boolean;
  granting_groups: AdminVisibilityGroup[];
  visible_library_ids: number[];
  chain_mutes: Record<string, boolean>;
}

// pairing.go wire shapes (device-pairing) — the seven-route pairing surface
// mirrored verbatim. Field names match the JSON tags EXACTLY
// (INV-verbatim-field-names): pairing_id / code / device_token / status.
// created_at / expires_at are raw RFC3339 stamps as persisted.

// pairing.go pairCreateResponse — the POST /api/v1/pair 200 body: the
// capability id the device polls against and the code the admin compares on
// screen (the code itself authenticates nothing — the pairing_id is the
// capability).
export interface PairingRequest {
  pairing_id: string;
  code: string;
}

// pairing.go pairWaitResponse — the GET /api/v1/pair/{id}/wait 200 body.
// device_token is present ONLY on the approved-and-unconsumed poll — the
// token's single ride over the wire (the pickup read consumes the request).
// Optional in TS like every omitempty field: absence means "no token yet",
// never a type hole.
export interface PairingWait {
  status: string; // "pending" | "approved" | "denied" | "expired" | "consumed"
  device_token?: string;
}

// pairing.go pairingDTO — one pending pairing request as the admin list sees
// it: id, code, and the TTL stamps. Status is implicit — the list is
// pending-only.
export interface AdminPairing {
  pairing_id: string;
  code: string;
  created_at: string;
  expires_at: string;
}

// pairing.go pairingsResponse — empty array, never null
export interface AdminPairingsResponse {
  pairings: AdminPairing[];
}

// pairing.go pairingActionResponse — the approve endpoint's 200 body (the
// new status verbatim). Deny answers a bare 200 with no body; revoke a 204.
export interface PairingActionResponse {
  pairing_id: string;
  status: string;
}

// pairing.go deviceDTO — one paired device as the admin list sees it. The
// token itself is hash-at-rest and NEVER rendered here (pairing INV3); code
// is the approval code, kept for recognition. user_id is the bind posture
// (l6-accounts 9.3): the bound user's id, 0 when the row is unbound (the
// legacy see-all viewer) — the bind affordance on the devices list renders
// both states from this field. debug is the device's telemetry flag
// (android-tv-app 3.1) — ALWAYS present (no omitempty server-side): false is
// the quiet default, true gates the client's debug beacons.
export interface AdminDevice {
  device_id: string;
  code: string;
  user_id: number;
  created_at: string;
  debug: boolean;
}

// pairing.go devicesResponse — empty array, never null
export interface AdminDevicesResponse {
  devices: AdminDevice[];
}

// Canonical error body inner object (handlers.go:364-385; arch §11.6).
export interface ApiErrorBody {
  code: string;
  message: string;
  retryable: boolean;
}

// ApiError — thrown for any non-2xx response carrying (or failing to carry) the
// canonical body. Carries the parsed {code,message,retryable} so the UI can
// surface code + message inline and offer a retry affordance when retryable.
export class ApiError extends Error {
  readonly code: string;
  readonly retryable: boolean;
  readonly status: number;

  constructor(
    status: number,
    body: ApiErrorBody,
  ) {
    super(body.message);
    this.name = "ApiError";
    this.status = status;
    this.code = body.code;
    this.retryable = body.retryable;
  }
}

// Endpoint path constants — ALL pre-existing (router.go:92-94,98-100 + the
// web-ui-phase-3 additions + the media-preview media route). GET
// /api/v1/items[/{id}[/media]] are the routes the item surfaces consume.
// MediaVariant — the variants GET /api/v1/items/{id}/media serves today
// (reviewer FLAG S2): "thumb" is the frame-grabber JPEG. A union (not string)
// makes an illegal variant unrepresentable at compile time — the server would
// 400 it, but the type keeps the mistake local.
export type MediaVariant = "thumb";

export const ENDPOINTS = {
  libraries: "/api/v1/libraries",
  library: (id: number): string => `/api/v1/libraries/${id}`,
  scan: (id: number): string => `/api/v1/libraries/${id}/scan`,
  // libraryRefresh — POST /api/v1/libraries/{id}/refresh (enrich_admin.go
  // libraryRefresh, ui-management pass 2): the per-plugin re-enrichment
  // kickoff; row_ids scopes the sweep to the given opaque row ids (the SPA
  // always sends exactly one — per-row refresh; omitted/empty = the
  // whole-library sweep, which the Manage overlay owns).
  libraryRefresh: (id: number): string => `/api/v1/libraries/${id}/refresh`,
  // enrichPreview — GET /libraries/{id}/enrich/preview?plugin_id=
  // (enrich_admin.go enrichPreview, ui-management pass 3): the per-plugin
  // drift preview the Manage overlay's Refresh metadata section shows
  // BEFORE enabling its trigger; `plugin_id` is a REQUIRED query parameter
  // (a missing one 400s).
  enrichPreview: (id: number): string =>
    `/api/v1/libraries/${id}/enrich/preview`,
  // enrichFailures — GET /api/v1/enrich/failures (enrich_admin.go
  // enrichFailures, client-relayed-fetch D10): the enrichment failure
  // ledger. Optional plugin_id/limit/offset query params scope the
  // newest-first window; a no-parameter request answers the FULL
  // unfiltered ledger, byte-identical to the pre-D10 contract.
  enrichFailures: "/api/v1/enrich/failures",
  librarySummary: (id: number): string => `/api/v1/libraries/${id}/summary`,
  libraryFolders: (id: number): string => `/api/v1/libraries/${id}/folders`,
  adminStatus: "/api/v1/admin/status",
  // adminSources / adminSource / sourcePreview / librarySource — the Sources
  // admin surface (plugin-title-enrichment 6.2, source_admin.go). GET lists
  // every loaded plugin with its chain positions and effective gate
  // resolution (?title_counts=true adds the on-demand per-plugin title
  // tally); PATCH flips a plugin's module-wide gate and answers {queued};
  // PUT/DELETE write/clear ONE library's gate row (both answer 204, the
  // DELETE an idempotent clear-to-inherit); POST composes the symmetric
  // before/after preview under a hypothetical gate vector (a pure read —
  // it writes no gate).
  adminSources: "/api/v1/admin/sources",
  adminSource: (pluginId: string): string => `/api/v1/admin/sources/${pluginId}`,
  sourcePreview: "/api/v1/admin/sources/preview",
  librarySource: (id: number, pluginId: string): string =>
    `/api/v1/libraries/${id}/sources/${pluginId}`,
  // adminPlugins / adminPluginLogs / adminModuleSourceOptions — the Plugins
  // admin surface (plugin-admin-surfaces, plugin_admin.go). GET /admin/plugins
  // lists every loaded plugin with its health snapshot, capability chips,
  // module-scope effective verdicts, and config bindings — read-only except
  // the binding options editor (plugin-options-ui): the Sources surface still
  // owns the gate writes, while the ONE options write rides
  // PUT /admin/modules/{module_id}/sources/{plugin_id}/options (module_id
  // before plugin_id); GET /admin/plugins/{plugin_id}/logs serves the
  // plugin's host-captured last logs on demand (oldest-first tail). 503
  // "unavailable" when a closure is unwired, 400 bad_request for an unknown
  // plugin id, 500 closure error — all canonical, surfaced inline by the
  // caller without auto-retry.
  adminPlugins: "/api/v1/admin/plugins",
  adminPluginLogs: (pluginId: string): string =>
    `/api/v1/admin/plugins/${pluginId}/logs`,
  adminModuleSourceOptions: (moduleId: string, pluginId: string): string =>
    `/api/v1/admin/modules/${moduleId}/sources/${pluginId}/options`,
  // libraryFacets — GET /api/v1/libraries/{id}/facets (facets.go
  // libraryFacets): the index's per-library facet
  // aggregates, viewer-scoped like every browse route. Only getLibraryFacets
  // should call it.
  libraryFacets: (id: number): string => `/api/v1/libraries/${id}/facets`,
  items: "/api/v1/items",
  item: (id: string): string => `/api/v1/items/${id}`,
  // itemMedia — GET /api/v1/items/{id}/media (handlers.go itemMedia,
  // media-preview group 1; browse bearer gate). `variant` "thumb" requests the
  // frame-grabber JPEG — call it ONLY when hasFrameGrabberThumb(doc) is true,
  // because a thumb miss is a 404 (D6's strict contract). The bytes go through
  // fetchItemMediaObjectUrl, never an <img src> (an img channel cannot carry
  // the bearer header — D5).
  itemMedia: (id: string, variant?: MediaVariant): string =>
    variant === undefined
      ? `/api/v1/items/${id}/media`
      : `/api/v1/items/${id}/media?variant=${variant}`,
  // itemSidecar — GET /api/v1/items/{id}/media?variant=sidecar&n=<int>
  // (handlers.go mediaVariantSidecar, serial-watch-flow D-3/D-4): the
  // document-indexed sidecar file, served verbatim (same static-bytes
  // posture as thumb). `n` indexes parsed.sidecars — the FULL stored list,
  // audio sidecars included, the same index space the descriptor's
  // voiceovers resolve against. 400 for a missing/non-integer/negative n;
  // 404 for an out-of-range index, absent sidecar facts, or a missing file
  // (canonical, surfaced inline by the caller — never retried blindly).
  itemSidecar: (id: string, n: number): string =>
    `/api/v1/items/${id}/media?variant=sidecar&n=${String(n)}`,
  series: "/api/v1/series",
  seriesEpisodes: (id: string): string => `/api/v1/series/${id}/episodes`,
  // search — GET /api/v1/search (search.go search): the
  // grouped global search over the composed-name index — ≤8 series + ≤8
  // items, server-ranked. Only the `search` read should call it.
  search: "/api/v1/search",
  // sourceSearch / seriesIdentify — the identify overlay pair (identify-
  // match-override, identify.go). GET /admin/sources/{plugin_id}/search
  // passes the operator's interactive search through to the named source
  // (400 search_unsupported for a source without search, 502 upstream_error
  // with retry disabled for a failed fetch); PUT /series/{id}/identify
  // re-anchors the series' identity to the picked candidate (202 {queued,
  // stripped, deferred}; the strip + re-derive run in the background).
  sourceSearch: (pluginId: string): string =>
    `/api/v1/admin/sources/${pluginId}/search`,
  seriesIdentify: (id: string): string => `/api/v1/series/${id}/identify`,
  // Title override verbs (serial-watch-flow 2.1, the admin rename routes):
  // PUT sets the override (200 with the stored record), DELETE clears it
  // (204, idempotent). 400 bad_request for a whitespace-only/non-string
  // title, 404 not_found for an unknown id — both canonical, surfaced
  // inline by the caller without auto-retry.
  seriesTitle: (id: string): string => `/api/v1/series/${id}/title`,
  itemTitle: (id: string): string => `/api/v1/items/${id}/title`,
  // itemParsers — PUT /api/v1/items/{id}/parsers (parsers.go putItemParsers,
  // ui-management pass 2): the FULL replacement attachment write — the body's
  // ordered parser id list becomes the stored extra_parsers verbatim, an
  // empty list clears.
  itemParsers: (id: string): string => `/api/v1/items/${id}/parsers`,
  progress: "/api/v1/progress",
  // home — GET /api/v1/home (internal/api/home.go): the
  // ONE server-composed continue rail the SPA's home surface renders from —
  // ≤50 scored ContinueRows, no parameters by design. Only getHome should
  // call it.
  home: "/api/v1/home",
  // Playback verbs (packaged-playback): the read-only descriptor and the
  // single playback mutation (POST /play with {retry:true} re-enqueues a
  // failed packaging run; from_seconds is reserved server-side).
  playback: (id: string): string => `/api/v1/items/${id}/playback`,
  play: (id: string): string => `/api/v1/items/${id}/play`,
  // playbackEvents — POST /api/v1/playback-events (playback_events.go
  // playbackEvent, tv-playback-unblock): the fire-and-forget failure beacon
  // (fatal hls error / direct-lane media error / preparing stall). 204 no
  // body; 400 bad_request for a malformed payload; 429 rate_limited past the
  // per-client burst. Browse role group — device tokens ride the same
  // wrapper as every other browse call. Only sendPlaybackEvent should call
  // it: the sender owns the swallow-everything posture.
  playbackEvents: "/api/v1/playback-events",
  // progressItem — PUT /api/v1/progress/{item_id} (the player's position
  // reporting channel; same browse bearer posture as every other call).
  progressItem: (id: string): string => `/api/v1/progress/${id}`,
  // itemState — PUT /api/v1/items/{id}/state (handlers.go putItemState,
  // collections-ux 1.2): the watched-toggle write — {"state": "watched" |
  // "unwatched"}. Browse group, registered beside the progress write. Only
  // putItemState should call it.
  itemState: (id: string): string => `/api/v1/items/${id}/state`,
  // watchDefaults — GET /api/v1/watch-defaults (watch_defaults.go,
  // watch-flow-polish D1): the served auto-next countdown seconds — the
  // layer's one env-wired shape (MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS,
  // default 10, floored at 1, resolved server-side). AutoNext reads it via
  // useWatchDefaults; the SPA never bakes a fallback value (Q5).
  watchDefaults: "/api/v1/watch-defaults",
  // Pairing verbs (device-pairing, pairing.go): POST /pair and GET
  // /pair/{id}/wait are the UNAUTHENTICATED device bootstrap (the 128-bit
  // pairing_id is the capability — the pair group runs without the auth
  // middleware); the admin adjudication and registry verbs ride the admin
  // token like every other admin surface.
  pair: "/api/v1/pair",
  pairWait: (id: string): string => `/api/v1/pair/${id}/wait`,
  adminPairings: "/api/v1/admin/pairings",
  adminPairingApprove: (id: string): string =>
    `/api/v1/admin/pairings/${id}/approve`,
  adminPairingDeny: (id: string): string => `/api/v1/admin/pairings/${id}/deny`,
  adminDevices: "/api/v1/admin/devices",
  adminDevice: (id: string): string => `/api/v1/admin/devices/${id}`,
  // authLogin — POST /api/v1/auth/login (auth.go login, l6-accounts 7.2):
  // the UNAUTHENTICATED username+password bootstrap that mints a session
  // token (mounted beside the pairing verbs; 429 rate_limited past 5
  // failures per (IP, username) per 5m; the auth failure is a UNIFORM 401 —
  // wrong password, unknown user, and disabled user are byte-identical on
  // the wire, no enumeration).
  authLogin: "/api/v1/auth/login",
  // profile — GET /api/v1/profile (profile.go profile, l6-accounts 8.1): the
  // caller's resolved identity — kind/name/role/groups/prefs per principal
  // kind. Authenticated (browse group); rides the standard wrapper so a dead
  // credential's 401 rotates through handle401 exactly like every other
  // bearer call (unlike the login verb, a /profile 401 IS a dead-credential
  // case).
  profile: "/api/v1/profile",
  // profilePrefs — PUT /api/v1/profile/prefs (profile.go putProfilePrefs,
  // l6-accounts 8.4): replaces the CALLER's per-user preference document
  // WHOLE (204 — the body IS the document; identity stores it verbatim and
  // NEVER merges server-side). 409 conflict when the principal carries no
  // per-user document (env admin token, unbound device) — surfaced, never
  // swallowed; 404 not_found for a dangling credential.
  profilePrefs: "/api/v1/profile/prefs",
  // Art object + poster override family (artwork): GET /art/object/{oid}
  // serves the stored poster bytes through the authenticated channel (an
  // <img src> cannot carry the bearer header — the fetchItemMediaObjectUrl
  // posture); the series/items poster routes are the candidates read (GET
  // …/posters), the selection pin (PUT …/poster {selection}), the multipart
  // upload (POST …/poster, part "file") and the chain reset (DELETE,
  // idempotent 204).
  artObject: (oid: string): string => `/api/v1/art/object/${oid}`,
  seriesPosters: (id: string): string => `/api/v1/series/${id}/posters`,
  seriesPoster: (id: string): string => `/api/v1/series/${id}/poster`,
  itemPosters: (id: string): string => `/api/v1/items/${id}/posters`,
  itemPoster: (id: string): string => `/api/v1/items/${id}/poster`,
  // Users admin verbs (admin_users.go, l6-accounts 9.1): POST creates (201 —
  // the FIRST-user response carries the one-way-door `notice`, rendered
  // verbatim); PATCH {role?, disabled?} is partial (pointer fields — an
  // absent field leaves the column unchanged); PUT …/password resets (204,
  // that user's sessions die); DELETE removes (204 + the state cascade, or
  // 409 conflict — the LAST-USER GUARD; the panel mirrors it client-side by
  // disabling delete while one user remains). POST …/adopt-legacy (9.3) is
  // a bare 204 — the one-shot newer-wins merge of the user_id=0 ledger slot
  // into the user's slots; the server is idempotent (a second call is a
  // no-op) and answers NO counts.
  adminUsers: "/api/v1/admin/users",
  adminUser: (id: number): string => `/api/v1/admin/users/${String(id)}`,
  adminUserPassword: (id: number): string =>
    `/api/v1/admin/users/${String(id)}/password`,
  adminUserAdopt: (id: number): string =>
    `/api/v1/admin/users/${String(id)}/adopt-legacy`,
  // Groups admin verbs (admin_groups.go, l6-accounts 9.2): id-addressed
  // (names are case-preserved display values; renames never move the id).
  // Members ride …/users (add by USERNAME — the delete names the user too);
  // member Collections ride …/collections ({library_id, position} — the
  // position law: same-group re-add REPLACES via upsert, cross-group
  // overlap allowed); the mute document rides …/doc (PUT — WHOLE
  // replacement, never merged server-side; shape-only validated; the SPA
  // does the read-merge-write).
  adminGroups: "/api/v1/admin/groups",
  adminGroup: (id: number): string => `/api/v1/admin/groups/${String(id)}`,
  adminGroupUsers: (id: number): string =>
    `/api/v1/admin/groups/${String(id)}/users`,
  adminGroupUser: (id: number, username: string): string =>
    `/api/v1/admin/groups/${String(id)}/users/${encodeURIComponent(username)}`,
  adminGroupCollections: (id: number): string =>
    `/api/v1/admin/groups/${String(id)}/collections`,
  adminGroupCollection: (id: number, libraryId: number): string =>
    `/api/v1/admin/groups/${String(id)}/collections/${String(libraryId)}`,
  adminGroupDoc: (id: number): string =>
    `/api/v1/admin/groups/${String(id)}/doc`,
  // adminDeviceUser — PUT /api/v1/admin/devices/{id}/user
  // (admin_scoping.go adminDeviceBind, l6-accounts 9.3): bind (204) — the
  // body carries {user_id: number}; {user_id: null} (or an omitted field)
  // UNBINDS to the legacy viewer. A session-credential id in the path is a
  // 404 (the kind-guard — only device rows bind).
  adminDeviceUser: (id: string): string =>
    `/api/v1/admin/devices/${id}/user`,
  // adminDeviceDebug — PUT /api/v1/admin/devices/{id}/debug
  // (admin_scoping.go adminDeviceDebug, android-tv-app 3.1): the body
  // {debug: <bool>} IS the new state (whole replacement — the boolean
  // replaces the column verbatim; the paired client reads the flag back
  // through its own /profile). A non-integer id or malformed body is a 400;
  // an unknown id — or a session credential addressed by its rowid — is a
  // 404 (the kind-guard).
  adminDeviceDebug: (id: string): string =>
    `/api/v1/admin/devices/${id}/debug`,
  // visibilityExplain — GET /api/v1/admin/visibility-explain
  // (admin_scoping.go adminVisibilityExplainGet, l6-accounts 9.3): the
  // resolved grant for one (user_id, library_id) pair — both query params
  // required. An unknown library is NOT a 404: visible:false with empty
  // granting_groups (the orphan law mirrored).
  visibilityExplain: "/api/v1/admin/visibility-explain",
} as const;

// updateLibrary — PATCH /api/v1/libraries/{id} (handlers.go updateLibrary).
// Sends only the present fields (Go decodes pointers — an absent field leaves
// the column unchanged). 200 with the updated libraryDTO; 400 with the
// canonical bad_request body when root_path/module_id appear (immutable) or
// the body is non-canonical; 404 not_found for an unknown id. The caller
// surfaces those errors inline — no auto-retry (mutations are retry:0).
export async function updateLibrary(
  id: number,
  req: UpdateLibraryRequest,
): Promise<LibraryDTO> {
  return apiRequest<LibraryDTO>(ENDPOINTS.library(id), {
    method: "PATCH",
    // apiRequest JSON.stringifies non-string bodies and sets Content-Type;
    // the cast bridges RequestInit.body's narrower BodyInit type (same bridge
    // as useCreateLibrary).
    body: req as unknown as BodyInit,
  });
}

// getLibrary — GET /api/v1/libraries/{id} (handlers.go getLibrary,
// element-pages 3.4). The library row plus the additive module presentation
// block (`module`: identity_fields + the ordered parser bindings with
// display_fields) — the element page's chain/identity source. 404 with the
// canonical not_found body for an unknown library.
export async function getLibrary(id: number): Promise<LibraryDTO> {
  return apiRequest<LibraryDTO>(ENDPOINTS.library(id));
}

// getLibrarySummary — GET /api/v1/libraries/{id}/summary (handlers.go
// librarySummary). Constant-time aggregate on the server; 404 with the
// canonical not_found body for an unknown library.
export async function getLibrarySummary(id: number): Promise<LibrarySummary> {
  return apiRequest<LibrarySummary>(ENDPOINTS.librarySummary(id));
}

// getLibraryFolders — GET /api/v1/libraries/{id}/folders (handlers.go
// libraryFolders). Subfolder prefixes + item counts, path-sorted; depth-1 by
// default, `?depth=` rides the request only when set (server caps above 5);
// 404 with the canonical not_found body for an unknown library.
export async function getLibraryFolders(
  id: number,
  depth?: number,
): Promise<LibraryFoldersResponse> {
  const path = ENDPOINTS.libraryFolders(id);
  return apiRequest<LibraryFoldersResponse>(
    depth === undefined ? path : `${path}?depth=${depth}`,
  );
}

// listItems — GET /api/v1/items?library=&status=&limit=&offset= (handlers.go:
// 216-230). `library` is required (server INV); `status` is sent only when set
// (empty = all); limit/offset are sent only when provided (server default
// limit 50). Builds the query string here so callers pass typed params.
export async function listItems(params: ListItemsParams): Promise<ItemsResponse> {
  const qs = new URLSearchParams();
  qs.set("library", String(params.library));
  if (params.status) {
    qs.set("status", params.status);
  }
  if (params.path_prefix) {
    qs.set("path_prefix", params.path_prefix);
  }
  if (params.top_level !== undefined) {
    qs.set("top_level", "true");
  }
  for (const [param, value] of Object.entries(params.facets ?? {})) {
    if (value) {
      qs.set(param, value);
    }
  }
  if (params.limit !== undefined) {
    qs.set("limit", String(params.limit));
  }
  if (params.offset !== undefined) {
    qs.set("offset", String(params.offset));
  }
  return apiRequest<ItemsResponse>(`${ENDPOINTS.items}?${qs.toString()}`);
}

// getLibraryFacets — GET /api/v1/libraries/{id}/facets (facets.go
// libraryFacets): the library's facet aggregates in the
// served order (count desc, value asc), served verbatim. `folder` scopes the
// counts to the /items folder params verbatim — a non-empty folder appends
// path_prefix, the "" folder (top-level files) appends top_level=true, null
// rides nothing (the getLibraryFolders depth ride-only-when-set idiom,
// URLSearchParams-encoded like listItems). 404 for a library
// outside the caller's visible set (the visibility conjunct — surfaced by the
// caller like any canonical error); 503 "unavailable" when the facets closure
// is unwired (a wiring fact — the chips hide, they never fake counts).
export async function getLibraryFacets(
  id: number,
  folder?: string | null,
): Promise<FacetsResponse> {
  const path = ENDPOINTS.libraryFacets(id);
  const qs = new URLSearchParams();
  if (folder) {
    qs.set("path_prefix", folder);
  } else if (folder === "") {
    qs.set("top_level", "true");
  }
  return apiRequest<FacetsResponse>(
    qs.size > 0 ? `${path}?${qs.toString()}` : path,
  );
}

// ListProgressParams — the optional GET /progress query knobs. limit: server
// default 20, clamped to max 100; a PRESENT non-integer limit is a 400 — omit
// it unless the caller really wants a specific page size. includeWatched:
// watched-states 1.3 — the default listing withdraws completed-watch rows;
// `?include=watched` restores them (400 on any other include value — the
// strict-parse precedent), and the restored rows carry watched: true.
export interface ListProgressParams {
  limit?: number;
  includeWatched?: boolean;
}

// listProgress — GET /api/v1/progress[?limit=][&include=watched] (handlers.go
// listProgress). Newest-first, positive positions only (server INV).
export async function listProgress(
  params: ListProgressParams = {},
): Promise<ProgressListResponse> {
  const qs = new URLSearchParams();
  if (params.limit !== undefined) {
    qs.set("limit", String(params.limit));
  }
  if (params.includeWatched) {
    qs.set("include", "watched");
  }
  const path =
    qs.size > 0 ? `${ENDPOINTS.progress}?${qs.toString()}` : ENDPOINTS.progress;
  return apiRequest<ProgressListResponse>(path);
}

// ---- Home continue rail ------------------------------------------------------
//
// home.go's wire shapes, mirrored verbatim — the SPA renders these served
// fields and derives NOTHING: no name composition (display_name is served),
// no next pick (next is served or absent), no duration guess
// (duration_seconds is served or omitted).

// home.go continueCurrent — one row's resume point. season/episode carry the
// parsed episode identity when the document has one (omitted for films);
// duration_seconds is the ffprobe fact or OMITTED — the honest absence a
// client renders as a bar-less row.
export interface ContinueCurrent {
  item_id: string;
  display_name: string;
  season?: number;
  episode?: number;
  episode_title?: string;
  position_seconds: number;
  duration_seconds?: number;
}

// home.go continueNext — the row's Play-able suggestion: the episode item to
// deep-link into and the served SxxEyy label (composed server-side from the
// raw episode facts; the client renders it verbatim). Absent when the row's
// series has nothing strictly after its highest-started episode — and films
// never carry it.
export interface ContinueNext {
  item_id: string;
  label: string;
}

// home.go continueRow — ONE continue rail row. A film or unanchored tv item
// serves series_id/series_display_name as "" (honest absence, never a
// fabricated owner) and never carries next; artwork is the query-time
// composed poster URL (omitempty when nothing composes) — only its served
// proxy form rides the authenticated byte channel (isServedArtPath).
// current is the row's resume point, OPTIONAL (home.go's
// *continueCurrent + omitempty): present iff the entity's resume-max pick
// resolves (a touched row that is not watched-ledgered). When every touched
// row is ledgered the position is spent — the key is GONE from the served
// bytes (never null, never a zero-value resume point) and the row is the
// ANCHOR CARD: the series fields, artwork, and next offer alone, the served
// series display_name the title slot and the next affordance the primary
// one.
export interface ContinueRow {
  series_id: string;
  series_display_name: string;
  library_id: number;
  library_name: string;
  artwork?: string;
  current?: ContinueCurrent;
  next?: ContinueNext;
}

// home.go homeResponse — the GET /api/v1/home body: ≤50 rows, ordered
// rec_score desc with the updated_at tiebreak (the /progress contract
// inherited server-side). Empty array — never null — when the viewer holds
// no positive progress rows.
export interface HomeResponse {
  continue: ContinueRow[];
}

// getHome — GET /api/v1/home (internal/api/home.go home).
// ONE bounded round-trip replacing the home surface's 1+N fan-out; rows are
// the calling viewer's ledger consumption, visibility-conjunct server-side.
export async function getHome(): Promise<HomeResponse> {
  return apiRequest<HomeResponse>(ENDPOINTS.home);
}

// getSeries — GET /api/v1/series?library={id} (handlers.go listSeries). The
// library param is REQUIRED (a non-integer library is a 400 bad_request);
// there are no limit/offset params — the server returns the library's series
// whole, relative_path-ordered. A series' episodes are a SEPARATE call
// (getSeriesEpisodes) and are never fetched eagerly per series.
//
// filters (additive facet filters): the serial
// grid's facet chips ride here — the param-keyed FacetSelection record IS the
// query: every selected entry is appended verbatim as ?{param}={value} ("" =
// no filter server-side; an unknown value serves 200 empty, never an error).
export async function getSeries(
  libraryId: number,
  filters: FacetSelection = {},
): Promise<SeriesListResponse> {
  const qs = new URLSearchParams({ library: String(libraryId) });
  for (const [param, value] of Object.entries(filters)) {
    if (value) {
      qs.set(param, value);
    }
  }
  return apiRequest<SeriesListResponse>(`${ENDPOINTS.series}?${qs.toString()}`);
}

// getSeriesEpisodes — GET /api/v1/series/{id}/episodes (handlers.go
// seriesEpisodes). The id is the opaque ser_ string id, passed through
// verbatim; items come back in the SAME wire shape as GET /api/v1/items
// (itemsResponse). An unknown series id is a 404 with the canonical not_found
// body (surfaced as ApiError{code:"not_found"}).
export async function getSeriesEpisodes(seriesId: string): Promise<ItemsResponse> {
  return apiRequest<ItemsResponse>(ENDPOINTS.seriesEpisodes(seriesId));
}

// search.go searchResponse — the ONE wire shape of GET /api/v1/search:
// the two bounded groups, each entry the SAME grid DTO
// the /series and /items listings serve (SeriesDTO / ItemDTO). Both arrays
// are always present — empty when nothing matched, because no match is 200
// empty, never an error.
export interface SearchResponse {
  series: SeriesDTO[];
  items: ItemDTO[];
}

// search — GET /api/v1/search?q={q} (search.go search).
// `signal` rides the AbortController the palette owns per debounced query:
// the next keystroke's request aborts the previous in-flight one. 400/500
// surface as canonical ApiErrors — the palette renders them inline, retry:0
// (reads never auto-retry).
export async function search(
  q: string,
  signal?: AbortSignal,
): Promise<SearchResponse> {
  const qs = new URLSearchParams({ q });
  return apiRequest<SearchResponse>(`${ENDPOINTS.search}?${qs.toString()}`, {
    signal,
  });
}

// setSeriesTitle — PUT /api/v1/series/{id}/title (titles.go putSeriesTitle,
// serial-watch-flow 2.1). 200 with the stored override record; 400 with the
// canonical bad_request body for a whitespace-only/non-string title, 404
// not_found for an unknown id. The caller surfaces those errors inline —
// no auto-retry (mutations are non-idempotent).
export async function setSeriesTitle(
  id: string,
  title: string,
): Promise<TitleOverrideDTO> {
  return apiRequest<TitleOverrideDTO>(ENDPOINTS.seriesTitle(id), {
    method: "PUT",
    body: { title } as unknown as BodyInit,
  });
}

// setItemTitle — PUT /api/v1/items/{id}/title (titles.go putItemTitle): the
// item id space of setSeriesTitle, same wire contract.
export async function setItemTitle(
  id: string,
  title: string,
): Promise<TitleOverrideDTO> {
  return apiRequest<TitleOverrideDTO>(ENDPOINTS.itemTitle(id), {
    method: "PUT",
    body: { title } as unknown as BodyInit,
  });
}

// apiRequestVoid — the DELETE-side companion to apiRequest: the SAME bearer
// posture and canonical-error rejection, but no body parse — a 204 carries
// no body, and apiRequest's JSON.parse("") would throw on it.
export async function apiRequestVoid(
  path: string,
  init?: RequestInit,
): Promise<void> {
  const token = getBearerToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res: Response = await fetch(path, { ...init, headers });
  if (res.status === 401) {
    handle401();
  }
  if (!res.ok) {
    throw new ApiError(res.status, await errorBody(res));
  }
}

// deleteSeriesTitle — DELETE /api/v1/series/{id}/title (titles.go deleteTitle).
// 204, idempotent by design: clearing an absent override is a no-op that still
// answers 204. The display returns to the chain value once the caller
// invalidates the read.
export async function deleteSeriesTitle(id: string): Promise<void> {
  await apiRequestVoid(ENDPOINTS.seriesTitle(id), { method: "DELETE" });
}

// deleteItemTitle — DELETE /api/v1/items/{id}/title: the item id space of
// deleteSeriesTitle, same idempotent 204 contract.
export async function deleteItemTitle(id: string): Promise<void> {
  await apiRequestVoid(ENDPOINTS.itemTitle(id), { method: "DELETE" });
}

// putItemParsers — PUT /api/v1/items/{id}/parsers (parsers.go putItemParsers,
// ui-management pass 2): FULL replacement of the item's element-only parser
// attachments — the stored list becomes exactly `parsers` in order; an empty
// list clears. 200 with the stored list; 400 bad_request for an unknown or
// capability-mismatched plugin id, 404 not_found for an unknown item — both
// canonical, surfaced inline by the caller (mutations are retry:0 — no
// auto-retry).
export async function putItemParsers(
  id: string,
  parsers: string[],
): Promise<ItemParsersResponse> {
  return apiRequest<ItemParsersResponse>(ENDPOINTS.itemParsers(id), {
    method: "PUT",
    body: { parsers } as unknown as BodyInit,
  });
}

// descriptorInstanceId — the descriptor's STABLE identity (tv-playback-unblock
// D6, amended at GATE 2 by live-TV evidence 2026-10-31): play_url's query
// token is RE-MINTED on every descriptor GET (per-request expiry + HMAC), so
// the full URL cannot serve as identity — a poll refetch answering the same
// logical descriptor would look like a new instance. The live TV fired six
// POST /play for one page-open, and the Player rebuilt its hls.js/MSE on
// every refetch until the webview answered mediaSourceRequiresReset. The
// identity is the answer's SUBSTANCE: state + the tokenless play_url path.
// The fresh token stays in play_url — it is what the player OPENS, never
// what it compares.
export function descriptorInstanceId(d: PlaybackDescriptor): string {
  return `${d.state}|${d.play_url.split("?")[0]}`;
}

// getPlayback — GET /api/v1/items/{id}/playback (handlers.go itemPlayback,
// packaged-playback). Read-only descriptor: mode/state/play_url/sections.
// The handler ALSO sets the cookie-primary media token on the response — the
// browser carries it to /media automatically; play_url's query token is the
// cookie-less fallback. An unknown item 404s with the canonical not_found
// body (surfaced as ApiError{code:"not_found"}).
export async function getPlayback(id: string): Promise<PlaybackDescriptor> {
  return apiRequest<PlaybackDescriptor>(ENDPOINTS.playback(id) + capsSuffix());
}

// playItem — POST /api/v1/items/{id}/play (handlers.go itemPlay, D-7: the
// ONLY playback mutation). A retry request ({retry:true}) re-enqueues a
// FAILED packaging run (202 {queued:true}; 400 "nothing_failed" when nothing
// failed); a plain play ({}) is an acknowledgement (200) that may still
// enqueue a pack-on-play packaging run (202 when it did). An unknown item
// 404s with the canonical not_found body. Callers surface errors inline —
// no auto-retry (mutations are non-idempotent).
export async function playItem(
  id: string,
  req: { retry?: boolean } = {},
): Promise<PlayResponse> {
  return apiRequest<PlayResponse>(ENDPOINTS.play(id) + capsSuffix(), {
    method: "POST",
    body: req as unknown as BodyInit,
  });
}

// PutProgressParams — the optional PUT /progress/{item_id} body flags.
// completed (watched-states 1.4): the write is a completed watch — the
// server's watch-detect leg ledgers it regardless of the 0.9 floor. Sent
// only when true (the wire's completed is a plain bool; omission = false).
export interface PutProgressParams {
  completed?: boolean;
}

// putProgress — PUT /api/v1/progress/{item_id} (handlers.go putProgress,
// web-ui-phase-3). The player's position-reporting channel: integer seconds,
// best-effort (a progress failure never interrupts playback). 404 for an
// unknown item; 400 for a missing/negative position.
export async function putProgress(
  itemId: string,
  positionSeconds: number,
  params: PutProgressParams = {},
): Promise<ProgressDTO> {
  const body: Record<string, unknown> = {
    position_seconds: positionSeconds,
  };
  if (params.completed) {
    body.completed = true;
  }
  return apiRequest<ProgressDTO>(ENDPOINTS.progressItem(itemId), {
    method: "PUT",
    body: body as unknown as BodyInit,
  });
}

// ItemState — the closed vocabulary PUT /items/{id}/state accepts
// (collections-ux spec, playback-progress "Item state write endpoint"). The
// server strict-parses the wire string against this set — an unknown string
// is 400 bad_request (the sort/include grammar posture) — so the client
// types it as a union and an illegal value is unrepresentable at compile
// time (the PlaybackEventMode precedent). The set is named for state so it
// can grow.
export type ItemState = "watched" | "unwatched";

// ItemStateDTO — handlers.go itemStateDTO (collections-ux 1.2): the
// response echo — the settled state plus the derived facts the SPA needs to
// seed its caches. position_seconds comes from the post-write progress
// read: a watched write leaves the stored position untouched, and an item
// holding NO progress record (a never-started item marked watched directly)
// reads 0 — the missing row maps to zero, never an error. completed_at is
// present only when watched (omitempty): an absent field on an unwatched
// echo is the shape, never a type hole.
export interface ItemStateDTO {
  item_id: string;
  state: ItemState;
  position_seconds: number;
  completed_at?: string;
}

// putItemState — PUT /api/v1/items/{id}/state (handlers.go putItemState,
// collections-ux 1.2): the watched-toggle write channel, the putProgress
// idiom. A watched write inserts the completion-ledger row exactly like the
// detector path (idempotent item_id PK) and does NOT touch the playback
// position; an unwatched write deletes the ledger row AND zeroes the
// position in one store transaction. 404 not_found for an unknown item;
// 400 bad_request for an unknown state string or an image-module (photo)
// item. Callers surface errors inline — no auto-retry (a retry of a 400
// re-asks a question the server already answered).
export async function putItemState(
  itemId: string,
  state: ItemState,
): Promise<ItemStateDTO> {
  const body: Record<string, unknown> = { state };
  return apiRequest<ItemStateDTO>(ENDPOINTS.itemState(itemId), {
    method: "PUT",
    body: body as unknown as BodyInit,
  });
}

// PlaybackEventMode / PlaybackEventPhase — the beacon's closed vocabularies
// (playback_events.go beaconModes / beaconPhases, tv-playback-unblock): mode
// names the lane the failure happened in, phase the observed edge (fatal =
// hls.js fatal error, video-error = direct-lane media-element error,
// stalled = the preparing poll window exhausting). The server 400s anything
// outside the vocabulary, so the client types them as unions (the
// MediaVariant precedent) — an illegal value is unrepresentable at compile
// time.
export type PlaybackEventMode = "direct" | "hls";
export type PlaybackEventPhase = "fatal" | "video-error" | "stalled";

// sendPlaybackEvent — POST /api/v1/playback-events (playback_events.go
// playbackEvent, tv-playback-unblock): the best-effort failure beacon the
// item page and player fire on the edges they already observe. Rides
// apiRequestVoid — the same bearer posture (browse role: the admin OR the
// paired device's token) and canonical-error parsing as every browse call —
// and SWALLOWS EVERY OUTCOME: the payload is pure telemetry, so a dropped
// fetch, a 400 bad_request, or a 429 rate_limited must never reject, retry,
// or surface. The payload carries data only — five strings, never a token
// or credential material (server INV4: nothing token-shaped can enter the
// shape, so nothing token-shaped can be logged).
export async function sendPlaybackEvent(
  itemId: string,
  mode: PlaybackEventMode,
  phase: PlaybackEventPhase,
  code: string,
  detail: string,
): Promise<void> {
  try {
    await apiRequestVoid(ENDPOINTS.playbackEvents, {
      method: "POST",
      // apiRequestVoid does not stringify (its 204 parse would throw on
      // JSON.parse("")) — the pre-stringified body bridge putLibrarySource
      // shares; the explicit Content-Type keeps the request canonical.
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: itemId, mode, phase, code, detail }),
    });
  } catch {
    // Swallow-everything posture (web-ui delta "Playback event beacon
    // client"): a dropped or rejected beacon is swallowed — no retry, no
    // surfacing. A 401 still routes through apiRequestVoid's handle401 (the
    // shared INV-401-source-of-truth rotation — the session is equally dead
    // for progress reporting); every other failure dies here, silently.
  }
}

// ---- Watch defaults: the served auto-next countdown (watch-flow-polish) ----

// watch_defaults.go watchDefaultsResponse — the ONE wire shape of GET
// /api/v1/watch-defaults (D1): the auto-next countdown seconds, resolved
// server-side from the MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS knob (default
// 10, floored at 1) and served exactly as wired. Field names match the JSON
// tags EXACTLY (INV-verbatim-field-names). The SPA bakes NO countdown value
// of its own (Q5): when this shape is unavailable the auto-next card simply
// renders without a countdown and never autoplays (design.md D5).
export interface WatchDefaultsDTO {
  auto_next_countdown_seconds: number;
}

// fetchWatchDefaults — GET /api/v1/watch-defaults (watch_defaults.go,
// watch-flow-polish 1.1/3.3): the authenticated browse-group read the
// auto-next card's countdown starts from. Pure delegation through the shared
// wrapper — same bearer posture, same canonical-error rejection.
export function fetchWatchDefaults(): Promise<WatchDefaultsDTO> {
  return apiRequest<WatchDefaultsDTO>(ENDPOINTS.watchDefaults);
}

// postLibraryRefresh — POST /api/v1/libraries/{id}/refresh (enrich_admin.go
// libraryRefresh): the per-plugin re-enrichment kickoff. 202 with the sweep
// counts (queued/stripped/deferred); 409 refresh_in_flight for a concurrent
// whole-library sweep, 503 unavailable when the endpoint is unwired, 400
// unknown plugin, 404 unknown rows/library — all canonical, surfaced inline
// by the caller (mutations are retry:0 — no auto-retry).
export async function postLibraryRefresh(
  id: number,
  req: LibraryRefreshRequest,
): Promise<LibraryRefreshResult> {
  return apiRequest<LibraryRefreshResult>(ENDPOINTS.libraryRefresh(id), {
    method: "POST",
    body: req as unknown as BodyInit,
  });
}

// getEnrichPreview — GET /api/v1/libraries/{id}/enrich/preview?plugin_id=
// (enrich_admin.go enrichPreview): the per-plugin drift preview for one
// library. The composition is slow by design (a whole-library namespace
// scan), so the caller renders a loading line, never a spinner. 503
// "unavailable" when the preview endpoint is unwired, 400 without
// plugin_id, 404 unknown library — all canonical, surfaced by the caller.
export async function getEnrichPreview(
  id: number,
  pluginId: string,
): Promise<EnrichPreview> {
  const q = new URLSearchParams({ plugin_id: pluginId });
  return apiRequest<EnrichPreview>(
    `${ENDPOINTS.enrichPreview(id)}?${q.toString()}`,
  );
}

// listEnrichFailures — GET /api/v1/enrich/failures (enrich_admin.go
// enrichFailures, client-relayed-fetch D10): the enrichment failure ledger.
// Every parameter is OPTIONAL and mirrors the handler verbatim: plugin_id
// scopes the listing to one plugin, limit/offset window the newest-first
// order (limit defaults to 50 server-side, capped at 200; offset into that
// order). Present values ride the query string untouched — the server 400s
// an invalid numeric, the client never clamps; a no-parameter request is
// the bare endpoint and answers the full unfiltered ledger. 400 bad_request
// for an invalid numeric, 500 store error — canonical, surfaced by the
// caller (reads are retry:0 like every admin surface).
export async function listEnrichFailures(
  params: ListEnrichFailuresParams = {},
): Promise<EnrichFailuresResponse> {
  const qs = new URLSearchParams();
  if (params.plugin_id) {
    qs.set("plugin_id", params.plugin_id);
  }
  if (params.limit !== undefined) {
    qs.set("limit", String(params.limit));
  }
  if (params.offset !== undefined) {
    qs.set("offset", String(params.offset));
  }
  const query = qs.toString();
  return apiRequest<EnrichFailuresResponse>(
    query === ""
      ? ENDPOINTS.enrichFailures
      : `${ENDPOINTS.enrichFailures}?${query}`,
  );
}

// searchSource — GET /api/v1/admin/sources/{plugin_id}/search?query=
// (identify.go sourceSearch, identify-match-override): the identify
// overlay's interactive search passthrough. Candidates return in the
// source's SERVED order — never re-scored client-side. 400 bad_request for
// a missing/whitespace query or an unknown plugin, 400 search_unsupported
// for a source without search, 502 upstream_error (retry disabled) for a
// failed fetch — all canonical, surfaced inline by the overlay.
export async function searchSource(
  pluginId: string,
  query: string,
): Promise<SearchCandidatesResponse> {
  const q = new URLSearchParams({ query });
  return apiRequest<SearchCandidatesResponse>(
    `${ENDPOINTS.sourceSearch(pluginId)}?${q.toString()}`,
  );
}

// identifySeries — PUT /api/v1/series/{id}/identify (identify.go
// seriesIdentify): re-anchors the series' identity to the picked candidate —
// the picked id becomes the stored anchor, the source's namespace strips,
// and the background re-derive fetches BY the picked id while the display
// name stays. 202 with the counts; 400 unknown source/empty fields, 404
// unknown series — canonical, surfaced inline (retry:0 — no auto-retry).
export async function identifySeries(
  id: string,
  req: SeriesIdentifyRequest,
): Promise<SeriesIdentifyResult> {
  return apiRequest<SeriesIdentifyResult>(ENDPOINTS.seriesIdentify(id), {
    method: "PUT",
    body: req as unknown as BodyInit,
  });
}

// getAdminSources — GET /api/v1/admin/sources (source_admin.go adminSources):
// every loaded plugin with its health snapshot, capability chips,
// metadata-chain positions, and the effective gate resolution per module and
// per library. `titleCounts=true` appends ?title_counts=true — the on-demand
// O(all-rows) per-plugin title tally (the admin surface asks for it; nothing
// else should). 503 "unavailable" when the endpoint is unwired, 400 for a
// non-boolean title_counts — both canonical, surfaced by the caller.
export async function getAdminSources(titleCounts: boolean): Promise<SourcesResponse> {
  const path = titleCounts
    ? `${ENDPOINTS.adminSources}?title_counts=true`
    : ENDPOINTS.adminSources;
  return apiRequest<SourcesResponse>(path);
}

// patchAdminSource — PATCH /api/v1/admin/sources/{plugin_id}
// (source_admin.go adminSourcePatch): the module-wide gate write. 200 with
// {queued} — how many libraries the enable woke (a disable always answers
// queued=0, it wakes nothing). 400 bad_request for an unknown plugin or a
// body missing `enabled`, 500/503 canonical — all surfaced inline by the
// caller, no auto-retry (mutations are retry:0).
export async function patchAdminSource(
  pluginId: string,
  enabled: boolean,
): Promise<SourcePatchResponse> {
  return apiRequest<SourcePatchResponse>(ENDPOINTS.adminSource(pluginId), {
    method: "PATCH",
    body: { enabled } as unknown as BodyInit,
  });
}

// putLibrarySource — PUT /api/v1/libraries/{id}/sources/{plugin_id}
// (source_admin.go librarySourcePut): ONE library's gate row — the override
// shadowing the module-scope resolution until cleared. 204, no body: the
// write is its own acknowledgement (no queued count — the scope is the one
// library). The body goes through apiRequestVoid PRE-stringified because the
// wrapper does not stringify (its 204 parse would throw on JSON.parse(""))
// and fetch does not serialize objects — the explicit Content-Type keeps the
// request canonical. 400 unknown plugin, 404 unknown library — canonical,
// surfaced inline, no auto-retry.
export async function putLibrarySource(
  libraryId: number,
  pluginId: string,
  enabled: boolean,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.librarySource(libraryId, pluginId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
}

// deleteLibrarySource — DELETE /api/v1/libraries/{id}/sources/{plugin_id}
// (source_admin.go librarySourceDelete): the clear-to-inherit action — the
// library-scope row is removed and the library falls back to the
// module-scope resolution (or the config default) on the next read.
// Idempotent: deleting an absent row still answers 204.
export async function deleteLibrarySource(
  libraryId: number,
  pluginId: string,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.librarySource(libraryId, pluginId), {
    method: "DELETE",
  });
}

// deleteLibrary — DELETE /api/v1/libraries/{id} (handlers.go deleteLibrary).
// 204 on success; the server removed the library AND every dependent row
// (items, series, control rows, scan jobs) in one transaction — media files
// on disk are untouched. NOT idempotent (unlike the gate clears): an unknown
// id answers 404, so a repeated delete surfaces as an error instead of
// silently succeeding. The caller invalidates ["libraries"] on success.
export async function deleteLibrary(id: number): Promise<void> {
  await apiRequestVoid(ENDPOINTS.library(id), { method: "DELETE" });
}

// postSourcePreview — POST /api/v1/admin/sources/preview
// (source_admin.go adminSourcePreview): the composition preview. The
// production composer runs TWICE over the same rows — under the live gates
// (before, byte-identical to what /series and /items serve) and under the
// request's hypothetical vector (after) — with a per-pass no_data marker.
// WRITES NOTHING on the server: no prefs row, no wake. 400 for a malformed
// body / missing library_id / unknown gate plugin, 404 unknown library,
// 503 unwired — canonical, surfaced inline by the caller.
export async function postSourcePreview(
  req: SourcePreviewRequest,
): Promise<SourcePreviewResponse> {
  return apiRequest<SourcePreviewResponse>(ENDPOINTS.sourcePreview, {
    method: "POST",
    body: req as unknown as BodyInit,
  });
}

// getAdminPlugins — GET /api/v1/admin/plugins (plugin_admin.go adminPlugins):
// the read-only loaded-plugin aggregate — boot identity + health + capability
// chips + module-scope effective verdicts + config bindings, one row per
// loaded plugin in boot order. WRITES NOTHING. 503 "unavailable" when the
// endpoint is unwired, 500 closure/store error — canonical, surfaced by the
// caller (reads are retry:0 like every admin surface).
export async function getAdminPlugins(): Promise<PluginsResponse> {
  return apiRequest<PluginsResponse>(ENDPOINTS.adminPlugins);
}

// getAdminPluginLogs — GET /api/v1/admin/plugins/{plugin_id}/logs
// (plugin_admin.go adminPluginLogs): the plugin's captured last logs,
// oldest line first. ON DEMAND only — the caller fetches per plugin when its
// log view opens, never eagerly for every plugin. 400 bad_request for an
// unknown plugin, 503 unwired, 500 closure error — canonical, surfaced inline
// without auto-retry.
export async function getAdminPluginLogs(
  pluginId: string,
): Promise<PluginLogsResponse> {
  return apiRequest<PluginLogsResponse>(ENDPOINTS.adminPluginLogs(pluginId));
}

// putAdminModuleSourceOptions — PUT /api/v1/admin/modules/{module_id}/
// sources/{plugin_id}/options (source_admin.go adminModuleBindingOptions):
// ONE module binding's options JSON replaced whole — the plugin-options-ui
// write, and the Plugins surface's single sanctioned one. 204, no body: the
// write is its own acknowledgement (the editor closes and the aggregate
// re-read carries the new verdicts). The body rides PRE-stringified because
// apiRequestVoid does not stringify (its 204 parse would throw on
// JSON.parse("")) and fetch does not serialize objects — the explicit
// Content-Type keeps the request canonical (the putLibrarySource idiom).
// 404 unknown module, 400 unbound-or-malformed, 503 unwired closure — all
// canonical, left to the caller to surface inline without auto-retry.
export async function putAdminModuleSourceOptions(
  moduleId: string,
  pluginId: string,
  options: Record<string, unknown>,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminModuleSourceOptions(moduleId, pluginId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ options }),
  });
}

// login — POST /api/v1/auth/login (auth.go login, l6-accounts): verify the
// username+password pair and mint a session token. This is the ONE call that
// deliberately does NOT ride apiRequest: the login 401 is an EXPECTED
// outcome — the uniform authentication failure (wrong password, unknown
// user, disabled user are byte-identical on the wire, D6) — not a dead
// credential, and routing it through the wrapper would fire handle401,
// clearing nothing and bouncing an unauthenticated visitor off /login onto
// the ROOT route's pairing entry. Everything else stays the wrapper's
// posture: canonical-body parsing via the shared errorBody, verbatim 2xx
// parse (INV-no-rounding). No Authorization header is attached — the caller
// is here to GET a credential, not present one. The STORED session token's
// own 401s rotate through the existing handle401 seam exactly like the
// admin token's (it shares the credential slot), which is the rotation
// reuse law — no second rotation mechanism exists.
export async function login(req: LoginRequest): Promise<LoginResponse> {
  const res: Response = await fetch(ENDPOINTS.authLogin, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    throw new ApiError(res.status, await errorBody(res));
  }
  const raw = await res.text();
  return JSON.parse(raw) as LoginResponse;
}

// getProfile — GET /api/v1/profile (profile.go profile, l6-accounts 8.1):
// the caller's resolved identity. Unlike the login verb above, this rides
// the STANDARD wrapper on purpose: a /profile 401 means the presented
// credential is dead, and the shared handle401 rotation (clear + redirect)
// is exactly the wanted outcome. 404 not_found for a dangling credential
// (a bound device whose user row was deleted) — canonical, surfaced by the
// caller's error state.
export async function getProfile(): Promise<ProfileDTO> {
  return apiRequest<ProfileDTO>(ENDPOINTS.profile);
}

// putProfilePrefs — PUT /api/v1/profile/prefs (profile.go putProfilePrefs,
// l6-accounts 8.4): the body IS the WHOLE preference document — the server
// stores the bytes verbatim and NEVER merges (a PUT is the whole
// replacement), so the READ-MERGE-WRITE law lives at the caller: take the
// SERVED document from the shared ["profile"] cache, spread the caller's
// own keys over it, and PUT the merged whole. Two surfaces writing
// different keys through this helper WITHOUT the read step would clobber
// each other's keys — the useUpdateProfilePrefs hook (lib/queries) is the
// write path that performs the read-merge-write against that cache; prefer
// it. apiRequestVoid does not stringify (its 204 parse would throw on
// JSON.parse("")) — the pre-stringified body bridge sendPlaybackEvent
// shares; the explicit Content-Type keeps the request canonical. 409
// conflict (the principal carries no per-user document: env admin, unbound
// device) and 404 not_found (dangling credential) reject as canonical
// ApiErrors — surfaced by the caller, never swallowed; a 401 rotates
// through handle401 like every bearer call.
export function putProfilePrefs(prefs: ProfilePrefs): Promise<void> {
  return apiRequestVoid(ENDPOINTS.profilePrefs, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(prefs),
  });
}

// startPairing — POST /api/v1/pair (pairing.go createPairing, device-pairing):
// mints one pending pairing request. UNAUTHENTICATED by design — an unpaired
// device has no credential yet (the pair group runs without the auth
// middleware); the 128-bit pairing_id is the capability, the code is only the
// human comparison string. 429 rate_limited when the per-IP window is
// exceeded, 503 when pairing is unwired — canonical, surfaced inline (the
// mutation is retry:0).
export async function startPairing(): Promise<PairingRequest> {
  return apiRequest<PairingRequest>(ENDPOINTS.pair, { method: "POST" });
}

// waitPairing — GET /api/v1/pair/{id}/wait (pairing.go waitPairing): the
// device's status poll. device_token is present ONLY on the
// approved-and-unconsumed poll — the token's single ride over the wire; the
// pickup read consumes the request. 404 not_found for an unknown id, 503
// unwired — canonical, surfaced inline.
export async function waitPairing(pairingId: string): Promise<PairingWait> {
  return apiRequest<PairingWait>(ENDPOINTS.pairWait(pairingId));
}

// getAdminPairings — GET /api/v1/admin/pairings (pairing.go listPairings):
// the still-pending pairing requests, oldest first — the operator review
// list. 503 unwired — canonical, surfaced by the caller.
export async function getAdminPairings(): Promise<AdminPairingsResponse> {
  return apiRequest<AdminPairingsResponse>(ENDPOINTS.adminPairings);
}

// approvePairing — POST /api/v1/admin/pairings/{id}/approve (pairing.go
// approvePairing): pending → approved, mints the device token (hash at
// rest). 404 unknown id, 409 conflict (expired/consumed), 503 unwired —
// canonical, surfaced inline (adjudication is retry:0 — no auto-retry).
export async function approvePairing(
  pairingId: string,
): Promise<PairingActionResponse> {
  return apiRequest<PairingActionResponse>(
    ENDPOINTS.adminPairingApprove(pairingId),
    { method: "POST" },
  );
}

// denyPairing — POST /api/v1/admin/pairings/{id}/deny (pairing.go
// denyPairing): pending → terminal denied; the waiting device polls "denied"
// and never receives a token. Answers a bare 200 with an EMPTY body, so the
// void wrapper (no JSON parse) is the right channel. Same canonical errors
// as approvePairing, surfaced inline.
export async function denyPairing(pairingId: string): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminPairingDeny(pairingId), {
    method: "POST",
  });
}

// getAdminDevices — GET /api/v1/admin/devices (pairing.go listDevices): the
// paired-device registry. The token itself is hash-at-rest and never
// rendered (pairing INV3); code is the approval code.
export async function getAdminDevices(): Promise<AdminDevicesResponse> {
  return apiRequest<AdminDevicesResponse>(ENDPOINTS.adminDevices);
}

// revokeDevice — DELETE /api/v1/admin/devices/{id} (pairing.go revokeDevice):
// deletes the device's token row; every later call with that token 401s.
// NOT idempotent on purpose — a twice-issued revoke is a 404 (fail loudly),
// surfaced inline (retry:0).
export async function revokeDevice(deviceId: string): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminDevice(deviceId), { method: "DELETE" });
}

// getAdminUsers — GET /api/v1/admin/users (admin_users.go adminUsersList,
// l6-accounts 9.1): the user registry, hashless display facts only. Empty
// array, never null.
export async function getAdminUsers(): Promise<AdminUsersResponse> {
  return apiRequest<AdminUsersResponse>(ENDPOINTS.adminUsers);
}

// createAdminUser — POST /api/v1/admin/users (admin_users.go adminUserCreate):
// 201 with the created row plus the one-way-door `notice` when this was the
// FIRST user ever (omitempty — the field is absent otherwise). The wording
// is served by the backend and rendered verbatim. 400 bad_request (missing
// fields), 409 conflict (username taken), 503 unavailable (identity
// disabled) — all canonical, surfaced inline.
export async function createAdminUser(
  req: AdminUserCreateRequest,
): Promise<AdminUserCreated> {
  return apiRequest<AdminUserCreated>(ENDPOINTS.adminUsers, {
    method: "POST",
    body: req as unknown as BodyInit,
  });
}

// patchAdminUser — PATCH /api/v1/admin/users/{id} (admin_users.go
// adminUserPatch): partial — send ONLY the fields changing ({role} for a
// role select, {disabled} for a disable toggle); an absent field leaves the
// column unchanged (pointer decode server-side). 200 with the updated row.
export async function patchAdminUser(
  id: number,
  req: AdminUserPatch,
): Promise<AdminUser> {
  return apiRequest<AdminUser>(ENDPOINTS.adminUser(id), {
    method: "PATCH",
    body: req as unknown as BodyInit,
  });
}

// resetAdminUserPassword — PUT /api/v1/admin/users/{id}/password
// (admin_users.go adminUserPassword): rehashes and revokes every session of
// that user (the password cascade). 204 — apiRequestVoid (the body rides
// PRE-stringified — the void variant does not stringify, the
// putProfilePrefs bridge).
export async function resetAdminUserPassword(
  id: number,
  password: string,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminUserPassword(id), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password }),
  });
}

// deleteAdminUser — DELETE /api/v1/admin/users/{id} (admin_users.go
// adminUserDelete): one-transaction cascade (the user's session rows and
// both ledger slots die with the row). 409 conflict is the LAST-USER GUARD
// — the panel mirrors it client-side (delete disabled while one user
// remains) but the server answers remain authoritative.
export async function deleteAdminUser(id: number): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminUser(id), { method: "DELETE" });
}

// adoptLegacyUserProgress — POST /api/v1/admin/users/{id}/adopt-legacy
// (admin_scoping.go adminUserAdopt, l6-accounts 9.3): the ONE-SHOT
// newer-wins merge of the user_id=0 legacy ledger slot into the user's
// slots. Bare 204, idempotent server-side (a second call is a no-op) — NO
// counts ride the wire, and none are shown.
export async function adoptLegacyUserProgress(id: number): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminUserAdopt(id), { method: "POST" });
}

// getAdminGroups — GET /api/v1/admin/groups (admin_groups.go
// adminGroupsList): the group registry with their served mute documents.
// Empty array, never null.
export async function getAdminGroups(): Promise<AdminGroupsResponse> {
  return apiRequest<AdminGroupsResponse>(ENDPOINTS.adminGroups);
}

// createAdminGroup — POST /api/v1/admin/groups (admin_groups.go
// adminGroupCreate): 201 with the created row. 409 conflict when the name
// is taken.
export async function createAdminGroup(
  name: string,
): Promise<AdminGroup> {
  return apiRequest<AdminGroup>(ENDPOINTS.adminGroups, {
    method: "POST",
    body: { name } as unknown as BodyInit,
  });
}

// renameAdminGroup — PATCH /api/v1/admin/groups/{id} (admin_groups.go
// adminGroupPatch): the name is the ONLY mutable field (members and
// Collections ride sub-resources). 200 with the updated row; the id
// addressing means a rename never re-keys anything.
export async function renameAdminGroup(
  id: number,
  name: string,
): Promise<AdminGroup> {
  return apiRequest<AdminGroup>(ENDPOINTS.adminGroup(id), {
    method: "PATCH",
    body: { name } as unknown as BodyInit,
  });
}

// deleteAdminGroup — DELETE /api/v1/admin/groups/{id} (admin_groups.go
// adminGroupDelete): 204; the group's membership and Collection grants
// cascade with the row.
export async function deleteAdminGroup(id: number): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminGroup(id), { method: "DELETE" });
}

// getAdminGroupMembers — GET /api/v1/admin/groups/{id}/users
// (admin_groups.go adminGroupMembersList): the member users, hashless rows.
export async function getAdminGroupMembers(
  id: number,
): Promise<AdminUsersResponse> {
  return apiRequest<AdminUsersResponse>(ENDPOINTS.adminGroupUsers(id));
}

// addAdminGroupMember — POST /api/v1/admin/groups/{id}/users
// (admin_groups.go adminGroupMemberAdd): the body names the member BY
// USERNAME (the group is addressed by id, the user by name). 204. The body
// rides PRE-stringified (apiRequestVoid does not stringify — the
// putProfilePrefs bridge).
export async function addAdminGroupMember(
  id: number,
  username: string,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminGroupUsers(id), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  });
}

// removeAdminGroupMember — DELETE /api/v1/admin/groups/{id}/users/{username}
// (admin_groups.go adminGroupMemberRemove): idempotent server-side —
// removing a non-member is a no-op; an unknown group or user is a 404. 204.
export async function removeAdminGroupMember(
  id: number,
  username: string,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminGroupUser(id, username), {
    method: "DELETE",
  });
}

// getAdminGroupCollections — GET /api/v1/admin/groups/{id}/collections
// (admin_groups.go adminGroupCollectionsList): the member Collections,
// position-ordered as served.
export async function getAdminGroupCollections(
  id: number,
): Promise<AdminGroupCollectionsResponse> {
  return apiRequest<AdminGroupCollectionsResponse>(
    ENDPOINTS.adminGroupCollections(id),
  );
}

// addAdminGroupCollection — POST /api/v1/admin/groups/{id}/collections
// (admin_groups.go adminGroupCollectionAdd): {library_id, position} — the
// position law is the server's (same-group re-add REPLACES via upsert,
// cross-group overlap allowed); the library id is NOT validated against
// libraries (the D5 orphan law — an unknown id is accepted and simply
// grants nothing live). 204. The body rides PRE-stringified (apiRequestVoid
// does not stringify — the putProfilePrefs bridge).
export async function addAdminGroupCollection(
  id: number,
  libraryId: number,
  position: number,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminGroupCollections(id), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ library_id: libraryId, position }),
  });
}

// removeAdminGroupCollection — DELETE
// /api/v1/admin/groups/{id}/collections/{library_id}
// (admin_groups.go adminGroupCollectionRemove): idempotent server-side. 204.
export async function removeAdminGroupCollection(
  id: number,
  libraryId: number,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminGroupCollection(id, libraryId), {
    method: "DELETE",
  });
}

// putAdminGroupDoc — PUT /api/v1/admin/groups/{id}/doc (admin_groups.go
// adminGroupDocPut): the WHOLE mute-document replacement — the server never
// merges and validates SHAPE only (the body's doc must be one JSON object).
// schema_version is omitted here (it defaults to 1 server-side; the served
// row's version travels with the row, and re-sending it adds nothing).
// Every writer READ-MERGE-WRITEs: spread the served document, flip the
// mutes key, PUT the whole — operator keys (anything beyond "mutes")
// survive verbatim. The body rides PRE-stringified (apiRequestVoid does not
// stringify — the putProfilePrefs bridge).
export async function putAdminGroupDoc(
  id: number,
  doc: Record<string, unknown>,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminGroupDoc(id), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ doc }),
  });
}

// bindAdminDeviceUser — PUT /api/v1/admin/devices/{id}/user
// (admin_scoping.go adminDeviceBind, l6-accounts 9.3): {user_id: number}
// binds, {user_id: null} UNBINDS to the legacy viewer. 204; a
// session-credential id is a 404 (the kind-guard). The body rides
// PRE-stringified (apiRequestVoid does not stringify — the putProfilePrefs
// bridge).
export async function bindAdminDeviceUser(
  deviceId: string,
  userId: number | null,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminDeviceUser(deviceId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });
}

// setDeviceDebug — PUT /api/v1/admin/devices/{id}/debug
// (admin_scoping.go adminDeviceDebug, android-tv-app 6.1): {debug} IS the
// new state (whole replacement). 200 on success — the read-back is the
// device registry list and the device's own /profile, never this write's
// body. A session-credential id in the path is a 404 (the kind-guard); a
// non-integer id is a 400. The body rides PRE-stringified (apiRequestVoid
// does not stringify — the bindAdminDeviceUser bridge).
export async function setDeviceDebug(
  deviceId: string,
  debug: boolean,
): Promise<void> {
  await apiRequestVoid(ENDPOINTS.adminDeviceDebug(deviceId), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ debug }),
  });
}

// getVisibilityExplain — GET /api/v1/admin/visibility-explain
// (admin_scoping.go adminVisibilityExplainGet, l6-accounts 9.3): the
// resolved grant for one (user, collection) pair. An unknown library is NOT
// a 404 — the answer is visible:false with empty granting_groups (the
// orphan law mirrored).
export async function getVisibilityExplain(
  userId: number,
  libraryId: number,
): Promise<AdminVisibilityExplain> {
  const qs = new URLSearchParams({
    user_id: String(userId),
    library_id: String(libraryId),
  });
  return apiRequest<AdminVisibilityExplain>(
    `${ENDPOINTS.visibilityExplain}?${qs.toString()}`,
  );
}

// getItem — GET /api/v1/items/{id} (handlers.go:266-278). The id is the item's
// string UUID, passed through verbatim. A missing item 404s with the canonical
// not_found body (surfaced as ApiError{code:"not_found"}).
export async function getItem(id: string): Promise<ItemResponse> {
  return apiRequest<ItemResponse>(ENDPOINTS.item(id));
}

// hasFrameGrabberThumb — media-preview D6 client-side pre-selection: the
// document carries the frame-grabber thumbnail fact
// (sources["frame-grabber"].thumbnail_path — the EXACT fact the Go handler's
// documentMediaPath reads). Only a TRUE answer may request ?variant=thumb: the
// endpoint answers a thumb miss with 404, so the SPA never asks for a thumb
// the document does not name. Exported pure for tests.
export function hasFrameGrabberThumb(doc: ItemDocument): boolean {
  const grabber = doc.sources?.["frame-grabber"];
  return (
    !!grabber &&
    typeof grabber === "object" &&
    typeof grabber.thumbnail_path === "string" &&
    grabber.thumbnail_path !== ""
  );
}

// hasOriginalFile — the document carries the scan-stamped original-path fact
// (parsed.absolute_path — the EXACT fact documentMediaPath resolves the
// original variant from), so GET /items/{id}/media without a variant can
// resolve. Exported pure for tests.
export function hasOriginalFile(doc: ItemDocument): boolean {
  const parsed = doc.parsed;
  if (!parsed || typeof parsed !== "object") {
    return false;
  }
  const absolute = (parsed as Record<string, unknown>).absolute_path;
  return typeof absolute === "string" && absolute !== "";
}

// isPhotoItem / isVideoItem — the image/non-image split, defined ONCE here:
// the stored media_type is the module type "tv" | "image" | "serial" (the
// scanner stamps req.GetModuleType(), never "video"), so non-image IS the
// playable side. Exported pure for tests.
export function isPhotoItem(item: ItemDTO): boolean {
  return item.media_type === "image";
}

export function isVideoItem(item: ItemDTO): boolean {
  return !isPhotoItem(item);
}

// fetchItemMediaObjectUrl — the authenticated media byte channel (media-preview
// D5): an <img src> request cannot carry the Authorization header and the media
// endpoint must stay bearer-gated, so the bytes are fetched through the same
// bearer posture as every other /api/v1 call and converted into ONE blob
// object URL. The caller owns revoking it (useItemMedia revokes on unmount /
// URL change). `path` is an itemMedia() URL — the parameter name also matches
// the wrapper-chokepoint idiom apiRequest uses. A 401 still routes through
// handle401 (INV-401-source-of-truth); any other non-2xx rejects ApiError so
// consumers fall back to the placeholder (never a broken-image state).
export async function fetchItemMediaObjectUrl(
  path: string,
  signal?: AbortSignal,
): Promise<string> {
  const token = getBearerToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res: Response = await fetch(path, { headers, signal });

  if (res.status === 401) {
    handle401();
  }
  if (!res.ok) {
    throw new ApiError(res.status, await errorBody(res));
  }
  return URL.createObjectURL(await res.blob());
}

// fetchSidecarText — the authenticated sidecar TEXT channel (serial-watch-flow
// 5.1): a <track src> cannot carry the Authorization header, so the sidecar
// bytes are fetched through the same bearer posture as every other /api/v1
// call and returned as text for the client-side conversion (lib/subtitles).
// `path` is an itemSidecar() URL. A 401 still routes through handle401
// (INV-401-source-of-truth); any other non-2xx rejects the canonical ApiError
// so the caller degrades the selection inline — never a crash.
export async function fetchSidecarText(
  path: string,
  signal?: AbortSignal,
): Promise<string> {
  const token = getBearerToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res: Response = await fetch(path, { headers, signal });
  if (res.status === 401) {
    handle401();
  }
  if (!res.ok) {
    throw new ApiError(res.status, await errorBody(res));
  }
  return res.text();
}

// redirectTo — the 401 rotation chokepoint. Factored so the navigation is a
// single call site (and observable in tests via a window.location stub).
// INV-401-source-of-truth: a 401 is the SOLE signal that rotates the client;
// the TARGET is decided by handle401 (credential-aware, device-pairing F1).
function redirectTo(path: string): void {
  window.location.assign(path);
}

// handle401 — the shared 401 rotation sequence (reviewer FLAG S1): clear the
// credentials + redirect + reject with the canonical session-expired ApiError.
// Every channel (apiRequest, the media/sidecar fetchers) routes its 401s here
// so the sequence exists exactly once and cannot drift. The rotation target
// keys on the credential actually in play (device-pairing F1): every wrapper
// channel rides the ADMIN token when one is stored, so an admin-credentialed
// 401 rotates to /login exactly as before (INV-401-source-of-truth, operator
// path unchanged). With NO admin token in storage the request rode the device
// posture (device-only browser or unauthenticated bootstrap) — the device
// credential is the one that died (D8), so the rotation lands on "/" where
// the ROOT gate re-mounts the pairing entry; a full-page /login would bypass
// the ROOT route entirely and strand the revoked device on the admin token
// prompt. Clearing BOTH credentials stays unconditional: each is either the
// one that 401'd or already absent from storage.
function handle401(): never {
  const adminAuthed = getToken() !== null;
  clearToken();
  clearDeviceToken();
  redirectTo(adminAuthed ? "/login" : "/");
  throw new ApiError(401, {
    code: "unauthorized",
    message: "session expired",
    retryable: false,
  });
}

// errorBody — the canonical {"error":{code,message,retryable}} parser shared by
// the JSON wrapper (apiRequest) and the media channel (fetchItemMediaObjectUrl)
// so both reject the SAME ApiError shape. A non-canonical or non-JSON body
// falls back to the HTTP status text (fail-fast, no silent success).
async function errorBody(res: Response): Promise<ApiErrorBody> {
  try {
    const obj = (await res.json()) as { error?: ApiErrorBody };
    if (
      obj &&
      typeof obj === "object" &&
      obj.error &&
      typeof obj.error.code === "string" &&
      typeof obj.error.message === "string" &&
      typeof obj.error.retryable === "boolean"
    ) {
      return obj.error;
    }
  } catch {
    // non-JSON body — fall through to the status-text error below.
  }
  return {
    code: "http_error",
    message: res.statusText || `request failed with status ${res.status}`,
    retryable: false,
  };
}

// apiRequest<T> — the Bearer fetch wrapper. Every /api/v1/* call funnels
// through here.
//
// - attaches Authorization: Bearer <getBearerToken()> when a credential
//   exists — the admin token when stored, else the paired device's token
//   (the RoleClient credential; INV-bearer-always); the Go authMiddleware
//   (middleware.go) enforces authZ — the wrapper never does.
// - sends Accept: application/json; sends Content-Type: application/json +
//   JSON.stringify(body) for requests with a body (POST).
// - on 2xx: JSON.parse(await res.text()) verbatim — NEVER rounds/averages/
//   collapses document values (INV-no-rounding; arch §3.4/§11.2).
// - on 401: clear credentials + credential-aware rotation (handle401) + reject.
// - on other non-2xx: parse the canonical {"error":{code,message,retryable}}
//   body and reject ApiError; if the body is not canonical, reject ApiError
//   carrying the HTTP status text (fail-fast, no silent success).
export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getBearerToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...((init?.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let body: BodyInit | undefined;
  if (init?.body !== undefined && init.body !== null) {
    headers["Content-Type"] = "application/json";
    body = typeof init.body === "string" ? init.body : JSON.stringify(init.body);
  }

  // A rejected fetch (network failure) propagates as a rejected promise —
  // TanStack Query surfaces it as an error state.
  const res: Response = await fetch(path, { ...init, headers, body });

  if (res.status === 401) {
    handle401();
  }

  if (!res.ok) {
    throw new ApiError(res.status, await errorBody(res));
  }

  // 2xx — verbatim parse (INV-no-rounding).
  const raw = await res.text();
  return JSON.parse(raw) as T;
}

// ---- Artwork: the poster family's client half (artwork 3.1) ----------------

// art.go posterCandidate — one candidate card of GET
// /{series|items}/{id}/posters. source is the bare plugin id for a namespace
// poster, "user" for the operator's upload, "thumb" for the frame-grabber
// variant; url is the SERVED proxy URL (/api/v1/art/object/art_<64hex>) when
// the candidate is staged, the RAW remote URL when it is not (the admin-only
// overlay's contractual exception to the zero-external-requests rule);
// current marks the active selection. Field names match the JSON tags
// EXACTLY.
export interface PosterCandidate {
  source: string; // plugin_id | "user" | "thumb"
  url: string;
  current: boolean;
}

// art.go posterCandidatesResponse — the GET …/posters envelope: the
// effective current selection in the PUT vocabulary ("" = the chain
// composes), one candidate per usable source, and the additive reason
// verdict: "no_upstream_art" exactly when the upstream produced only
// missing-art placeholders — omitted when the chain never produced a poster
// key. Field names match the JSON tags EXACTLY.
export interface PosterCandidatesDTO {
  current: string; // "src:<plugin_id>" | "user:art_<64hex>" | "thumb" | ""
  candidates: PosterCandidate[];
  reason?: string; // "no_upstream_art" | absent
}

// art.go posterOverrideResponse — the stored override record, the
// PUT/upload 200 body (the titleOverrideDTO precedent). Field names match
// the JSON tags EXACTLY.
export interface PosterOverrideDTO {
  entity_id: string;
  entity_kind: string;
  selection: string;
  updated_at: string;
}

// isServedArtPath — the library-surface guard on a served `artwork` value:
// ONLY a same-origin served art object path rides the authenticated byte
// channel. A raw remote URL (the composition's transient form while a
// winner is still unmaterialized) is NEVER fetched — it would leak the
// bearer token to a third-party host and break the zero-external-requests
// rule (artwork AC5); the surface floors it to the generated fallback until
// the proxy form lands. Pure; exported for tests.
export function isServedArtPath(
  url: string | null | undefined,
): url is string {
  return (
    typeof url === "string" && url.startsWith(ENDPOINTS.artObject(""))
  );
}

// posterCandidates — GET /api/v1/{series|items}/{id}/posters: the overlay's
// candidates read.
export function posterCandidates(
  kind: "series" | "item",
  id: string,
): Promise<PosterCandidatesDTO> {
  return apiRequest<PosterCandidatesDTO>(
    kind === "series"
      ? ENDPOINTS.seriesPosters(id)
      : ENDPOINTS.itemPosters(id),
  );
}

// putPoster — PUT /api/v1/{series|items}/{id}/poster: pins ONE selection
// from the vocabulary ("src:<plugin_id>" | "user:art_<64hex>" | "thumb").
// 200 with the stored record; 400 unknown/malformed selection, 404 ghost id
// — canonical, surfaced inline by the caller (retry:0 at the hook).
export function putPoster(
  kind: "series" | "item",
  id: string,
  selection: string,
): Promise<PosterOverrideDTO> {
  return apiRequest<PosterOverrideDTO>(
    kind === "series" ? ENDPOINTS.seriesPoster(id) : ENDPOINTS.itemPoster(id),
    {
      method: "PUT",
      // The RequestInit.body bridge every JSON-body caller shares (see
      // updateLibrary): apiRequest stringifies non-string bodies itself.
      body: { selection } as unknown as BodyInit,
    },
  );
}

// uploadPoster — POST /api/v1/{series|items}/{id}/poster: the small
// multipart twin of apiRequest (a multipart body cannot ride the JSON
// wrapper — apiRequest would JSON.stringify it and stamp the wrong
// Content-Type). The part is named "file" — the Go handler's
// r.FormFile("file"), the served contract verbatim; the browser sets the
// multipart boundary Content-Type, so the twin sets none. Same bearer
// posture, same 401 rotation, same canonical ApiError parsing as apiRequest.
export async function uploadPoster(
  kind: "series" | "item",
  id: string,
  file: File,
): Promise<PosterOverrideDTO> {
  const token = getToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const form = new FormData();
  form.append("file", file);
  const res: Response = await fetch(
    kind === "series" ? ENDPOINTS.seriesPoster(id) : ENDPOINTS.itemPoster(id),
    { method: "POST", headers, body: form },
  );
  if (res.status === 401) {
    handle401();
  }
  if (!res.ok) {
    throw new ApiError(res.status, await errorBody(res));
  }
  const raw = await res.text();
  return JSON.parse(raw) as PosterOverrideDTO;
}

// deletePoster — DELETE /api/v1/{series|items}/{id}/poster: resets to the
// chain, idempotent 204 every time.
export async function deletePoster(
  kind: "series" | "item",
  id: string,
): Promise<void> {
  await apiRequestVoid(
    kind === "series" ? ENDPOINTS.seriesPoster(id) : ENDPOINTS.itemPoster(id),
    { method: "DELETE" },
  );
}
