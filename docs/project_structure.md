# Project Structure

<!-- wf:regen:stamp emitter=2 map_fp=composite:6bb0e721d1cdd259a66c57d7ee2e500ed8940ad48068b046963b83d817d4db15 -->

<!-- wf:regen:annotations -->
# Mellifera — Project Structure

> **Foundational slice shipped.** The `scan-library` feature implemented the
> initial vertical: Go module, protos, `pkg/sdk`, `internal/{store,module,plugin,
> scan,api}`, `plugins/base-scanner`, `cmd/mellifera`, and the integration test.
> The module map in `docs/ai-architecture.md` §4 is now grounded in real code.
> Design-doc parents: `docs/architecture.md`, `docs/ai-architecture.md`,
> `docs/prior-art.md`, `docs/open-questions.md`.
>
> **Phase A (`plugin-pipeline`) layered on top — additive.** Realizes
> `internal/enrich` (the metadata-side serial orchestrator), adds the
> `plugins/tv-parser` `metadata_source` subprocess, makes `base-scanner`
> media-type-agnostic (parseTV extracted into tv-parser), and adds the
> `items.status` lifecycle column. Zero new protos — tv-parser and the enrich
> chain implement the already-generated `metadata.v1.MetadataSource`. The
> scan-library wire contract is unchanged (deprecate-don't-delete). Behavior:
> `openspec/specs/plugin-pipeline/spec.md`.
>
> **Phase B1 (`async-enrichment`) layered on top — additive.** Enrichment is now
> ASYNC (architecture §4.4): `internal/enrich` gains a derived in-process
> `Queue` + bounded worker pool that drains pending `(item, plugin)` work derived
> from `items` + document namespaces + the `enrichment_failures` ledger (**no**
> queue/claim/lease table) under per-item in-memory leases with retry/backoff.
> `POST /scan` returns once items are persisted `pending`; workers drain to
> `enriched`/`ready` in the background. Additive: zero new protos, `go.mod`
> unchanged, plugin contract + API surface + `scan.Result` unchanged
> (deprecate-don't-delete). enrich 3→7, store 4→5 (both green ≤8). B3 (TMDB +
> `AuthContext`) remains **deferred** ([`docs/backlog.md`](backlog.md)).
> Operator runbook: [`docs/operator-runbook.md`](operator-runbook.md); behavior:
> `openspec/specs/async-enrichment/spec.md`.
>
> **Phase B2 (`image-enrichment`) layered on top — additive.** Lands the image
> media type + EXIF enrichment as the SECOND consumer of the B1 queue: a new
> `plugins/image-enricher` `metadata_source` subprocess (structural mirror of
> tv-parser; reads EXIF via the system `exiftool` binary — `os/exec` arg-slice,
> NO new Go dep), module-type-gated image discovery in `plugins/base-scanner`
> (`image.go`), an `absolute_path` stamp in `internal/scan`, and an `image`
> module seed in `internal/module`. Additive: zero new protos, `go.mod` unchanged,
> plugin contract + API surface + `scan.Result` + the B1 queue unchanged
> (deprecate-don't-delete). `metadata_source` now ships tv-parser + image-enricher
> (still ZERO new capability types — `image_provider` stays reserved). `exiftool`
> is a RUNTIME dep (like ffmpeg/ffprobe); a missing exiftool soft-fails image
> enrichment per-source (the scan always succeeds). B3b (external image enrichers
> + RAW) and Phase C (post-action) remain **deferred**
> ([`docs/backlog.md`](backlog.md)). Operator runbook:
> [`docs/operator-runbook.md`](operator-runbook.md); behavior:
> `openspec/specs/image-enrichment/spec.md`.
>
> **web-ui Phase 1 layered on top — additive.** Lands the Go-side UI foundation:
> a NEW `internal/web` package (`Handler`+`Options`) composes the chi `/api/*`
> router with the embedded SPA (`//go:embed all:dist` — the first real `go:embed`
> here), the code-generated OpenAPI spec (`/openapi.{yaml,json}`, embedded committed
> bytes), and Swagger UI (`/docs/` via `github.com/swaggo/http-swagger` — the first
> new Go runtime dep; NOTICE-documented; `swag` stays a dev/CI CLI like `protoc`).
> `internal/api` widens to role-aware auth (`Principal{Role}` + `Role` + two
> `requireRole` groups) + 3 additive GETs (`/libraries`, `/items/{id}`,
> `/admin/status` via a `Deps.Status` closure built in `cmd/mellifera` — INV2
> preserved). Additive: proto/sdk/scan/enrich/plugin/module byte-identical vs
> `58a1130`. api 3→7 (≤8); `internal/web` = 2. The Go gate (`make build`/`check`/
> `test`/`lint`) is **node-free**; `make web-build` is the only node/swag target
> (dev/CI-only). The public surface widens (R-2): `/`, `/assets/*`, `/openapi.*`,
> `/docs` are unauthenticated static (no data); all data stays role-gated. React
> app + client panels + B3 (TMDB) + Phase C (post-action) remain **deferred**
> (Phase 2+; [`docs/backlog.md`](backlog.md)). Operator runbook:
> [`docs/operator-runbook.md`](operator-runbook.md); behavior:
> `openspec/specs/web-ui/spec.md`.
>
> **web-ui Phase 2a/2b/2c layered on top — additive (web-only).** Lands the
> React app itself: a NEW `web/` npm project (Vite 5 + React 18 + TypeScript
> strict + `react-router-dom` v6 + TanStack Query v5 + Tailwind CSS +
> shadcn/ui copy-in primitives) with the token-entry auth layer
> (`localStorage` `mellifera.token` + `<RequireAuth>` presence-only guard) and
> the **admin panel** (libraries list/add-library/per-row scan + a Status page
> with plugin health + enrich-queue stats). The committed
> `internal/web/dist/*` now holds the REAL hashed Vite build — the Phase-1
> placeholder `app.js` is gone. `make web-build` is corrected + uncommented
> (`cd web && npm ci && npm run build`; `web/` is the npm root, Vite `outDir`
> = `internal/web/dist`). Additive: ZERO Go source changes beyond test-only
> hash-agnostic adjustments (`internal/web/web_test.go`,
> `integration_web_test.go`) — `go.mod`, `internal/api` (7), `internal/web`
> (2 symbols), `cmd/`, protos, SDK, and every endpoint are byte-identical vs
> `47f276e`; zero new API endpoints. node/npm are dev/CI-only. Phase 2b
> (browse + item detail + metadata rendering) and 2c (theme toggle, empty/error
> states, route polish) shipped in the same openspec change (`web-ui-phase-2`,
> archived 2026-10-06 — one additive Go integration test
> `integration_web_items_test.go` is the only Go diff beyond test-only
> adjustments). Behavior: `openspec/specs/web-ui/spec.md`.
>
> **packaged-playback layered on top (archived 2026-10-09).** Remux-only video
> playback without transcoding: a NEW `internal/stream` package (the playback
> mechanism — pure classification over stored ffprobe facts, the fMP4-HLS pack
> lane, the HMAC media token, the token-gated `/media` surface, the playback
> descriptor), a NEW `internal/orchestrator` package (the pure watch-driven
> policy core — pack-on-play + serial frontier; `cmd/mellifera/playback.go` is
> its thin shell), a `__streams__` enrichment lane riding the B1 queue
> (`internal/enrich/streams.go`), and two additive endpoints
> (`GET /items/{id}/playback` + `POST /items/{id}/play`, both browse group via
> nil-safe `Deps.Playback`/`Deps.Play` closures). `ffmpeg` becomes a runtime
> dep of the pack lane (per-item soft-fail → `pack_failed` ledger cooldown).
> Behavior: `openspec/specs/packaged-playback/spec.md`.
>
> **element-pages layered on top (archived 2026-10-10).** Media-first element
> detail pages + per-item parser attachments: `display_fields`/`identity_fields`
> presentation declarations in module seed config (`internal/module` — config
> IS render order, the core never branches on the literals), new
> `item_parsers`/`library_parsers` control tables + `internal/store/item_parsers.go`,
> `PUT/DELETE /items/{id}/parsers` + the `parsers` field on
> `PATCH /libraries/{id}` + the additive `module` presentation block on
> `GET /libraries/{id}` (`internal/api/parsers.go`; 16→17 paths), element-attached
> sources in the enrich queue derivation (chain order = queue priority;
> `enrich.Enrich` gains backward-compatible variadic extras), and the SPA's
> identity block + chain-ordered `ParserFooter` (chain groups first,
> element-only groups last) with prev/next browsing and the photo slideshow.
> NEW capability spec: `openspec/specs/parser-display/spec.md`; web deltas in
> `openspec/specs/web-ui/spec.md`.
>
> **serial-watch-flow layered on top (archived 2026-10-11).** Titled serials +
> the watch flow: a `title_overrides` control table (`internal/store/series.go`
> — `Series`/`TitleOverride`; store 7→9 top-level, WARN band), four admin
> title routes (`internal/api/titles.go` — `PUT/DELETE /series/{id}/title` +
> `PUT/DELETE /items/{id}/title`; openapi 17→19 paths; api holds 10 — the
> handlers are methods), `?variant=sidecar&n=<index>` on the item media
> endpoint (index-keyed, resolved only from the stored document), voiceover
> renditions in the pack lane (`internal/enrich/streams.go` +
> `internal/stream`), and the SPA's title fallback chain (override → best
> plugin title → floor) + watch-page voiceover/subtitle selection
> (`web/src/lib/subtitles.ts`). Deltas merge into the living `serial-library`,
> `media-serving`, `packaged-playback`, and `web-ui` specs.
>
> **video-item-pages layered on top (archived 2026-10-11; web-only).** The SPA
> gated every playback surface on `media_type === "video"` — a literal no
> scanner ever writes. Video-ness is now STRUCTURAL: shared predicates
> (`isVideoItem`/`isPhotoItem` in `web/src/lib/api.ts`) replace the literal,
> so the Player mounts for tv/serial items; the item page folds core fields,
> identifiers, and `_view` under the collapsed "Technical details" disclosure
> on EVERY item page. Zero Go production changes.
>
> **fix-episode-playback layered on top (archived 2026-10-11).** Whole-build
> playback reachability: the pack lane's window-truncated tail playlists and
> rendition tail-URI 404s are healed (whole-build republish; the legacy
> head-only branch no longer deletes published segments), `internal/stream`
> gains `validate.go` (whole-build validation — every published segment
> reachable), `internal/orchestrator` gains the integrity-sweep policy half
> (`IntegrityItem`/`Repacks`; 8→10, WARN band) executed by
> `cmd/mellifera/playback.go`, and the episode page becomes poster-only
> (player-first). Deltas merge into the living `packaged-playback` and
> `media-serving` specs.
>
> **serial layered on top (archived 2026-10-12).** Parsing hardening for REAL
> serial layouts — plugins-only: `plugins/serial-parser` gains `releasetags.go`
> (a neutral, role-keyed release-tag mask vocabulary — two-part bracket rule,
> CamelCase group-tag shape; no resource brand in any identifier) and reworks
> the `serialparse.go` grammar (always-season parse; anchored markers incl. the
> "Season N" word form and "TV N" space/hyphen-dot; romans II–IX; the episode
> number from SxxExx / "N серия" / `[NN]` edge bracket / trailing standalone,
> with a season fallback stem → series dir → 1); `parser.Match` ALWAYS writes
> season. `plugins/serial-scanner` indexes episodes by the same shapes:
> `sidecar.go` episode-number helpers + `walk.go associateSidecars` (SxxExx by
> `{season, number}`, bare forms by number). Deltas merge into the living
> `openspec/specs/serial-library/spec.md`; zero new protos, endpoints, or
> exported symbols.
>
> **artwork layered on top (archived 2026-10-24).** Layer-2 poster art: a NEW
> `internal/art` package (the content-addressed art store — `Acquire`
> singleflight fetch-once per (url, kind), `Ingest` upload guard with
> crop-once, `Settle`+GC, `Resolve` serve; a leaf over the store —
> `golang.org/x/sync/singleflight` + `golang.org/x/image/webp` are the first
> NEW Go runtime deps since web-ui Phase 1), two control tables
> `art_fetches` + `art_overrides` (`internal/store/art.go` —
> primitive-signature methods; DDL in `open.go`), `internal/api/art.go` (the
> read-time `artwork` stamp at the DTO seam, GET/HEAD
> `/api/v1/art/object/{oid}` browse-gated serve, the poster override family
> on series + items, nil-safe `Deps.Art` `*art.Service`), and
> `cmd/mellifera/janitor.go` — the named multi-task sweep registry that
> replaces the old single-ticker sweep loop (the packaged-playback streams
> task folds in unchanged; the art settle+GC task rides
> `MELLIFERA_ART_INTERVAL`, default 6 h, `0` = off). `plugins/shikimori`
> drops upstream missing-art placeholders write-side (pinned by the golden
> fixture `internal/api/testdata/golden/missing_art.json`); the SPA renders
> `PosterFrame` + `fallbackGradient` (`web/src/components/Artwork.tsx`) and
> the poster-change overlay (`web/src/components/manage/PosterOverlay.tsx`)
> over the object-URL LRU in `queries.ts`. Behavior:
> `openspec/specs/artwork/spec.md`.
>
> **watch-flow-polish layered on top (archived 2026-10-26).** UI roadmap Layer
> 3 — the watch surface, pure SPA except ONE served shape: `GET
> /api/v1/watch-defaults` (`internal/api/watch_defaults.go` — the wired
> `Deps.WatchDefaults` int served verbatim, browse group; 42→43 paths) fed by
> the `MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS` knob at the composition root
> (default 10, floored at 1, malformed → default + warning). The SPA gains the
> shared pure libs (`web/src/lib/nextup.ts` — the Home next-up core moved
> verbatim, Home re-exports, + the sibling pick `nextEpisodeAfter`;
> `skipSections.ts` — the intro/credits chapter-title classifier, honest
> absence when nothing matches; `playerShortcuts.ts` — the pure
> `applyShortcut` table) and the watch-view components (`watch/InfoColumn.tsx`
> — the field-driven info column: episode heading, «Серия», «В ролях», the
> About panel; `playback/SkipChip.tsx` — the classified-range skip chip;
> `playback/AutoNext.tsx` — the ended-edge card over the SERVED countdown,
> per-session cancel via `sessionStorage mellifera.autoNextCancelled`;
> `playback/PlayerLegend.tsx` — desktop-only). Both cross-module contracts are
> pinned by golden fixtures read by BOTH suites
> (`internal/api/testdata/golden/watch_defaults.json`,
> `internal/stream/testdata/golden/sections_chapters.json`); OpenAPI + dist
> regenerated. Behavior: `openspec/specs/web-ui/spec.md` (+6 requirements).
>
> **density-contract layered on top (archived 2026-10-26).** UI roadmap Layer
> 7.1 — the density contract, PURE SPA (zero Go changes; `internal/web/api`
> byte-identical, dist regenerated): NEW `web/src/lib/density.ts` — the pure
> height-aware sizing core (`posterCardMaxWidth`, `posterTrackColumns`,
> `photoStageMaxH` + the measured chrome constants; viewport terms stay
> verbatim `100vh` — the browser owns the viewport). The series poster grid
> becomes height-aware tier tracks (`posterTrackColumns` + the 662px height
> media query — two full rows + the header fit 100vh above it, one-row tier
> below), the browse cap unifies on 6xl (Home and collection; ItemDetail
> keeps its 5xl reading cap — the reason now stated), the ItemDetail photo
> stage drops the fixed 80vh cap for real-chrome sizing (100vh − 136px,
> floored at 320px — a plain-desktop clipping fix), and the 14px type floor
> (`.scard-title` was 12.5px, `.ptile footer` 11px). Behavior:
> `openspec/specs/web-ui/spec.md` (+4 requirements).
>
> **tv-mode layered on top (archived 2026-11-02).** UI roadmap Layers 7.2–7.4
> — the 10-foot TV display mode. Pure SPA: ZERO Go source changes (the swag
> annotation regen rode `make web-build` as a full no-op; `internal/web/api`
> byte-identical; dist regenerated). NEW `web/src/lib/tvmode.ts` (the device
> autodetect ladder — `userAgentData` model → UA regex → wide-short-viewport
> + no-touch corroboration, first-load default only — plus the manual
> «Режим ТВ: Авто/Вкл/Выкл» override in localStorage `mellifera.tv` that
> ALWAYS wins, applied live as the `tv` class on `<html>`),
> `web/src/lib/focusWalker.ts` (the pure D-pad grid walker — index ±1 /
> ±columns over row-major grids, edge-clamped, no library), media-key rows
> normalized onto the ONE `playerShortcuts.ts` table (`MediaStop` exits
> playback through the new `exitWatch` action; desktop rows byte-identical),
> `components/TvFocusRoot.tsx` (the mounted D-pad focus walker; structural
> yield, tv-class-armed), `components/TvModeToggle.tsx` (the sidebar
> override control), history-Back overlays (`DialogShell` pushes a history
> entry on open — Android TV Back pops and closes the overlay, never exits
> the SPA), the immersive photo stage (metadata hidden, `data-tv-yield`,
> OK toggles the slideshow), and the `.tv` CSS block (every size a vw/vh-derived
> clamp, ~2.5% overscan-safe edge padding, a thicker focus ring; pinned by
> `tvCssContract.test.ts` + `overlayContract.test.ts`). Default desktop
> rendering unchanged. Behavior: `openspec/specs/tv-mode/spec.md`.
>
> **recommendation-sorting layered on top (archived 2026-11-03).** The read-time
> recommendation score: a NEW pure leaf `internal/recs` (`Score` =
> 1000·inProgress + 500·newEpisode + min(Σ tag weights, 400), weight = 1 +
> interest — context always dominates affinity, bonuses stack; `NormalizeTag`
> trim + Unicode casefold; `Order` ties by served display_name then id — the
> alphabetical floor), two control tables `watched_items` + `tag_weights`
> (`internal/store/recs.go`; DDL in `open.go`), `internal/enrich/genres.go`
> `ResolveGenres` (the convention `genres` array of the first
> effectively-enabled synopsis-carrying namespace on the winning document —
> the tag source), `cmd/mellifera/watch_detect.go` (the ≥90%-of-stored-duration
> completion leg fanned out beside the thumb re-grab — one idempotent
> `watched_items` insert + the recs wake; a progress write is never
> load-bearing) + `recs_janitor.go` (the janitor registry's third task `recs` —
> fixed 60 s tick, boot-run, immediate wake on every completion; applies
> unstamped watched rows, idempotent + restart-safe),
> `internal/api/recs_ordering.go` (the scored default on the collection grids
> and `GET /progress` — `sort=path` / `sort=recent` the only opt-outs, other
> values 400; photo-module libraries always path order by mechanism;
> `rec_score` omitempty on the item/series/progress DTOs; the per-series
> episode table keeps narrative order; ZERO new routes — 43 paths hold), and
> the SPA consuming the served order (`lib/nextup.ts` stable score-desc — the
> SPA never re-implements the score model). `golang.org/x/text` promoted
> indirect → direct (the only go.mod change). Behavior:
> `openspec/specs/recommendation-sorting/spec.md`.
>
> **watched-states layered on top (archived 2026-11-03).** The watched ledger
> reaches the wire: `watched,omitempty` (true-only) stamped read-time on the
> item, series, and progress DTOs through the batched `recsFacts` composition
> (series watched = every backing episode ledgered); `GET /progress` withdraws
> ledgered rows in BOTH branches with `?include=watched` restoring them
> (`withdrawWatched`/`parseInclude` in `recs_ordering.go` — any other include
> value 400s); the progress PUT accepts an additive `completed` flag riding the
> `Deps.OnProgress` seam — the watch-detect leg ledgers on intent regardless of
> the 0.9 floor (a duration-less item completes on intent too) — set by the
> SPA's two flagged edges (video `ended`, SkipChip credits activation; the
> flagged write bypasses the floor-second dedupe); `recs.Entry` gains `Watched`
> and `recs.Order` partitions watched entries LAST (each partition keeps score
> desc → display name → id); the SPA renders the SERVED flag only — per-element
> tri-state marks (`web/src/components/WatchedStates.tsx` +
> `web/src/lib/watchedRows.ts`) and the Continue rail split (Home fetches
> `include=watched` once on the SHARED progress query, the rail renders only
> unwatched rows, the Next-up anchor derivation keeps ALL rows — a split
> browse-scale (2026-11-08) later RETIRED when Home moved onto the served
> `/home` rail). ZERO new
> routes — 43 paths hold; NO new living spec (deltas merged into the
> `recommendation-sorting` + `web-ui` living specs).
>
> **collections-ux layered on top (archived 2026-11-04).** The watched state
> gets a direct wire and a one-click UI, and titles clamp. `PUT
> /api/v1/items/{id}/state` (`putItemState` in `internal/api/handlers.go`,
> route beside the progress write in `router.go`'s browse group) takes
> `{"state": "watched"|"unwatched"}` — strict closed-set parse (an unknown
> state string 400s), photo-module items 400 (no watched concept), unknown
> item 404; `watched` inserts the ledger row exactly like the detector path
> (idempotent, `completed_at` = now, position NOT touched), `unwatched` =
> the new store primitive `DeleteWatched` (`internal/store/recs.go`, beside
> `InsertWatched` — a method, outside the file's exported-symbol budget by
> the header's own law) deletes the ledger row AND zero-upserts the position
> in ONE transaction (positive-positions-only reads, including the boot
> backfill's `ListProgressAll`, make the zero permanent across boots). The
> ⋯ menu's "Mark watched" row (the `position=duration` hack) is retired;
> PUT /progress's `completed` intent remains the player's completion signal
> (handlers.go putProgress unchanged). The SPA's tri-state ✓ becomes the
> clickable `WatchedToggle` (`web/src/components/WatchedStates.tsx` —
> watched = filled accent ✓ clickable, unwatched = quiet outline ✓
> hover/focus-revealed on fine pointers, persistent under `pointer: coarse`
> + tv mode) at three sites: episode cards (tv grid), series-flow episode
> rows, the element-page heading; series cards keep the passive mark (the
> bulk toggle is v1.1). Title clamp law (pure SPA): titles clamp at 2 lines
> with ellipsis, the full name on the native `title` — `.scard-title`
> (index.css), the Tailwind title spans, the element heading, and the
> flow-header Synopsis (`clamped` prop, flow header only). ONE new route —
> openapi 46→47 paths. New tests: `internal/api/item_state_test.go`,
> `internal/itest/qa_item_state_joint_test.go` (the route→ledger→
> boot-backfill roundtrip), `web/src/lib/clampCssContract.test.ts` (the
> `tvCssContract` readFileSync idiom). Semantic note: `unwatched` never
> rolls back tag weights the janitor already applied. NO new living spec
> (deltas merged into the `web-ui` + `playback-progress` +
> `recommendation-sorting` living specs).
>
> **watched-toggle-label layered on top (archived 2026-11-04).** The
> `WatchedToggle` affordance moves and changes form (web-only, zero
> Go/API change): its corner slot flips from the mark's top-left to the
> TOP-RIGHT, LEFT of the ⋯ trigger (inline `right: 40px`, clearing the
> trigger's own slot at `right: 6px`), and the ✓ glyph is replaced by the
> lowercase text label `watched` rendered as a small chip (watched = the
> library's pastel accent text `#a4c8f4`; unwatched = muted ghost text +
> the quiet 1px ring). The card-action disclosure law is RETIRED for this
> control — the label is visible at rest in BOTH states on every pointer
> class (the ⋯ trigger keeps its own hover law untouched). Click, aria,
> and invalidation semantics unchanged (`stopPropagation`, the target
> state from the SERVED flag, `useSetItemState`, the five-family
> invalidation); series cards keep the passive ✓ `WatchedMark` (the bulk
> toggle stays v1.1). Tests re-pinned in `WatchedStates.test.tsx` (label
> text per state, the `right: 40px` slot, both-states `opacity: 1`);
> dist rebuilt, swag no-op — openapi holds 47 paths. Deltas merged into
> the `web-ui` living spec.
>
> **watched-signal-refinement layered on top (archived 2026-11-05).** The
> `WatchedToggle` sheds the chip for one glyph (web-only, zero Go/API/wire
> change): `<span aria-hidden="true">✓</span>` — never the word `watched`
> (the aria names "Watched"/"Unwatched" and InProgressBar's "<n>% watched"
> stay); watched = the pastel accent `#a4c8f4`, unwatched = muted ghost;
> the 1px ring is retired and the `placement` prop deleted. The toggle
> leaves the top-right corner for a `.card-meta-row` flow row below the
> Link, inside the card's border box: card chrome (border/rounded/
> `hover:bg-accent`) moves to the host element (MovieCard host div /
> ItemGrid li), meta text + InProgressBar leave the Link into the row, and
> the toggle sits right-aligned at the row's end. Visibility law: the
> watched ✓ is visible at rest on EVERY pointer class; the unwatched ✓
> hides at rest on fine pointers (opacity AND pointer-events) and reveals
> on host hover/focus-within + own keyboard focus; coarse pointers and tv
> keep it persistent with the ≥28/40px hit twins RESTORED (the chip's
> inline sizing pins had silently defeated them — ~22px shipped); the
> ItemDetail heading mount is exempt (always visible in BOTH states).
> Wiring byte-identical (`aria-pressed`, the served-flag-only target,
> `PUT /items/{id}/state`, the five-family invalidation); series cards
> keep the passive ✓ `WatchedMark`. Tests re-pinned:
> `WatchedStates.test.tsx` 15→23 tests (Collection.test.tsx carries 61,
> ItemDetail.test.tsx 52; Vitest 650→658 cases / 46 files); dist rebuilt
> at closeout, swag no-op — openapi holds 47 paths. Deltas merged into
> the `web-ui` living spec.
>
> **browse-scale layered on top (archived 2026-11-08).** The browse scale-up
> (UI roadmap Layer 5): server-side search, facets, and a one-round-trip home
> rail over a RAM read model. NEW `internal/naming` — the pure display-name
> composer moved VERBATIM out of `internal/api/display.go` + `metadata.go`
> (api keeps the DTO seam, `namerFor`/`elementTemplate`, and a
> `titleSourceBinding` type alias — every signature and JSON tag
> byte-identical, pinned by the golden title vectors); NEW `internal/browse`
> — the in-memory search/facet read model (no tables, no FTS5, no DDL, ~3.3 MB
> at design size): composed served name + unpicked title-walk alternates per
> entity under ONE shared Unicode-casefold + bidirectional ё→е transform at
> write AND query time, the two-part `Epoch` freshness stamp (max
> naming-config-horizon updated_at + corpus row count — config writes and
> deletes trip drift, content updates don't), boot build + wake pokes + the
> 60 s reconcile (drift ⇒ full rebuild, else watermark walk + orphan sweep),
> and the honesty backstop — the index decides only WHICH ids match; rows and
> display bytes are composed live api-side, so a stale index can lose
> freshness but never lie about a name. THREE new browse-group routes — `GET
> /api/v1/search` (grouped bounded 8+8; tiers composed-prefix >
> composed-substring > walk alternate; empty query = 200 empty; photos
> excluded v1; `?q=&library=&limit=`), `GET /api/v1/libraries/{id}/facets`
> (counted values from the ONE resolver family that serves About and
> rec-sorting tags) plus the additive facet filters
> (`genre`/`kind`/`status` on `/series`, `genre`/`kind` on `/items` —
> `/items`' `status` stays pinned to the enrichment-lifecycle filter by the
> living specs), and `GET /api/v1/home` (≤50 ENTITY-grain continue cards in
> the inherited rec-sorting order [home-rail]: one card per touched series,
> films without parseable episode facts stay per-item, ledgered rows and
> caught-up-without-next entities drop, and anchor cards omit `current`
> entirely — `omitempty`, never null; the recommendation-sorting D8 home-rail
> supersession; the `/progress` contract unchanged) — the committed openapi now carries 67
> paths (l6-accounts' own routes land between the last recorded 47 and this
> change's +3). `cmd/mellifera/browse_wiring.go` builds `browse.Service` over
> cmd-made Deps closures (api never imports browse — INV2) and the janitor
> registry's fourth task `browse` (locked 60 s rule constant, no env knob;
> the boot-warm Reconcile floors to a synchronous Build pre-serve;
> scan-complete + source-gate-flip pokes and the `Deps.OnTitleChange` seam
> re-anchor early). SPA: `components/SearchPalette.tsx` (⌘K, ONE mount inside
> the authenticated Shell; debounced 120 ms, abortable),
> `components/FacetChips.tsx` on the serial/film grids, and Home rewritten
> onto the single `/home` call (the client Continue/Next-up derivation and
> its per-series episode fan-out RETIRED from home — `nextup.ts` keeps only
> the watch-page `episodeFacts`/`nextEpisodeAfter` derivation). ZERO new Go
> deps; the store is read-only. New living specs: `global-search`,
> `library-facets`, `home-continue`; deltas merged into
> `recommendation-sorting` + `web-ui`.
>
> **tombstone-lifecycle layered on top (archived 2026-11-09).** The full
> stale-item lifecycle for files removed from disk: `internal/scan` gains
> `sweepItems` beside `sweepSeries` in the confirmed-clean drain branch (a
> paged walk, one `os.Stat` per ACTIVE item over the stamped
> `parsed.absolute_path` — `fs.ErrNotExist` → soft tombstone, document
> byte-untouched) and the `nextScanState` self-heal leg (a re-observed
> deleted file → `ready` with its namespaces carried); identity adoption
> re-keys a tombstoned predecessor's stranded progress/watched rows onto
> its successor — `internal/store/adopt.go` (`MoveItemProgress`/
> `MoveItemWatched`: per-viewer NOT EXISTS slot guards, moved-row counts,
> idempotent, self-move → (0,0) before any tx) fired at settle through the
> nil-safe `enrich.Deps.Adopt` seam → `scan.AdoptStranded`
> (`internal/scan/adopt.go`) under the SERIES-BRIDGE identity (episode
> pairs match only when BOTH sides' series rows carry equal + non-empty
> parser-composed titles before the (season, episode) legs; films need
> equal + non-empty title floors; an empty floor never matches). Adoption
> safety: live-only fire guard + the `allItems`/`allSeries` derive-walk
> exclusion (dead rows never derive or re-enrich). Descriptor honesty: the
> direct floor stats the resolved original — stat-miss → `state=missing`,
> `state_reason=file_missing`, play URL EMPTIED (`internal/stream`
> `StateMissing`/`ReasonFileMissing`). The tombstone SERVE LAW: the
> default exclusion lives INSIDE the api's shared `allFilteredItems` walk
> (scored + `sort=path` + libraryEpisodes inherit; explicit `?status=`
> keeps the audit window; the store itself stays unfiltered) +
> `QueryItemsBySeries` drops dead rows on both legs + the item-detail GET
> 404s tombstoned ids (write routes stay functional — the adoption joint
> re-seeds through them); art GC union pins ALL rows (tombstoned artwork
> survives self-heal). SPA: the `file_missing` state_reason union member +
> the ItemDetail `FileMissingBanner` (role=alert, no video, no retry, no
> beacon). Ride-along: the enrich worker's priority select — each turn
> tries the urgent lane with a NON-BLOCKING receive (deterministic; the
> bare blocking select was a coin flip among ready lanes). Deltas merge
> into the `scan-library`, `packaged-playback`, `playback-progress`, and
> `web-ui` living specs.
>
> **tmdb-enrichment layered on top (archived 2026-11-10).** TMDB as the
> second EXTERNAL metadata source (the deferred B3 slice, films + serials):
> a NEW `plugins/tmdb` subprocess — the byte-pattern mirror of
> `plugins/shikimori` (main.go, pluginsvc.go, source.go match/buildrequest/
> convert, search.go, doc.go + tests; stateless `sdk.MetadataSource` over one
> gRPC server; the `MELLIFERA_TMDB_UPSTREAM` env seam, default
> `https://api.themoviedb.org/3`) — with document-shape match dispatch
> (`tmdb_id` anchor, film → movie search, series → tv search, episode never
> applies), a SERVER request contract (`required_secrets: ["api_key"]`,
> every spec keying the secret ONLY as a `server:`-scoped `redacted_ref`,
> `language=ru-RU`, `min_interval_ms` 250), and an RU-first
> `sources.tmdb` namespace with convention `cast[]` (from the credits extra)
> and per-episode title + description contributions (from the season extra,
> riding the existing `ConvertResult.EpisodeTitles` routing). Core
> SERVER-mode auth plumbing: `internal/plugin` gains
> `Manager.RequiredSecrets` (reads the RETAINED handshake's
> `required_secrets` declaration), the enrich chain resolves a SERVER
> binding's secrets from the binding's store-backed options JSON
> (`resolveVariables` gains the resolved-secrets input — the ONE
> substitution seam serving fetch, search, AND relay descriptors), passes a
> mode-only `AuthContext{mode: SERVER}` to BuildRequest (values never enter
> the plugin process), and an unconfigured binding is DORMANT — derivation
> derives nothing for it, and interactive search/identify answer the typed
> unconfigured sentinel (503 unavailable at the api, never a misleading
> 502 upstream_error). Admin secret surface: `PUT
> /admin/modules/{module_id}/sources/{plugin_id}/options` (the Registry's
> FIRST mutation path — `internal/module`
> `Registry.SetBindingOptions`, RWMutex-guarded so the in-memory cache
> refresh can't race readers) + the plugins aggregate carrying additive
> per-binding `required_secrets` provided-verdicts + serving binding
> options with secret-named keys redacted. `PUT /items/{id}/identify` —
> the series identify override generalized over any item row (films are
> items in tv libraries; the same 202 `{queued, stripped, deferred}` wire).
> Serial module seed promoted to `schema_version` 4 (tmdb binding, priority
> 4, enabled, SERVER, after shikimori — the third guarded UPDATE). The
> budget-redesign leaf: `internal/sourcestate` — the stdlib-only
> shared-contract leaf carrying BOTH shared sentinels
> (`ErrUnconfiguredSource` + `ErrUnknownModule`; imports NOTHING internal,
> the pkg/sdk precedent), landing api (12) and enrich (12) exactly at the
> fail >12 gate. Zero web change, zero proto change, zero relay-behavior
> change. NEW living spec: `openspec/specs/tmdb-enrichment/spec.md`; deltas
> merged into the `async-enrichment` + `plugin-admin` living specs.
>
> **plugin-options-ui layered on top (archived 2026-11-10).** The admin UI for
> plugin/source options — SPA-only, stacked on tmdb-enrichment's wire surface
> (ZERO backend edits). `web/src/lib/api.ts` gains the
> `PluginAdminBinding.required_secrets` type + the
> `putAdminModuleSourceOptions` client (PUT
> `/admin/modules/{module_id}/sources/{plugin_id}/options`). The admin Plugins
> page (`web/src/pages/admin/Plugins.tsx`) grows the «Требует настройки»
> destructive badge per metadata binding (rendered from the served
> `required_secrets` provided-verdicts — the SPA never derives the gate), an
> options-words layer for vocabulary-known keys (`{language → «Язык»}`;
> metadata bindings only; `OPTION_WORDS` imported from the editor — single
> home), and a per-binding Edit affordance opening the NEW
> `web/src/components/admin/BindingOptionsEditor.tsx` (a DialogShell dialog:
> write-only password secrets with consequence copy; the whole-replacement
> composed body where an EMPTY secret input composes the key ABSENT —
> omission is the delete semantics; `retry: 0` with the canonical
> 404/400/503 inline; success invalidates `["admin-plugins"]`). The Plugins
> page's INV-no-writes amended to exactly ONE sanctioned write (the editor's
> PUT). Tests: `api.test.ts` +2, `Plugins.test.tsx` +11,
> `BindingOptionsEditor.test.tsx` 3. Deltas merged into the `web-ui` living
> spec (no new living spec).

## Overview

Mellifera is a modular, plugin-based, self-hostable media server (Jellyfin/Plex class in scope, deliberately not a clone) shipped as a **single Go binary**. Storage is embedded SQLite with JSON columns (`json_extract`, generated columns). The only external CORE runtime dependency is `ffmpeg`/`ffprobe`, invoked via `os/exec`; the image-enricher plugin additionally requires `exiftool` (both invoked via `os/exec` arg-slice, never a shell). A missing `exiftool` soft-fails image enrichment per-source — the scan always succeeds (see the operator runbook). Plugins are `hashicorp/go-plugin` gRPC subprocesses — crash-isolated and cross-language-capable — embedded into the core binary via `go:embed` and extracted to a data directory on first run (D11 / Q20). Media documents are **dynamic JSON** (`google.protobuf.Struct` / `json.RawMessage`), explicitly not 357 typed DTOs (D2).

The differentiator versus the Jellyfin/Emby lineage is **subprocess plugin isolation**: a plugin crash never takes down the server, and the plugin contract is open to any gRPC-capable language (Q1, prior-art.md §3). The core is an **orchestrator, not a domain engine**: it knows capability *types* (gRPC service interfaces), never specific media types or plugin names. The strings `"movie"`, `"tv"`, `"tmdb"` appear in **config**, not in core code (architecture §0, design principle 1).

## Stack

| Layer | Choice | Source |
|---|---|---|
| Language | Go 1.25.0 (toolchain `go1.25.3`) | `go.mod`; enhanced_objective.md §2 |
| Storage | SQLite via `modernc.org/sqlite` (pure-Go, no CGO) + JSON columns | arch §1.2; enhanced_obj §4 (recommended; planner confirms) |
| HTTP router | `chi` v5 | ai-arch §3, module map |
| Web composition | `github.com/swaggo/http-swagger` v1.3.4 (Swagger UI at `/docs/`) — first runtime dep added by web-ui Phase 1; NOTICE-documented | ai-arch §4 `[web-ui]` row |
| OpenAPI codegen | `swaggo/swag` CLI (dev/CI only — like `protoc`; NOT a `go.mod` runtime dep) | Makefile `web-build`; operator runbook |
| Web UI (SPA) | React 18 SPA in `web/`: Vite 5 + TypeScript (strict) + `react-router-dom` v6 + TanStack Query v5 + Tailwind CSS v3 + shadcn/ui copy-in primitives (8) + Radix (label/select/slot only) | `web/package.json` (web-ui Phase 2a) |
| Frontend toolchain | `node` v24 / `npm` 11 — **dev/CI-only** (the only node target is `make web-build`); NOT `go.mod` or runtime deps — the binary embeds the committed Vite build | Makefile; `web/README.md` |
| Plugin transport | `hashicorp/go-plugin` v1.8.0 (gRPC subprocess) | arch §1.2, §2; D1 |
| RPC | `google.golang.org/grpc` + `google.golang.org/protobuf` | arch §2 |
| Codegen | `protoc` 29.3 (generated `*.pb.go` committed; `buf` not installed — protoc fallback) | arch §2; enhanced_obj §1 |
| Media probe | `ffmpeg`/`ffprobe` 7.1.1 via `os/exec` (arg slice, never shell) | arch §1.2; enhanced_obj §7 |
| Art decode | `golang.org/x/image` v0.44.0 (WebP decode-only) + `golang.org/x/sync` v0.22.0 (`singleflight`) — the first NEW Go runtime deps since web-ui Phase 1 | `go.mod`; `internal/art/doc.go` (artwork) |
| Image metadata | `exiftool` via `os/exec` (arg slice, never shell) — RUNTIME dep (plugin-scoped); install: `brew install exiftool` / `apt install libimage-exiftool-perl` | image-enricher plugin (Phase B2); arch §1.2; operator runbook |
| Filesystem watch | `github.com/fsnotify/fsnotify` v1.10.1 — the adapter feeding the watch engine's pure state machine real events (watch-scan) | `go.mod`; `internal/watch/doc.go` |
| TV client (android/) | Kotlin 2.0.21 Android app — single Gradle module (root project = app module): AGP 8.7.3 / Gradle 8.10.2, Jetpack Compose (BOM 2024.12.01) + `androidx.tv:tv-material` 1.0.1, Media3/ExoPlayer 1.4.1 (incl. HLS + media-session), Retrofit 2.11.0 + kotlinx-serialization-json 1.7.3 over OkHttp 4.12.0, Coil 2.7.0; compileSdk/targetSdk 35, minSdk 23, JDK 17 — **dev-only toolchain** (Android SDK + JDK 17), never a Go or node dep | `android/build.gradle.kts` (android-tv-client; T0 probe-proven pins) |
| Linter | `golangci-lint` v1.64.8 | `.golangci.yml` |
| Build | `go build` | conventions |
| Test | `go test` (table-driven per exported symbol) | mellifera-build skill |

CGO is avoided (pure-Go SQLite chosen to fit single-binary + cross-compile). No DI framework. No `reflect` (depguard-denied).

## Module layout (`scan-library` + `plugin-pipeline` Phase A + `async-enrichment` Phase B1 + `image-enrichment` Phase B2 + `web-ui` Phase 1 + `web-ui` Phase 2a + `serials-library` + `web-ui-phase-3` + `media-preview` + `packaged-playback` + `element-pages` + `serial-watch-flow` + `video-item-pages` + `fix-episode-playback` + `serial` + `display-naming` + `artwork` + `watch-flow-polish` + `tv-mode` + `recommendation-sorting` + `watched-states` + `collections-ux` + `watched-toggle-label` + `watched-signal-refinement` + `browse-scale` + `tombstone-lifecycle` + `tmdb-enrichment` + `plugin-options-ui` + `watch-scan` + `android-tv-client`)

Directory tree as realized by the foundational slice PLUS the additive Phase A,
Phase B1, Phase B2, web-ui Phase 1, web-ui Phase 2a, serials-library,
web-ui-phase-3, media-preview, packaged-playback, and element-pages layers
(grounded in `docs/ai-architecture.md` §4 module map + `docs/architecture.md`
§10). Symbol
counts are exported symbols per
`scripts/check.sh`, which counts **top-level** `func/type/var/const` decls only
(method receivers excluded); `WARN` = >8 but ≤12:

```
mellifera/
├── go.mod                          # module github.com/mellifera/mellifera, Go 1.25.0
├── .golangci.yml                   # complexity-budget gate (funlen/gocognit/gocyclo/lll/dupl/depguard)
├── docs/                           # design docs (read-only inputs; user-authored)
├── .claude/skills/mellifera-build/ # project-local build skill + scripts/check.sh (NON-NEGOTIABLE)
├── proto/mellifera/                # generated *.pb.go + *_grpc.pb.go committed
│   ├── common/v1/                  # MediaDocument, AuthContext, Provenance, ... (arch §2.1.1)
│   ├── scanner/v1/                 # Scanner service: Scan(stream), Identify (arch §2.1.2)
│   ├── metadata/v1/                # MetadataSource (generated; EXERCISED in Phase A by tv-parser + sdk + enrich)
│   └── plugin/v1/                  # Plugin service: Handshake, Health, Shutdown (arch §2.2.2)
├── pkg/sdk/                        # plugin SDK (7): + MetadataSource + MetadataSourcePlugin in Phase A
├── internal/
│   ├── store/                      # SQLite: docs + control + reserved tables (12 top-level — WARN band; +ledger.go FailureRow + busy_timeout in B1; methods excluded by check.sh; [packaged-playback] streams facts ride the item document; [element-pages] +item_parsers.go — SetItemParsers/ListItemParsers over the new item_parsers table + SetLibraryChain/GetLibraryChain/TestLibraryChain over library_parsers, all FULL-replacement ordered control tables in open.go schemaSQL; [serial-watch-flow] +series.go — Series/TitleOverride over the new title_overrides table: manual display titles keyed by series row id or item id, control state beside the documents, never a namespace write; [display-naming] libraries gains the naming_group_style/naming_element_name option columns (libraries.go COALESCE partial UPDATE — an option change re-composes every served display_name on the next read; [artwork] +art.go — primitive-signature methods over the two new art control tables in open.go schemaSQL: art_overrides (UpsertArtOverride/GetArtOverride/DeleteArtOverride + ListArtOverrides — the per-entity selection, partitioned by entity kind) and art_fetches (InsertArtFetch/LookupArtFetch/DeleteArtFetch/ListArtFetches/ListArtFetchRefs — one row per (url_hash, kind) fetch; the settle+GC refsource); [recommendation-sorting] +recs.go — the completion ledger `watched_items` (item_id PK, library_id, nullable series_relative_path, completed_at, nullable applied_at: InsertWatched idempotent — repeat writes and rewatches are PK no-ops; ListWatched / ListUnappliedWatched — unstamped rows ARE the pending learning work) + interest `tag_weights` (tag PK normalized, weight, updated_at: ApplyTagWeights — one-transaction increment + applied_at stamping, ListTagWeights; both tables DDL in open.go schemaSQL; [collections-ux] recs.go +DeleteWatched (beside InsertWatched — unwatch = watched_items delete + position zero-upsert in ONE transaction, so the positive-positions-only reads keep the zero across boots; a method, outside the file's exported-symbol budget by the header's own law)); [tombstone-lifecycle] +adopt.go — MoveItemProgress/MoveItemWatched — the identity-adoption re-key txs: one transaction, INSERT…SELECT into the target item's ABSENT per-viewer slots (NOT EXISTS per (user_id) — a positive position AND an explicit zero-position unwatched-reset both block; the live row always wins), then DELETE the dead id's stock (no ghost stock for the boot backfill or the ledger janitor to re-consume); the returned MOVED-ROW COUNT is the caller's carry signal (0 = carried nothing); idempotent + race-safe against a live write mid-move, and from == to returns (0, nil) BEFORE any tx — a self-move's DELETE would destroy the id's whole retained stock (task 2.6)
│   ├── plugin/                     # subprocess lifecycle + gRPC clients + capability routing (4 counted exports — Deps/Health/Manager + one const; the "10 WARN" narrative predates the check.sh counting law; Manager.MetadataSource accessor is a method, outside the count); [tmdb-enrichment] +Manager.RequiredSecrets(pluginID) []string — reads `required_secrets` off the RETAINED handshake response's CapabilityDeclaration entries (the manager keeps the handshake whole; capability ROUTING stays core-authored), unknown plugin / no metadata capability / no declaration → empty slice, never an error (mu-guarded like the sibling accessors — the source-of-truth for the SERVER-mode required-secrets check)
│   ├── module/                     # config-driven module registry (6 counted; +MetadataSourceBinding; tv-parser seed [A] + image-enricher image-module seed [B2] + serial seed [serials-library]; [element-pages] +identity_fields per module + display_fields per binding in ALL seeds + the IdentityFields/DisplayFields presentation accessors — methods, outside the symbol budget; [display-naming] display.item_name is the ONE display key modeled in Go (parseModule decodes it verbatim into Module.ItemName — config data, never core logic) + the serial seed promoted to schema_version 3 ("{title} · S{season}E{episode}"; schema-guarded v2→v3 UPDATE on Open, chained after the v1→v2 upgrade); [tmdb-enrichment] the serial seed promoted AGAIN to schema_version 4 — the `tmdb` metadata-source binding {plugin_id "tmdb", priority 4, enabled, auth_mode "SERVER"} appended after shikimori (display block byte-unchanged; `upgradeSerialConfigV4SQL` as the third guarded UPDATE `WHERE id='serial' AND schema_version < 4`, run after the v3 upgrade so a pre-v3 row passes through all three; fresh INSERT seeds v4 directly; no other module row touched) + `Registry.SetBindingOptions(ctx, moduleID, pluginID, options json.RawMessage)` — the Registry's FIRST mutation path, so it lands the Registry's first synchronization: an RWMutex guarding ordered/byID across Get/List AND the same-call in-memory cache refresh (the maps were Open-only-built and lock-free until now), ONE guarded UPDATE rewriting ONLY that binding's options inside the module row's config_json (schema_version + every sibling binding byte-untouched; unknown module or a non-metadata binding → error, api maps 404/400; options stored verbatim — redaction is serve-side) + `const PluginIDTmdb = "tmdb"` beside the serial seed — the config home the cmd load/catalog sites deref (the AC-4 probe law: the id literal lives here, not in cmd)
│   ├── scan/                       # scan-side orchestrator: Run/Deps/Result + [tombstone-lifecycle] AdoptStranded (4; B1: persists pending + Notify(libraryID), drops inline enrich, re-scan→stale; B2: stamps absolute_path into parsed for all items); [tombstone-lifecycle] sweepItems — the item tombstone sweep beside sweepSeries in the confirmed-clean drain branch (a paged 200-row walk, one os.Stat per ACTIVE item over the stamped parsed.absolute_path; fs.ErrNotExist → soft tombstone, document byte-untouched) + the nextScanState self-heal leg (a re-observed deleted file → ready with its namespaces carried; ffprobe-only drift drops streams; a parsed change → stale) + adopt.go — AdoptStranded, the series-bridge identity adoption (episode pairs match only when BOTH sides' series rows carry EQUAL + NON-EMPTY parser-composed series titles before the (season, episode) legs; films need equal + non-empty title floors; an empty floor never matches) — fired at settle through the enrich queue's nil-safe Deps.Adopt
│   ├── api/                        # chi router — PURE DELEGATION, zero logic (12 exported symbols — WARN band: +Role +AdminStatus/PluginHealth/EnrichStats [web-ui] + Playback [packaged-playback] + ParserBinding/ModulePresentation [element-pages]; role-aware auth Principal{Role}+requireRole into TWO route groups — browse admin+client read-only + viewer actions, admin admin-only mutating; [phase-3] +PATCH /libraries/{id} +summary +folders +progress GET/PUT + [serials] +/series* + [media-preview] +GET/HEAD /items/{id}/media + [packaged-playback] +playback.go GET /items/{id}/playback + POST /items/{id}/play (Deps.Playback/Play closures) + [element-pages] +parsers.go PUT/DELETE /items/{id}/parsers + parsers field on PATCH /libraries/{id} + module block on GET /libraries/{id} (Deps.ModulePresentation/PluginCapabilities closures) — 43 paths; every handler swag-annotated; committed openapi.{json,yaml} regenerate via make web-build; [serial-watch-flow] +titles.go — PUT/DELETE /series/{id}/title + PUT/DELETE /items/{id}/title (admin; over the store title_overrides table; handler methods, so the 10-symbol count holds) + ?variant=sidecar&n=<index> on the item media endpoint, index-keyed and resolved only from the stored document; [display-naming] +display.go — the display-name composition core, ALL-UNEXPORTED (so the 10-symbol count holds): item list/detail + library responses carry the server-composed display_name; naming_group_style/naming_element_name validated options on GET/PATCH /libraries/{id}; no new endpoints); [artwork] +art.go — the read-time `artwork` stamp composed at the DTO seam for the browse surfaces (stored override selection → served proxy URL; an upstream missing-art placeholder counts as absence — pinned by the golden fixture testdata/golden/missing_art.json), GET/HEAD /art/object/{oid} (browse group; ServeContent with ETag 304s), and the poster override family GET …/posters + PUT/POST/DELETE …/poster on /series/{id} and /items/{id} (POST = multipart upload) — all over the nil-safe Deps.Art *art.Service (nil ⇒ absence; the object route 503s); [watch-flow-polish] +watch_defaults.go — GET /watch-defaults (browse group) answering {"auto_next_countdown_seconds": <int>} from the wired Deps.WatchDefaults int — pure delegation at its purest (zero request parsing, zero branching, handler METHODS so the 10-symbol count holds); [recommendation-sorting] +recs_ordering.go — the served-order composition (parseSort: absent/empty = the scored default, `sort=path` on the collection listings / `sort=recent` on the continue surface are the ONLY opt-outs, any other value 400s; the photo carve-out — a module-"image" library keeps path order by MECHANISM (photoModuleID), whatever its scores; scoreItems/scoreSeries batch-read facts into recs.EntityState then recs.Order — score desc, display_name asc, id asc; rec_score stamped omitempty on the item/series/progress DTOs; the per-series episode table keeps its narrative order — unscored; [watched-states] `watched,omitempty` (true-only) stamped read-time on the item/series/progress DTOs off the SAME batched ledger facts (series = every backing episode ledgered; the sort=path opt-out folds its own watchedSet — the ledger alone, no score facts); recs_ordering.go +watchedSet/withdrawWatched/parseInclude — GET /progress withdraws ledgered rows in BOTH branches, `?include=watched` restores (any other value 400), and scoredServe feeds recs.Order the watched sink; PUT /progress body gains the additive `completed` flag riding the Deps.OnProgress seam (now 4-arg); zero new routes — 43 paths hold; [collections-ux] +putItemState (handlers.go — handler method, so the 10-symbol count holds) + PUT /items/{id}/state beside the progress write (router.go browse group): {"state":"watched"|"unwatched"} strict closed-set parse (unknown state 400), photo-module 400 (photoModuleID), unknown item 404; watched = idempotent ledger insert WITHOUT touching position, unwatched = DeleteWatched (ledger delete + position zero-upsert); ONE new route — openapi 46→47 paths; [browse-scale] the composer moves OUT — display.go/metadata.go shrink to the DTO seam over internal/naming (the api-side `titleSourceBinding` alias keeps the wire byte-identical) + +search.go/facets.go/home.go — GET /search (grouped bounded 8+8 — the SAME grid DTOs as the /series and /items listings, composed live; ONE namer memoized per DISTINCT result library per request; per-user visibility entirely at serve time through the caller's Viewer — the index stays shared/full), GET /libraries/{id}/facets, GET /home (≤50 continue rows in the inherited rec-sorting order — since re-grained to entity cards by [home-rail]: one card per touched series, ledgered rows drop, anchor rows omit `current`) — all browse group, all handler METHODS so the exported tier holds; + the additive facet filters `genre`/`kind`/`status` on /series and `genre`/`kind` on /items (/items' `status` stays the enrichment-lifecycle filter; +3 paths — the committed openapi now carries 67) + Deps.BrowseSearch/LibraryFacets/FacetIDs closures (cmd-built over browse.Service — api NEVER imports browse, INV2; the never-built floors are HONEST: a nil BrowseSearch (or empty query) answers empty lists — 200, never an error — a nil LibraryFacets 503s the facets route, and a nil FacetIDs 503s only a FILTERED listing (unfiltered listings never consult it); an unknown filter value resolves to an empty id set — 200 empty, never an error) + Deps.OnTitleChange (the title-change poke seam — a title/PATCH write pokes the index so a rename re-anchors before the next tick, mirroring OnProgress); [tombstone-lifecycle] the tombstone serve law — the default exclusion lives INSIDE the shared allFilteredItems walk (empty ?status= serves ACTIVE rows only; the scored listing, sort=path, and libraryEpisodes all inherit; an explicit ?status= keeps exact-match audit semantics — the store itself stays UNFILTERED: no-filter at store, default-exclude at api); the item-detail GET is the serve boundary — a tombstoned id answers the SAME 404 as a missing one while the write routes (PUT /progress/{id}, PUT /items/{id}/state) stay functional so the adoption joint re-seeds through them; the QueryItemsBySeries-backed episode legs drop dead rows store-side (internal/store/series.go); [tmdb-enrichment] +identify.go — PUT /items/{id}/identify, the series identify override generalized over ANY item row (films are items in tv libraries): the SAME identifyRequest/identifyResult wire as seriesIdentify byte-for-byte (`{source_id, external_id}` in; 202 `{queued, stripped, deferred}` out; unknown item 404 via the preserved sql.ErrNoRows; unknown/non-search source 400; empty field or malformed body 400; a DORMANT source 503 unavailable with the missing-config reason — nothing written on any error path), over the nil-safe Deps.IdentifyItem closure, OnTitleChange fired with the item id after the closure before the write; + PUT /admin/modules/{module_id}/sources/{plugin_id}/options (source_admin.go adminModuleBindingOptions — the plugin-admin delta's write endpoint): body {"options": {...}} → 204 on write, 404 unknown module, 400 a plugin the module does not bind as a metadata source or a malformed/missing/non-object body, 503 nil Deps.SetModuleBindingOptions closure; the write wakes nothing (dormancy is read-time — the next derivation reads the new options); + the plugins aggregate (plugin_admin.go) gains the additive per-binding `required_secrets` verdicts (name→provided-bool per METADATA binding row, off Deps.RequiredSecretsStatus — per-binding options make per-binding verdicts; a plugin row carries NO single provided-bool; declarations-free plugins keep today's row shape byte-identically) + serve-side redaction: the served binding options JSON OMITS every secret-named key (presence lives in the verdicts, ordinary keys verbatim; a non-object payload serves verbatim rather than lying); + the unconfigured mapping on the interactive endpoints — sourceSearch/seriesIdentify/itemIdentify classify the cmd-translated api-local `ErrUnconfiguredSource` twin (a grouped-var-block declaration in enrich_admin.go, so the check.sh counter never counts it) via errors.Is → 503, and the options route classifies the SHARED `sourcestate.ErrUnknownModule` → 404 (the ONE new internal import is the stdlib-only `internal/sourcestate` leaf — INV2 unchanged in law: api imports no enrich/plugin/module package); +2 paths — the committed openapi now carries 69
│   ├── web/                        # [web-ui] embedding + composition layer (2: Handler+Options) — //go:embed all:dist (SPA) + embedded openapi.{yaml,json} + /docs (Swagger UI via swaggo/http-swagger); SPA fallback + immutable /assets cache; public surface (/, /assets, /openapi, /docs) unauthenticated; [2a] dist/* = the REAL hashed Vite build; [packaged-playback] mounts the token-gated /media + /media/* stream surface BEFORE the SPA fallback (Options.Media)
│   ├── enrich/                     # metadata-side orchestrator + async derived-queue: Enrich/Deps/Result + Queue/QueueConfig/Stats/NewQueue (12 — WARN band; B1: queue.go/worker.go/lease.go/retry.go; [packaged-playback] +streams.go — the __streams__ pack lane riding the same queue via the Deps.PackItem seam; [element-pages] Enrich gains backward-compatible variadic extras (element-attached sources run after the chain) + queue derivation reads ListItemParsers + the library chain (chain order = queue priority)); [playback-capability-gate] PackOutcome.Codecs — the lane persists the recorded codecs into the streams namespace at the success write, and the Deps.AfterPackPersist func seam runs exactly once AFTER it (publish-replacement eviction — enrich still never imports stream) + the PolicyRefusal branch before the failure ledger (a policy verdict, no pack_failed row); [pack-manifest-audio] the success persist also records the build-generation marker (`master: true` in the packaging namespace — every build this lane publishes carries the lane-composed master, so the marker is honest by construction; absence is the legacy-layout signal the play verb's lazy repack reads); [fix-tv-unblock-2] the marker became the pack-lane RULE VERSION — the success persist writes `master: 2` (the `enrich.MasterRuleVersion` const) plus the `layout` the lane decided (`single-variant` | `rendition`, off `PackOutcome.Layout`); the lazy-repack predicate reads boolean-true as version 1, so every previously-packed build re-heals lazily (one repack per build, on its next play or descriptor GET); [fix-reheal-eviction] the Deps.AfterPackPersist seam is RETIRED (field + call site deleted) — publish no longer evicts the superseded build; the cmd sweep's retention pass reclaims superseded dirs instead; [recommendation-sorting] +genres.go — ResolveGenres(raw json.RawMessage, chain []module.MetadataSourceBinding) []string: the convention `genres` array of the FIRST effectively-enabled namespace carrying the synopsis group on the winning document (the series document for episodes/series, the item document for films/tv) — the recs tag source; an entity whose winning namespace carries no genres scores with an empty tag set (honest absence, never fabricated tags); [tombstone-lifecycle] Deps.Adopt — the nil-safe identity-adoption hook fired in the ITEM lane's workItem at settle (never __streams__ or series rows; nil = disabled, every existing Deps construction site byte-identical — wired in cmd/mellifera to scan.AdoptStranded, log-and-skip so adoption never fails a settle); the allItems/allSeries derive walks exclude non-live rows (dead rows never derive or re-enrich; a self-healed row re-enters); the worker's priority select — each turn tries the urgent lane with a NON-BLOCKING receive FIRST (deterministic preference; the bare blocking two-case select chose randomly among ready lanes — the TestUrgentLanePreferred flake, ride-along 1.1); [tmdb-enrichment] SERVER-mode auth: `resolveVariables` gains the resolved-secrets input — a `redacted_ref` scoped `server:<name>` resolves from the binding's store-backed options while an unresolved name and ANY `client:` ref keep `errRedactedRef` (spec class, never relayed) — threaded identically through `fetchSource`, the search executor, AND `buildPlan`, so a relayed SERVER job's descriptor hands out fully RESOLVED (client-relayed-fetch's server-authored rule by construction); `runSource` resolves the binding's required secrets (the nil-safe `Deps.RequiredSecrets` closure — nil ⇒ empty, every pre-existing source byte-identical) and passes mode-only `AuthContext{mode: SERVER}` to BuildRequest (values never enter the plugin process); the derivation queueability conjunct grows the required-secrets-resolved check for SERVER bindings — an unconfigured binding derives NO work (no ledger row, no retry churn — dormancy read-time, no new ledger status); the interactive producers run the same pre-action check — `SearchSource` before SearchSpecs executes (resolving secrets EXACTLY like the chain's serverAuth over the plugin's module bindings, and threading them into its latent relay `buildPlan` seam; a residual unconfigured-shaped spec-class fetch failure maps to the sentinel, never 502) AND `IdentifySeries`/`IdentifyItem` before any write — surfacing the shared `sourcestate.ErrUnconfiguredSource` sentinel (declared in the stdlib-only leaf — re-homed out of this package at the complexity-budget gate so the package stays at 12); +`IdentifyItem(ctx, itemID, pluginID, externalID)` — the series identify law generalized over `loadRow` (the item/series-agnostic loader): lease the row, OVERWRITE `identifiers.<source_id>_id`, strip the source's namespace via the same explicit strip `ReenrichSource` runs, clear the source's ledger cooldown, Notify the library; a lease-held row reports deferred with NOTHING written; unknown row → sql.ErrNoRows (api 404), unknown/non-search source → ErrUnknownPlugin, unconfigured → the sentinel; +`reconstructBase` stamps the row's serial-parser namespace season fact into the parsed document handed to Match when present and >0 (real series documents never carry parsed.season — without this an anchored series plan silently degrades to the movie path and the season extra never exists)
│   ├── orchestrator/               # [packaged-playback] PURE watch-driven policy core (no I/O: snapshots in, decisions out): Budget (32GB LRU artifact budget + .trash eviction; [fix-reheal-eviction] +ArtifactDir.Stale — superseded dirs evict FIRST, ahead of LRU recency, whatever their watch recency), Frontier (serial watch frontier + movies pack-on-play), Job/Episode/ArtifactDir — executed by the cmd/mellifera janitor registry ([artwork] the streams task runs playback.go's newSweep closure; never execs ffmpeg, never writes documents); [fix-episode-playback] +IntegrityItem/Repacks — the broken-build integrity-sweep policy half (integrity facts in, repack jobs out; 10 symbols, WARN band)
│   ├── recs/                       # [recommendation-sorting] PURE recommendation score model — a LEAF (stdlib + golang.org/x/text/cases only; imports nothing from mellifera): Score(e EntityState, w Weights) = 1000·inProgress + 500·newEpisode + min(Σ weight(t), 400) with weight(t) = 1 + interest(t) — derived at read time, NEVER persisted; NormalizeTag (trim + Unicode casefold — every weight read/write passes through); Order ([watched-states] partitioning — every unwatched entry before every watched one, each partition score desc → display_name asc → id asc; the zero-value Watched=false keeps unwired callers byte-identical); Entry gains [watched-states] `Watched` (the caller stamps the ledger fact before ordering — recs sees the fact alone, never the ledger); exported tier consts BonusInProgress/BonusNewEpisode/TagCap pin the dominance order; the api composes (batched store reads fill an EntityState) and the cmd janitor learns (doc.go — 6 symbols)
│   ├── naming/                     # [browse-scale] PURE display-name composer — the core moved VERBATIM out of internal/api (display.go + metadata.go; api keeps the DTO seam + namerFor/elementTemplate + a `titleSourceBinding` type alias through which every signature and JSON tag stays byte-identical — pinned by the golden title vectors): Namer (the per-request composition state — naming options, the library-wide RelativePath-keyed series map, the resolved series override, the gate-resolved TitleSourceBinding walk inputs + language prefs), the ItemName/SeriesName composition, DocMap/ValidElementTemplate/EpisodeFacts helpers (5 top-level exports); Cyrillic and any non-ASCII text pass through VERBATIM (no normalization, no transliteration); dependency direction api → naming → store ONLY — the composer imports no enrich symbol (its source bindings arrive ALREADY gate-resolved upstream, via enrich.ResolveGates at the composition root)
│   ├── browse/                     # [browse-scale] RAM search/facet read model — derived, NEVER persisted (no tables, no FTS5, no migrations; ~3.3 MB at design size): Entry/Kind/KindSeries/KindItem (one searchable entity per id/library/group — the composed served name as the top match tier plus the title walk's unpicked alternates), SearchIndex/NewSearchIndex/Search/Hits (ONE shared transform — Unicode casefold + bidirectional ё→е — at index-write AND query time, so «ёлка» matches "Елка"; match tiers composed-prefix > composed-substring > alternate; within-tier display-name asc then id; bounded 8+8 served), Facet/FacetValue (per-library counted values — buildFacets runs the About resolver per series document; the package-internal aggregation's only caller is the rebuild), Epoch (the two-part freshness stamp — max updated_at over the naming-config horizon + the corpus row count; config writes and deletes trip drift, content updates don't), Deps/Service/NewService (build at boot, WakeChan pokes, the 60 s reconcile — drift ⇒ full rebuild, else watermark walk + orphan sweep; the serving queries answer IDS and COUNTS only — the honesty backstop; 11 top-level exports, D2's authored ≤8 exceeded and accepted with note at the gate); a PURE LEAF importing nothing from mellifera — every store read and the naming composition arrive as cmd-built Deps closures
│   ├── access/                     # [l6-accounts] the PURE authority seam every content read is gated by (7 symbols — inside the ≤8 budget): Viewer (the per-request authority scope — admin flag, user id, visible-library-id set, chain mutes) + the System/Admin/User/LegacyDevice scope constructors + WithViewer/FromContext (the request-context carrier pair); NO I/O, NO state, imports NOTHING — internal/store imports it (one trailing access.Viewer parameter per gated read); FAIL CLOSED (the zero Viewer hides everything — an empty visible-library set collapses the store's visibility fragment to 1=0; unrestricted scope is ALWAYS explicit via Admin), copy-on-read value semantics
│   ├── identity/                   # [l6-accounts] the accounts DOMAIN SERVICE — plain logic over store.Store.DB() (the pairing.Service precedent; 5 counted symbols, grouped errors excluded): user CRUD (lowercase-normalized UNIQUE usernames) + argon2id password hashing (t=1, m=64MiB, p=1 — the ONLY password hashing in the repo), role/disable toggles, the last-user guard on DeleteUser (one-tx cascade: session credentials + playback_progress + watched_items + group_members rows), ResetPassword (rehash + same-tx session revoke), MintSession/VerifyPassword (uniform ErrAuth — no disabled/user-existence signal), groups + membership + collection ordering + SetGroupDoc, VerifySession/RevokeSession (kind-guarded from devices), HasUsers (the legacy-mode gate), ResolveViewer (ONE grant query → the access.Viewer); no HTTP here — handlers translate its errors (404/409) and shapes
│   ├── refusal/                    # [playback-capability-gate] the pack gate's typed refusals — ONE Reason-carrying shape, ONE token vocabulary (exactly the descriptor's state_reason tokens, minted by the single PackGate judge): PlayRefusal (the play verb's retry refusal; the api play handler maps it to 400 with the token as error code, retryable:false — the nothing_failed family) + PolicyRefusal (the build-time gate closing AFTER a job was enqueued; the enrich streams lane persists state failed with the reason and writes NO pack_failed ledger row — a knob flip never charges the 30-day cooldown); a leaf shared by api + enrich + the cmd shell (the GATE-2 re-homing kept both within their symbol budgets)
│   ├── sourcestate/                # [tmdb-enrichment] the two shared source-state sentinels on ONE stdlib-only leaf (2 counted exports — ErrUnconfiguredSource + ErrUnknownModule, declared keyword-led so the budget counter sees them): the package doc pins the contract — the enrich producers return ErrUnconfiguredSource (an unconfigured/dormant SERVER source) and the module options write returns ErrUnknownModule (an unknown module id); the api classifies via errors.Is (the module wrap directly; the unconfigured trio through the api-local twin cmd wraps) and cmd translates at the closure seam; imports NOTHING internal — the INV2-safe shared-contract leaf (the pkg/sdk precedent), created by the complexity-budget gate's redesign law when this change's own sentinels pushed api and enrich to 13 (fail >12); both messages byte-identical to the displaced decls, so every composed error string and mapped body stayed byte-identical
│   ├── watch/                       # [watch-scan] the per-library filesystem-change scan trigger — a PURE LEAF importing NOTHING from mellifera (the internal/browse precedent; 5 top-level exports Library/Deps/Config/Service/NewService; stdlib + fsnotify only): engine.go is the pure trigger state machine over an explicit now (observe extends the per-library debounce quiet window on each event — or marks the running library dirty; dueFires fires at expiry; completed clears the run and re-arms ONE trailing scan when the run failed or events arrived mid-run; all timing on injected clocks) + watch.go's Service (per-library dispatch goroutines — the loop never awaits inline; the periodic reconcile tick re-reads the library set — new roots watched, deleted roots dropped — and backstops every watched library, so missed events and down-time changes converge within one interval; NO boot scan) + fsnotify.go (the thin adapter: recursive watch-tree install, dropUnder on Remove/Rename)
│   ├── itest/                      # [all features] black-box integration + QA suite (52 files + testdata/, package `itest`) — external test package at internal/itest, NOT beside code: integration_* = per-feature AC-1 goldens (scan/async/image/web/web-items/media) ; qa_* = independent acceptance + regression + pinned-baseline guards (git-diff additivity vs merge-bases, node-free build-gate dry-run) + packaged-playback joint harness/roundtrip/streams tests + [element-pages] element_hermetic_e2e_test.go + element_parsers_test.go over the testdata/element-parser fixture plugin (hermetic attach→drain→namespace E2E) + [serial-watch-flow] qa_serial_watch_flow_test.go + [video-item-pages] qa_video_item_pages_test.go + [fix-episode-playback] qa_broken_build_sweep_test.go (the healing sweep E2E) + [display-naming] qa_display_naming_joint_test.go (the store→api→module naming joints over the REAL server+plugin subprocess surface: module-default item_name compose, PATCH option re-compose with no rescan, override/precedence tiers) + [artwork] qa_artwork_joint_test.go (the art store→api joint surface over the same hermetic harness) + [playback-capability-gate] playback_capability_gate_joint_test.go (the gate's joints: codecs on the wire, the play retry's refusal 400s, the SPA probe→banner+beacon edge) + [pack-manifest-audio] pack_manifest_audio_joint_test.go (five legs over real packs: the served master shapes, the single-variant partial build, the Matroska legacy read side with codecs_src=legacy, the flow-line sequence, the lazy repack-on-play once-only) + [recommendation-sorting] qa_recs_roundtrip_test.go (the watch→ledger→learning→served-order roundtrip over the same hermetic harness) + [collections-ux] qa_item_state_joint_test.go (the route→ledger→boot-backfill roundtrip joint — state write → ledger row → unwatch zero-upsert surviving the backfill) + [tombstone-lifecycle] qa_tombstone_adoption_joint_test.go (the sweep→tombstone→rescan→identity-adoption joint over the same hermetic harness) + [tmdb-enrichment] tmdb_joint_test.go (the five-leg tmdb joint over real server + real tmdb plugin subprocess + the stub upstream through MELLIFERA_TMDB_UPSTREAM, serial fixture ffmpeg-guarded like the tombstone joint: film end-to-end, serial episode-title routing, unconfigured dormancy, item identify re-anchor, and the relay descriptor's resolved api key). [tmdb-enrichment] the harness pins grew the tmdb leg: EVERY booting harness now pins MELLIFERA_TMDB=<built bin> (the tmdbBin helper beside shikimoriBin — the fail-fast tmdb load aborts any unpinned boot at plugin start; startServer, qaSerialStartServer with the bins.tmdb fallback pin, and the three standalone env blocks). The server+plugin subprocess harness (startServer/qaStartServer/…, moduleRoot/buildBinary) is HERMETIC: every plugin is built into t.TempDir and pinned via MELLIFERA_* absolute paths, and make/git calls run with Dir=moduleRoot — the suite passes from any cwd (incl. a fresh checkout with no bin/ artifacts)
│   ├── stream/                     # [packaged-playback] REALIZED (was DEFERRED): packaged-playback mechanism — Classify (pure over stored ffprobe), the remux-only fMP4-HLS pack lane (one ffmpeg exec site, `-c copy`, head-first 600s chunk, build-nonce atomic publish), HMAC media tokens (cookie-first + query fallback, 4h), the token-gated /media ServeHTTP surface, Describe (mode direct|hls); counted exports 4 (Build/Class/Classify/Service; grouped consts + methods excluded); [serial-watch-flow] the pack lane packages voiceover renditions; [fix-episode-playback] +validate.go (whole-build validation — every published segment reachable) + the lane heals window-truncated tail playlists / rendition tail-URI defects (whole-build republish; the legacy head-only branch no longer deletes published segments); [watch-flow-polish] the chapters projection gains its golden fixture (testdata/golden/sections_chapters.json — the projection itself is unchanged); [playback-capability-gate] +codecs.go — the pack's RFC 6381 codec record composed at publish by ffprobe-probing each VARIANT PLAYLIST of the published build (the MP4 muxer's sample entries, not the source's; strictly fail-open — an unprobeable build records nothing), persisted as doc["streams"].codecs and projected through Describe's 7th return (read-side legacy composition for pre-record namespaces); +PackGate (classification.go) — the ONE may-this-be-packed judge whose tokens ARE the descriptor's state_reason vocabulary (every pack seam — Describe's floor reason, the play retry, the build executor — consults it); +EvictSuperseded (service.go) — publish-replacement eviction of the superseded build (never .tmp-*); [pack-manifest-audio] +master.go — the unexported master composer: every pack (rendition AND single-variant) publishes a lane-composed RFC 8216 master at the build root (one EXT-X-STREAM-INF — the video rendition, rend0, with CODECS when composed; audio renditions appear only as EXT-X-MEDIA group members with unique NAMEs and exactly one DEFAULT=YES — the embedded audio, the pack's primary track; single-variant builds unify onto the rend0/ tree, so the root holds only the master), composed at the head-first publish so a partial build mounts with the master from its first byte (ffmpeg's double-listed master never survives to a published build); the codec probe moved onto that head-first publish over the finalized scratch copies (one ffprobe per variant per Pack — same fail-open, Build.Codecs semantics unchanged); the hevc sample-entry rule splits — the publish path reads the artifact tag verbatim-or-degrades, the legacy read-side composition composes verbatim hvc1/hev1 else hvc1 (a Matroska source's container-artifact tag composes as hvc1); legacy flat-root layouts still validate (validate.go) and serve untouched; the pack flow reads from logs alone — ONE "streams: pack published" INFO (item, nonce, layout, variants, audio, codecs, probes) / ONE "streams: pack failed" WARN per pack (pack.go); [fix-tv-unblock-2] the layout rule keys on TOTAL audio — `variantLayout(embedded, sidecars)` (pack.go), `embedded` probed from the ORIGINAL file once at build time (`embeddedAudioCount` — the file is ground truth for the remux mapping; a failed probe degrades fail-open to the legacy sidecar discriminator, never a failed pack), rendition layout iff embedded+sidecars > 1; the rendition composition generalizes to N embedded audio streams (`-map 0:a:i`, embedded first in the var_stream_map output order, then the sidecar inputs; the 1-embedded flag pin stays byte-identical); DEFAULT=YES moved off the "the embedded audio" hardcode to the most-compatible track — the first AAC audio rendition in rendition order, ties → source order, no AAC anywhere → the first rendition (`defaultAudioRendition`, master.go; still exactly one DEFAULT=YES); Describe threads the layout out as a 9th named return (`doc["streams"].layout`, hls answers only, empty on direct); [fix-reheal-eviction] EvictSuperseded RETIRED (deleted from service.go) — publish no longer deletes the superseded build (the "exactly one build dir survives" contract is gone); the cmd sweep's retention pass reclaims it after the 10-min dual-anchor grace (dir mtime + row updated_at)
│   └── janitor/                    # DEFERRED (the package; [artwork] the cmd-level sweep registry lives at cmd/mellifera/janitor.go)
├── plugins/
│   ├── base-scanner/               # scanner subprocess: walk + ffprobe + withinRoot (media-type-agnostic; parseTV extracted); B2: image.go — module-type-gated image discovery + stdlib base info (jpeg/png dims; webp/heic soft-fail)
│   ├── tv-parser/                  # metadata_source subprocess: parseTV moved here verbatim; serves metadata.v1.MetadataSource
│   ├── image-enricher/             # metadata_source subprocess [B2]: EXIF via the system exiftool (os/exec arg-slice); structural mirror of tv-parser; serves metadata.v1.MetadataSource
│   ├── serial-scanner/             # scanner subprocess [serials-library]: walks the serial root into series candidates (S/E-structured dirs); [serial] associateSidecars classifies sidecars into series-level + per-episode facts indexed by the same episode-number shapes (SxxExx by {season,number}, bare forms by number)
│   ├── serial-parser/              # metadata_source subprocess [serials-library]: serial-level + episode-level facts from directory structure (no network); [serial] +releasetags.go (neutral role-keyed release-tag mask vocabulary — bracket-segment rules, release-tag tables, CamelCase group-tag shape) + serialparse.go grammar rework (always-season parse, anchored markers, romans II–IX, multi-form episode numbers) — Match always writes season
│   ├── frame-grabber/              # metadata_source subprocess [serials-library]: ffmpeg JPEG grabs under <dataDir>/thumbs/, stamped sources["frame-grabber"].thumbnail_path into episode documents (the fact the media endpoint serves as ?variant=thumb)
│   └── tmdb/                       # [tmdb-enrichment] metadata_source subprocess: TMDB (themoviedb.org) enrichment — the byte-pattern mirror of plugins/shikimori (same file set: main.go identity constants + sdk.Serve over both services, pluginsvc.go domain Handshake advertising required_secrets: ["api_key"] + SERVING Health, doc.go contract, + tests; compile-time var _ sdk.MetadataSource): source.go — document-shape Match dispatch (identifiers.tmdb_id anchor confidence 1.0; film-parsed doc → movie search; title+season doc → tv search; an episode doc never applies — a skipped stage), the SERVER BuildRequest contract (every spec language=ru-RU, min_interval_ms 250, the api key ONLY as the `server:api_key` redacted_ref; anchored film = /3/movie/{id} + credits extra; anchored series = /3/tv/{id} + /3/tv/{id}/season/{n} extra; {placeholder} substitution only) + Convert (RU-first sources.tmdb namespace — title{russian,romaji}, description, genres, score, kind, status, episodes, aired_on, poster composed to an absolute image.tmdb.org URL, url; resolved_ids {tmdb_id} stripped by Merge; credits → convention cast[] entries; season payload → per-episode title + description contributions on ConvertResult.EpisodeTitles; honest absence everywhere; candidate selection prefers year+kind agreement), search.go — the single-fetch interactive search pair (movie default, tv via kind; no extras); stateless between RPCs, secrets resolved core-side and never shipped into the plugin process; MELLIFERA_TMDB_UPSTREAM env seam composes the base URL (default https://api.themoviedb.org/3 — the shikimori precedent, the joint tests' stub point)
├── cmd/
│   └── mellifera/                  # flat main.go — constructor wiring (loads all EIGHT plugin subprocesses — base-scanner, serial-scanner, tv-parser, image-enricher, serial-parser, frame-grabber, shikimori, tmdb — paths overridable via MELLIFERA_<PLUGIN> env, default bin/; builds enrich.Deps; enrich.NewQueue + Start/Stop + Notify + MELLIFERA_ENRICH_* knobs; composes web.Handler(api.New(deps),opts) as sole handler + builds Deps.Status closure + MELLIFERA_WEB_DEV; [packaged-playback] playback.go — the orchestrator shell: builds stream.Service + the Deps.Playback/Play closures + EnqueuePack dispatch + budget eviction; MELLIFERA_ORCH_BUDGET_GB + MELLIFERA_MEDIA_SECRET knobs; [fix-episode-playback] playback.go also executes the broken-build integrity sweep (orchestrator Repacks over integrity facts); [element-pages] loadPlugin factors the per-plugin Load+Start pair so loadedCaps (declared capability types) is captured at the declaration site — feeds the Deps.PluginCapabilities parser-validation closure + builds Deps.ModulePresentation over module.Registry; [artwork] +janitor.go — the named multi-task sweep registry (janitorTask{name, interval, fn}: one ticker goroutine per enabled task, every enabled task boot-runs once before serving, interval ≤ 0 disables the task ALONE) — day-one tasks "streams" (the packaged-playback sweep over playback.go's newSweep closure, fixed 60 s const) and "art" (artSvc.Settle — the art store's settle+GC walk; MELLIFERA_ART_INTERVAL, default 6 h, ≤0 = off); main.go builds art.NewService over the blob root <dataDir>/art; [watch-flow-polish] reads MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS (the envInt pattern: default 10, floored at 1 — a non-positive knob must never make auto-next an instant jump; malformed → default + warning) into api.Deps.WatchDefaults); [pack-manifest-audio] playback.go — the lazy repack-on-play: the play verb's non-retry branch enqueues exactly ONE repack for a legacy-layout build (state complete + a nonce but no build-generation marker) through the ordinary EnqueuePack path under PackGate semantics (gate closed → one INFO refusal line — no enqueue, no state change; the enrich lane's per-item lease absorbs concurrent plays while the repack runs; the old build keeps serving until the fresh nonce replaces it) + logPackGate — the ONE "pack: gate" INFO job-start line per pack job (the Classify outcome, the gate verdict, a compact rendering of the stored codec facts) + the descriptor decision line (decision_log.go) gains codecs_src (recorded | legacy | none); [fix-tv-unblock-2] the lazy-repack predicate reads the marker as a rule VERSION (playback.go `masterRuleVersion` — boolean-true = v1, a JSON number = its integer version, absent/anything-else = 0; stale iff < `enrich.MasterRuleVersion`), one shared helper across BOTH call sites (the descriptor closure + the play verb) — every pre-change build re-heals exactly once on its next play or descriptor GET; [fix-reheal-eviction] the streams sweep gains the retention pass — one pass = frontier → retention → budget → integrity (newSweep); `retentionGrace` = 10 min dual anchor (dir mtime + the row's updated_at) reclaims superseded/stale build dirs through the ordinary evictDir (.trash sibling → delete) regardless of the budget cap — the document-named build is never a victim, and retention adds no log lines of its own; [fix-trash-rerename] evictDir carries the stranded-trash guard — a path already ending in .trash deletes DIRECTLY (best-effort: Warn+false on failure) instead of re-renaming to path+".trash", so all three sweep call sites (demotion/budget/retention) heal on sight and a stranded dir stops gaining one .trash suffix per boot (pinned by TestSweepRetentionTrashDeleteOnSight); [tombstone-lifecycle] +StateMissing ("missing") + ReasonFileMissing ("file_missing") join the honesty vocabulary — the direct floor answers missing when the resolved original fails its stat (play URL EMPTIED on the missing answer; hls never stats; missing beats cooldown in the decision reason); [recommendation-sorting] +watch_detect.go + recs_janitor.go — fanOut composes the Deps.OnProgress legs (the thumb re-grab AND the watch detector beside each other; a nil leg is skipped, each leg log-and-skip internally — a PUT response never carries any of it); the detector (a written position at ≥ watchedDurationFloor of the item's STORED ffprobe duration; no stored duration ⇒ never auto-completes) inserts one idempotent watched_items row and pokes recsWake; the registry's third task `recs` (fixed recsInterval 60 s const — a rule constant, not a knob; boot-run; capacity-1 recsWake coalescing wake, channel never closed) applies unstamped watched rows in one pass: ResolveGenres per entity → ApplyTagWeights (increment + applied_at stamp), idempotent and restart-safe; [watched-states] fanOut legs take the write's completed intent (4-arg) — the detector ledgers on `completed: true` REGARDLESS of the stored-duration floor (intent needs no duration, so a duration-less item completes on intent too; the plain ≥90% leg unchanged; the explicit-intent completion logs its own line); [browse-scale] +browse_wiring.go — builds browse.Service over the cmd-made Deps closures (every store read + the naming composition arrive pre-built; the browseComposer caches ONE namer per epoch and clears it at each Corpus pass, so a gate flip reconverges the facet aggregates — pinned by the multi-pass wiring test: build → gate flip → one Reconcile → facets drop whole) + the janitor registry's FOURTH task `browse` (locked browseInterval 60 s rule constant — not a knob; interval ≤ 0 is the task's off position, no separate warm flag; the boot-warm runs the same Reconcile a tick runs, which on the never-built service floors to a synchronous Build — the index is warm BEFORE the server serves) + the wake fan-outs (scan-complete and source-gate-flip events poke browseSvc.WakeChan beside the recs wake) + Deps.OnTitleChange pokes the index so a title override/clear write re-anchors before the next tick; [tombstone-lifecycle] the descriptor honesty stat gate — the descriptor closure's direct answers stat the resolved original: stat-miss → state=missing + state_reason=file_missing + play URL EMPTIED (the decision_log line's reason: missing beats cooldown; hls answers never stat) + the enrich.Deps.Adopt closure wired to scan.AdoptStranded (every adoption failure log-and-skip — never fails a settle); [tmdb-enrichment] loadPlugin(module.PluginIDTmdb, MELLIFERA_TMDB, default bin/tmdb, fail-fast) beside shikimori + the sourceCatalog tmdb row ("TMDB" — the boot-literal inventory law: a loaded plugin is cataloged, else Deps.Status/SourceInventory omit it) + enrich.Deps.RequiredSecrets threaded from mgr.RequiredSecrets + the four new api seams: Deps.SetModuleBindingOptions (over Registry.SetBindingOptions — its unknown-module refusal wraps sourcestate.ErrUnknownModule at construction, the %w pattern), Deps.RequiredSecretsStatus (mgr.RequiredSecrets against THAT module binding's options JSON — per-binding name→provided verdicts), Deps.IdentifyItem (the new closure, built with the same translation at construction), and the three unconfigured-source translation closures (newSearchClosure / newIdentifyClosure / newItemIdentifyClosure) re-pointed at the SHARED sentinel — errors.Is(sourcestate.ErrUnconfiguredSource) wrapping into the api-local ErrUnconfiguredSource twin via %w (INV2: api never sees an enrich/module symbol); [watch-scan] +scanflight.go — newScanFlight, the single-flight join-or-start keyed per library that BOTH scan.Run trigger closures route through (the api scan handler at main.go and the watcher's Deps.Scan — one seam, waiters join the starter's run; the starter's ctx governs the run, the waiter's only the wait, and the recorded outcome publishes via close(done) before map removal) + the watcher launch beside the janitor registry (watch.NewService over the cmd-built Deps; enabled by default, run errors WARN; MELLIFERA_WATCH_INTERVAL ≤ 0 disables the watcher ALONE — manual POST /libraries/{id}/scan stays the only trigger; MELLIFERA_WATCH_DEBOUNCE floored at 1 s; both knobs read via the envDuration pattern — malformed → default + a warning naming the knob)
├── web/                            # React SPA (npm project root; node/npm DEV-ONLY): Vite 5 + React 18 + TS strict + react-router-dom + TanStack Query + Tailwind/shadcn (8 copy-in primitives); src/lib api.ts (typed DTOs mirroring the Go json tags verbatim + Bearer fetch wrapper + authenticated media objectURL channel + endpoint allowlist + MediaVariant union + [packaged-playback] PlaybackDescriptor + play/playback calls + [element-pages] ParserBinding/ModulePresentation DTOs + getLibrary), auth.ts (localStorage token), document.ts (§3.1 accessors), density.ts (the [density-contract] pure height-aware sizing core), queries.ts (TanStack hooks + useItemMedia + useLibrary); pages Login + Home (collections + Continue/Next-up rails) + Browse + ItemDetail (Details surface + collapsed Technical details + hero media; [packaged-playback] hls.js player + click-to-seek; [element-pages] identity-field badges + chain-ordered ParserFooter + prev/next browsing + photo slideshow w/ S toggle) + collections/{Collection,serial episode flow; [element-pages] browse handoff to the element page} + admin/{Admin,Libraries,Status}; components/{Sidebar shell, metadata/* (incl. [element-pages] ParserFooter.tsx), states, ui/*}; [serial-watch-flow] title fallback chains (override → best plugin title → floor) with rename affordances + watch-page voiceover/subtitle selection (lib/subtitles.ts); [video-item-pages] structural video-ness — isVideoItem/isPhotoItem predicates in lib/api.ts replace the media_type=="video" literal no scanner writes, + core fields/identifiers/view folded under the collapsed Technical-details disclosure on every item page; [fix-episode-playback] poster-only episode page; [display-naming] Home/Collection cards render the server-composed display_name (the SPA never re-derives names); [artwork] components/Artwork.tsx (PosterFrame — the served-art frame with the deterministic fallbackGradient floor), components/manage/PosterOverlay.tsx (the poster-change overlay: candidate grid + select/upload/delete), lib/api.ts artwork on the item/series DTOs + putPoster/uploadPoster/deletePoster + isServedArtPath (a library surface renders a served artwork value only when it is an /art/object/ path — else the gradient floor), lib/queries.ts the module-scope art object-URL LRU (ART_LRU_LIMIT 64 — the LRU owns revocation) + useArtworkObjectUrl; [watch-flow-polish] lib/nextup.ts (the Home next-up core moved VERBATIM out of pages/home/Home.tsx, which re-exports the moved symbols, + the sibling pick nextEpisodeAfter — the lowest parsed episode strictly after the current, null when none), lib/skipSections.ts (classifies a descriptor section only when kind=="chapter" with both start and end and the served lowercase title matches the intro/credits lexicon — intro/опенинг/opening; credits/титры/ending/outro/ed — anything else means NO chip), lib/playerShortcuts.ts (the pure applyShortcut table: Space play/pause, ←/→ ±10 s, ↑/↓ volume, F fullscreen, N/P next/prev episode, 0-9 seek-tenth; form-field/contenteditable focus ignored) + lib/api.ts fetchWatchDefaults + lib/queries.ts useWatchDefaults; components/watch/InfoColumn.tsx (the watch-view info column right of the player: SxxEyy eyebrow + served episode title, «Серия» description, «В ролях» cast row, the About panel — every block field-driven off the served projection, absent field → absent block) + components/playback/{SkipChip.tsx (rendered only inside a classified range, fading after 4 s, returning on seek, activation seeking past the section's end through the Player's standard seekTo), AutoNext.tsx (the ended-edge card: «Следующая серия» + [Смотреть]/[Отмена] + countdown from the SERVED shape — unavailable shape → card without countdown, never autoplay; [Отмена] suppresses the card for the tab session via sessionStorage mellifera.autoNextCancelled; films never render it), PlayerLegend.tsx (the key legend under the player, fine-pointer surfaces only)}; [density-contract] lib/density.ts is the pure height-aware sizing core (posterCardMaxWidth — the per-card 2:3 width from the height budget, floored 120px capped 100%; posterTrackColumns — fixed grid tracks following the budget var, min'd at half-container so narrow containers still get two columns; photoStageMaxH — 100vh minus real chrome, non-negotiable 320px floor; measured constants SERIES_GRID_CHROME_PX 182 / PHOTO_STAGE_CHROME_PX 136 / SERIES_GRID_TWO_ROW_MIN_VH 662 — no React, no DOM, no viewport reads; density.test.ts pins the exact emitted strings AND the index.css 662 pair), the series poster grid becomes tier tracks (posterTrackColumns + the index.css height media query at 662px — two full rows + header above, one-row tier below; tracks follow the budget so the old clamp-inside-a-wide-track raggedness cannot recur), the browse cap unifies on max-w-6xl (Home + collection; ItemDetail keeps its 5xl reading cap), ItemDetail's HeroImage takes an optional style prop and the photo stage caps via photoStageMaxH (the fixed 80vh cap dropped), and the 14px type floor on .scard-title + .ptile footer; [recommendation-sorting] lib/nextup.ts — Next-up entries order by the series' SERVED rec_score (stable score-desc: ties and score-less rows keep the served progress order — the SPA consumes the served number, it never re-implements the score model; a score-less wire — sort=recent or an older server — degrades to the old recency order), lib/api.ts ProgressDTO gains rec_score? (omitempty), pages/home/Home.tsx ContinueRow renders records exactly as served (no client re-sort); [tv-mode] lib/tvmode.ts (NEW — the device autodetect ladder: userAgentData model → navigator.userAgent regex → wide-short-viewport + no-touch corroboration, first-load default only; the manual «Режим ТВ: Авто/Вкл/Выкл» override persists in localStorage mellifera.tv — the mellifera.theme idiom — and ALWAYS wins, applied live as the tv class on <html>; boot import in main.tsx), lib/focusWalker.ts (NEW — the pure D-pad grid walker: nextIndex/walkTargets/columnsFromTops, focus index ±1/±columns over row-major grids, per-axis hold-clamp, no library), lib/playerShortcuts.ts media-key rows (MediaPlayPause/MediaTrackNext/MediaPrevTrack/MediaFastForward/MediaRewind normalize onto the SAME player actions as the shipped 3.4 keyboard — desktop rows byte-identical; MediaStop exits playback through the new exitWatch action), components/TvFocusRoot.tsx (NEW — the mounted D-pad focus walker, tv-class-armed, structural yield) + TvModeToggle.tsx (NEW — the «Режим ТВ» control in the Sidebar side-foot), components/DialogShell.tsx history-Back (pushes a mellifera:overlay history entry on open — popstate closes the overlay, never exits the SPA; Esc/scrim/focus-trap unchanged), pages/browse/ItemDetail.tsx the immersive photo stage (metadata hidden, data-tv-yield, Enter toggles the slideshow, exitWatch wired), styles/index.css the .tv block (every size a vw/vh-derived clamp, ~2.5% overscan-safe edge padding, rows fit 100vh, thicker focus ring); contract pins lib/tvCssContract.test.ts (fs contract: no-bare-px sweep, ≥8-declaration guard) + lib/overlayContract.test.ts; default desktop rendering unchanged; Vitest 612 cases / 42 files at the post-rebase integration gate; [watched-states] lib/watchedRows.ts (isWatchedRow/unwatchedRows — the rail's client-side split: the shared useProgressList fetch rides `?include=watched` once, the rail renders unwatched rows only, the Next-up anchor derivation keeps ALL rows) + components/WatchedStates.tsx (isWatchedElement/WatchedMark/InProgressBar — the tri-state leaves: watched ✓ in the library pastel + dimmed title + NO progress bar; rendered from the SERVED flag only, never derived client-side) + lib/api.ts watched? on the Item/Series/Progress DTOs + ListProgressParams/PutProgressParams (listProgress params object; putProgress sends completed only when true) + Player.tsx the ONE report helper — the ended edge and SkipChip CREDITS activation carry completed:true and bypass the floor-second dedupe (an intro skip is a pure seek, no flag) + styles/index.css .watched-mark (outside the .tv block); [collections-ux] components/WatchedStates.tsx +WatchedToggle ([watched-toggle-label] a REAL <button>; [watched-signal-refinement] ONE glyph `<span aria-hidden="true">✓</span>` — never the word `watched`; watched = pastel accent (`#a4c8f4`) visible at rest on every pointer class, unwatched = muted ghost hidden at rest on fine pointers (opacity AND pointer-events) revealed on host hover/focus-within + own keyboard focus, persistent on coarse + tv with the ≥28/40px hit twins restored (the chip's inline pins had shrunk the hit box to ~22px); the `placement` prop and the 1px ring retired; stopPropagation keeps the card click navigating) mounted in the `.card-meta-row` flow row — right-aligned at the row's end, below the Link, inside the card border box (card chrome — border/rounded/`hover:bg-accent` — moved to the MovieCard host div / ItemGrid li; meta text + InProgressBar left the Link into the row) — plus the element page heading (always visible in BOTH states; series cards keep the passive mark; bulk toggle v1.1) — one click serves PUT /items/{id}/state via lib/api.ts putItemState + lib/queries.ts useSetItemState (invalidates items/series/series-episodes/item/progress keys); pages/collections/Collection.tsx DELETES MarkWatchedRow (the ⋯ menu no longer carries any watched row — PUT /progress's `completed` intent stays the player's signal) + the flow header h2 and Synopsis (clamped prop) clamp; pages/browse/ItemDetail.tsx the heading toggle + clamp; styles/index.css .scard-title 2-line clamp (Tailwind sites carry line-clamp-2 + the title attr); contract pins lib/clampCssContract.test.ts (the tvCssContract readFileSync idiom); Vitest 658 cases / 46 files; [browse-scale] components/SearchPalette.tsx (the ⌘K global-search palette — ONE mount inside the authenticated Shell in App.tsx, so /login and the unauthenticated RootGate branch never render it; a 120 ms debounce per settled query, abortable, calling lib/api.ts search() directly — grouped bounded series/items entries navigating into the existing detail pages) + components/FacetChips.tsx (the facet chips over lib/api.ts getLibraryFacets on the serial/film grids, filtering through the additive genre/kind(/status) params) + pages/home/Home.tsx rewritten onto the ONE GET /api/v1/home call (lib/api.ts getHome + lib/queries.ts useHome, keyed ["home"] — the client Continue/Next-up derivation and its per-series episode fan-out RETIRED from home; lib/nextup.ts keeps only the watch-page episodeFacts/nextEpisodeAfter derivation; lib/api.ts gains the search/getLibraryFacets/getHome DTOs + calls); Vitest 697 cases / 52 files at the browse-scale closeout; [tombstone-lifecycle] lib/api.ts the PlaybackState union gains "file_missing" (state "missing" — the resolved source file absent on disk, the between-scans window, nothing a retry fixes; play_url EMPTIED on the missing answer) + ItemDetail FileMissingBanner (role=alert, no video, no retry, no beacon — the player/keyboard surfaces gate OFF on the missing state); Vitest 702 cases / 52 files at the tombstone-lifecycle closeout; [plugin-options-ui] components/admin/BindingOptionsEditor.tsx (NEW directory — the per-binding options dialog over DialogShell: write-only password secrets with consequence copy, the whole-replacement composed body where an empty secret input composes the key ABSENT, retry:0 + inline canonical 404/400/503, success invalidates ["admin-plugins"]; exports OPTION_WORDS — the {language → «Язык»} presentation vocabulary, the single home shared with the Plugins page) + pages/admin/Plugins.tsx the «Требует настройки» destructive badge per metadata binding from the served provided-verdicts + the options-words layer (metadata bindings only) + the per-binding Edit affordance — the page's INV-no-writes amended to exactly ONE sanctioned write; lib/api.ts the PluginAdminBinding.required_secrets type + putAdminModuleSourceOptions (PUT /admin/modules/{module_id}/sources/{plugin_id}/options); Vitest 714 cases / 53 files at the plugin-options-ui closeout
└── android/                        # [android-tv-client] the Android TV client app — its OWN toolchain (Kotlin/Compose/Gradle; DEV-ONLY Android SDK + JDK 17), a sibling HTTP client of the same served API the web/ SPA consumes; ZERO Go-side coupling beyond the wire contract (android-tv-layout-parity, archived 2026-11-17; tv-style-parity, archived 2026-11-26; living spec openspec/specs/android-tv-client/): single Gradle module, root project IS the app module (settings.gradle.kts rootProject "mellifera-tv"; namespace/applicationId tv.mellifera; compileSdk/targetSdk 35, minSdk 23, JDK 17; deps pinned in build.gradle.kts — Compose BOM + tv-material 1.0.1, Media3 1.4.1, Retrofit 2.11.0 + kotlinx-serialization over OkHttp, Coil; MockWebServer + coroutines-test as test deps); src/main/java/tv/mellifera/ packages: MainActivity.kt (the single activity — singleTask, LAUNCHER + LEANBACK_LAUNCHER, touchscreen not required) + AppViewModel.kt (the one view-model over state/Playback's pure reduce) + ui/ (App.kt theme+shell — the dark MaterialTheme wrapping the whole tree, Colors.kt, TypeScale.kt, UiScale.kt, UiPrefs.kt, LayoutParity.kt, Focus.kt, SettingsOverlay.kt), browse/ (BrowseScreen.kt + BrowseFlow.kt — the home/rail/collection-body surface; SeriesGrid, SeriesHero, ItemCards, EpisodeCard, HomeRows, PhotoViewer, ArtworkUrl), home/ (HomeCards/HomeFlow over the served GET /home), playback/ (PlayerScreen + PlayerOrchestration + BeaconWorker + ControlsHide + NextUp + SkipSections + PlayerInfo) + player/ (Media3Controller — the PlayerController seam impl — VoiceoverSelection), dpad/ (KeyMap.kt + KeyRouting.kt — the D-pad key laws), nav/ (InitialFocus), net/ (Api.kt + Dtos.kt — the Retrofit client + wire DTOs mirroring the Go json tags), pairing/ (PairingFlow/PairingScreen + PollClassifier + SessionStore — the device-pairing surface), diag/ (Telemetry/Tracer/Sender/TelemetryGate/AnalyticsTracer/CapabilitySnapshot/DeviceFactsCollector — the debug-events channel), state/ (Playback.kt — the pure state + reduce law); res/ carries the XML theme (themes.xml + colors.xml — the #020617 app_canvas, the punch-through law); JVM-ONLY test posture: src/test/ (56 files incl. shared fixtures — browse/ dpad/ pairing/ playback/ net/ joint/ wire-contract tests over MockWebServer + runTest) via ANDROID_HOME="$HOME/Library/Android/sdk" android/gradlew -p android testDebugUnitTest (305 tests green at the closeout); APK builds via android/gradlew -p android assembleRelease -PversionName=… -PversionCode=… → android/build/outputs/apk/release/, staged copies in android/apk/ (gitignored) — the D4 filename law mellifera-tv-<version>.apk and the D6 signing law (release signed ONLY from gitignored android/keystore.properties; assembleRelease without it FAILS LOUDLY); module-local .gitignore covers .gradle/, build/, keystore.properties, local.properties
```

Dependency direction points **down only**: `web → api → scan → enrich → {module, plugin} → store` (web-ui Phase 1: `internal/web` composes `internal/api`; api does not import web). Phase B1: scan no longer calls enrich inline — after persisting items `pending` it hands the library to the `enrich.Queue` via `Deps.Notify` (wired in `cmd/mellifera`); enrich still never imports scan. The worker pool is a process-lifetime component (started before serving, stopped on shutdown). `proto/` and `pkg/sdk` are shared leaves. No cycles (ai-arch §4). web-ui Phase 2a adds ZERO Go import edges — the SPA in `web/` is a same-origin HTTP client of `/api/v1/*` (Bearer header; no CORS), not an importer. packaged-playback keeps the shape: `internal/orchestrator` imports only stdlib (`time`) — snapshots in, decisions out, executed by the `cmd/mellifera` janitor registry (artwork — the `streams` task over `playback.go`'s `newSweep` closure); `internal/stream` is mounted by `internal/web` (`Options.Media`) and reached from enrich ONLY through the `Deps.PackItem` func seam — enrich never imports stream (D-10); playback-capability-gate adds the return leg over the same pattern — the `Deps.AfterPackPersist` func seam (wired in `cmd/mellifera` to `stream.Service.EvictSuperseded`) runs publish-replacement eviction AFTER the success doc write ([fix-reheal-eviction] that return leg is RETIRED — the `AfterPackPersist` seam and `EvictSuperseded` were deleted 2026-11-01; enrich reaches stream through `Deps.PackItem` alone), and the new leaf `internal/refusal` is shared by api + enrich + the cmd shell so the gate's refusals keep one token vocabulary. element-pages adds no import edges at all: api reads module config through the `Deps.ModulePresentation`/`PluginCapabilities` closures (INV2/INV4), and the SPA consumes existing endpoints. artwork adds one store-adjacent leaf edge — `api → art → store` (art never imports enrich/plugin/module; upstream URLs and pacing stay at the composition root). recommendation-sorting adds one PURE leaf — `internal/recs` (stdlib + `golang.org/x/text/cases` only, imports nothing from mellifera) — imported by api (`recs_ordering.go` composes the served order) and cmd (`watch_detect.go`/`recs_janitor.go` drive the ledger + the learning pass); store, scan, and enrich never import it (enrich contributes only the `ResolveGenres` helper, called by the cmd janitor). browse-scale adds two more leaves: `internal/naming` — `api → naming → store` only, the composer importing no enrich symbol (its walk bindings arrive gate-resolved upstream); and `internal/browse` — a pure leaf importing NOTHING from mellifera (store/naming access arrives as cmd-built `Deps` closures); api never imports browse — the three read routes consume the cmd-built `Deps.BrowseSearch`/`LibraryFacets`/`FacetIDs` closures, the INV2 seam pattern. tmdb-enrichment adds one more shared leaf — `internal/sourcestate` — the stdlib-only source-state sentinel leaf (imports NOTHING internal; the pkg/sdk shared-contract precedent) imported by enrich (the producer sentinels), api (the classification — its ONE new internal import; INV2 unchanged in law: api imports no enrich/plugin/module package), and cmd (the closure translations at the `%w` seam). watch-scan adds one more pure leaf — `internal/watch` (stdlib + fsnotify only, imports nothing from mellifera) — wired by cmd alone: the watcher launches beside the janitor registry, and BOTH `scan.Run` trigger closures (the api scan handler + the watcher's `Deps.Scan`) route through the ONE `scanFlight` single-flight keyed per library; api, scan, and store never import it. android-tv-client adds ZERO import edges and ZERO Go changes of any kind — the TV app in `android/` is a second same-shape HTTP client beside the SPA (Retrofit over OkHttp against `/api/v1/*`, the token-gated `/media` surface, and the versioned `/apk` drop), coupled to the server by the wire contract alone.

## Entry points

| Binary | Path | Role |
|---|---|---|
| Server | `cmd/mellifera/main.go` | Flat constructor wiring (no DI, no reflect). Reads config, opens store, loads **all eight** plugin subprocesses (base-scanner + serial-scanner + tv-parser + image-enricher + serial-parser + frame-grabber + shikimori + tmdb, each fail-fast with a `MELLIFERA_<PLUGIN>` path override, default `bin/`), constructs `enrich.Deps`, constructs + starts the async `enrich.Queue` (before serving) and wires `scan.Deps.Notify` → `queue.Notify` (process ctx); stops pool → plugins → store on shutdown. Reads `MELLIFERA_ENRICH_*` knobs (and `MELLIFERA_IMAGE_ENRICHER` — Phase B2). **web-ui Phase 1:** composes `web.Handler(api.New(deps), opts)` as the sole top-level handler; builds the `Deps.Status` closure over `mgr.Status` + `enrichQueue.Stats` (INV2 seam); reads `MELLIFERA_WEB_DEV`. **[tmdb-enrichment]** builds the RequiredSecrets / RequiredSecretsStatus / SetModuleBindingOptions / IdentifyItem / unconfigured-translation seams over the registry + manager + queue. |
| Scanner plugin | `plugins/base-scanner/main.go` | Separate subprocess binary using `pkg/sdk.Serve(...)`. **Media-type-agnostic** (Phase A): walks configured library root, runs `ffprobe` via arg slice, emits ONLY base fields (`relative_path`/`extension` + the verbatim ffprobe blob). TV parsing no longer lives here (extracted to tv-parser). Path-traversal guard (`withinRoot`) on every discovered path. |
| Metadata-source plugin | `plugins/tv-parser/main.go` | Phase A. Separate subprocess binary; the first `metadata_source` capability plugin. Houses `parseTV` (moved verbatim from base-scanner) and serves `metadata.v1.MetadataSource` (Match→BuildRequest→Convert→Merge) on one shared gRPC server via `pkg/sdk.Serve`. |
| Metadata-source plugin (image) | `plugins/image-enricher/main.go` | Phase B2. Separate subprocess binary; the second `metadata_source` capability plugin. A structural mirror of tv-parser (only the capability body differs: EXIF extraction via the system `exiftool` binary — `os/exec` arg-slice, never a shell — vs filename parse). `Match` applies for `module_type=="image"` or an image extension; `Convert` runs exiftool on `absolute_path` (carried by `Match`); `Merge` writes `sources["image-enricher"]` only. A missing/failing exiftool is a per-source SOFT-FAIL. |
| Metadata-source plugin (tmdb) | `plugins/tmdb/main.go` | tmdb-enrichment. Separate subprocess binary; the EXTERNAL network `metadata_source` (films in tv libraries + serials via the serial module's priority-4 binding, both SERVER-mode). A structural mirror of shikimori. Stateless between RPCs: Match dispatches on document shape, BuildRequest keys the api key ONLY as a `server:api_key` redacted ref (the core resolves it from the binding's store-backed options and substitutes at the executor — the value never enters this process), Convert composes the RU-first `sources.tmdb` namespace with cast + per-episode contributions; `MELLIFERA_TMDB_UPSTREAM` overridable (the test stub point). |
| Web SPA | `web/src/main.tsx` | web-ui Phase 2a. NOT a separate process — the React root (`StrictMode` > `QueryClientProvider` > `BrowserRouter`); Vite builds it into the committed `internal/web/dist/`, which `internal/web` embeds into the single Go binary. Dev iteration runs `npm run dev` (Vite proxies `/api`, `/openapi.*`, `/docs` to `:8080`). |
| TV client app | `android/src/main/java/tv/mellifera/MainActivity.kt` | android-tv-client. A SEPARATE process and toolchain — the single-activity Compose app (`singleTask`, LAUNCHER + LEANBACK_LAUNCHER; touchscreen/leanback features optional) that wires `AppViewModel` (SessionStore over SharedPreferences, the `Media3Controller` playback seam, the diag tracer) and sets the XML dark theme as the composition root. Builds via `android/gradlew -p android assembleRelease -PversionName=… -PversionCode=…` (JDK 17 + Android SDK; release requires gitignored `android/keystore.properties` — D6); JVM tests via `testDebugUnitTest`. Consumes the same served API as the SPA — pairing, `/home`, `/media` playback, `/apk` delivery. |

## Conventions snapshot (enforced by `.claude/skills/mellifera-build/` + `.golangci.yml`)

- **≤8 exported symbols per package** (12 hard fail) — `scripts/check.sh` counts; ai-arch §5.
- **`doc.go` per package** — the entire public API in one file (contract-first).
- **Pure core, thin shell** — logic = pure functions; I/O only at `store/plugin/stream/api/janitor` edges.
- **`api/` is pure delegation** — a handler does exactly three things: parse request → call ONE domain function → write response. No branching, no orchestration (ai-arch §3).
- **No DI framework, no `reflect`** — depguard denies both in `.golangci.yml`.
- **Flat `main.go`** — the entire app graph readable in one file.
- **Data-type boundaries, not interfaces** — structs cross packages; interfaces ONLY at the plugin seam with ≥2 implementations.
- **No shared mutable types across packages** — cross-package data crosses a struct conversion.
- **Table-driven test for every exported symbol** — tests are the spec AND the acceptance gate.
- **Parameterized SQL only** — no string-built queries (golang-security skill).
- **Apache-2.0 license headers** on every `.go` file (D12, Q18).
- **Precision over collapse** — per-source values namespaced and preserved exactly (design principle 4).
- **Deprecate, don't delete** — reserved fields, additive changes, deprecation markers (design principle 6).
- **Russian-language data is first-class** — no English-only assumptions (arch §1.2).

Complexity budget (`.golangci.yml` + `check.sh`):

| Metric | Warn | Fail |
|---|---|---|
| Exported symbols / package | >8 | >12 |
| Outgoing intra-core deps / package | >4 | >6 |
| File length | >300 lines | >500 |
| Function cognitive complexity | >10 | >15 (`gocognit`, `gocyclo`) |
| Function length (funlen) | — | 60 lines / 40 statements |
| Line length (lll) | — | 120 |
| Duplicate code (dupl) | — | threshold 100 |
| Exported symbol without table test | — | any |

A failed check means **redesign**, not relax (skill: "a fail means redesign").

## Key architectural decisions (immutable — D1–D20)

All DECIDED or DEFAULTED in `docs/open-questions.md`; none OPEN. Load-bearing for the planner:

- **D1** gRPC (not net/rpc) for plugin transport.
- **D2** Dynamic JSON documents, no typed DTOs.
- **D3** Namespaced per-source document + recomputable view.
- **D11 / Q20** Single-file delivery via `go:embed` + first-run extraction (D10 sibling-files superseded). First-run *extraction* itself is **deferred** for scan-library — the feature loads base-scanner from a filesystem path (dev mode).
- **D12** Apache-2.0 (core + SDK + bundled plugins); DCO, no CLA.
- **D15 / Q2** Proto-first thin SDK now; full SDK before Phase 2.
- **D18 / Q15** Auth: single admin token for MVP; `Principal` abstraction grounds Phase 2 multi-user.
- **D20** Playback progress & resume: `playback_progress` table + `GET /items/{id}/resume` + `POST /items/{id}/progress`.

Q1–Q28 carry reversible defaults with named revisit triggers (see `docs/open-questions.md`). Risk register R1–R14 lives there too.

## What exists now (`scan-library` + `plugin-pipeline` Phase A + `async-enrichment` Phase B1 + `image-enrichment` Phase B2 + `web-ui` Phase 1 + `web-ui` Phase 2a + `serials-library` + `web-ui-phase-3` + `media-preview` + `packaged-playback` + `element-pages` + `serial-watch-flow` + `video-item-pages` + `fix-episode-playback` + `serial` + `display-naming` + `artwork` + `watch-flow-polish` + `tv-mode` + `recommendation-sorting` + `watched-states` + `collections-ux` + `watched-toggle-label` + `watched-signal-refinement` + `browse-scale` + `tombstone-lifecycle` + `tmdb-enrichment` + `plugin-options-ui` + `watch-scan` + `android-tv-client`)

The foundational slice plus the additive Phase A, B1, B2, web-ui Phase 1/2a/2b+2c,
serials-library, web-ui-phase-3, media-preview, packaged-playback, and
element-pages layers are implemented (all committed on `main`), plus the
2026-10-11/12 hardening layers serial-watch-flow, video-item-pages,
fix-episode-playback, and serial, the 2026-10-13 layers shikimori-enrichment,
continue-nextup-media, and fix-truncated-scan-sweep, and display-naming
(2026-10-14), and artwork (2026-10-24), and watch-flow-polish
(2026-10-26), and density-contract (2026-10-26), and tv-mode (2026-11-02), and
recommendation-sorting and watched-states (2026-11-03), and collections-ux
and watched-toggle-label (2026-11-04), and watched-signal-refinement
(2026-11-05), and l6-accounts-access (2026-11-05 — its access/identity
packages are tree-documented below; the accounts route/table inventory is
summarized at tree level, not itemized), and browse-scale (2026-11-08),
and tombstone-lifecycle (2026-11-09), and tmdb-enrichment (2026-11-10), and
plugin-options-ui (2026-11-10 — deltas merged into `web-ui`, no new living spec), and watch-scan (2026-11-11 — living spec `watch-scan`), and android-tv-layout-parity (2026-11-17 — the NEW living spec `android-tv-client`, the Android TV client app under `android/`; ZERO Go-side changes) — 28
living specs under `openspec/specs/`, and the per-change gate records in
`openspec/changes/archive/` (latest: `2026-11-17-android-tv-layout-parity`). All
verification gates are green at the merge
point: `make build && make check && make test` node-free PASS,
`cd web && npm test` Vitest (714 cases / 53 files — pinned at the 2026-11-10 plugin-options-ui closeout) + `tsc --noEmit` clean (eslint carries 4 pre-existing no-unused-vars errors in `Sources.test.tsx` — present on both parent lineages, flagged at the integration), and the TV app's JVM suite (`ANDROID_HOME="$HOME/Library/Android/sdk" android/gradlew -p android testDebugUnitTest`) green at 305 tests / 0 failures (2026-11-26 tv-style-parity closeout), and every
archived change's probe set re-runs exit 0 (the `swag init` step of
`make web-build` was fixed in media-preview: `-d internal/api -g doc.go`
reproduces the committed `openapi.{json,yaml}` byte-identically).

- `go.mod` (`github.com/mellifera/mellifera`, Go 1.25.0). **Unchanged** across Phase A/B1/B2/2a (additive). web-ui Phase 1 adds the first new Go runtime dep — `github.com/swaggo/http-swagger v1.3.4` (+ transitives) for the Swagger UI at `/docs/`; NOTICE-documented. `swag`/`swagfmt` stay dev/CI CLIs (not in `go.mod` as runtime). Phase 2a and every layer through display-naming add ZERO Go deps (the React toolchain lives in `web/package.json`, dev-only); artwork (2026-10-24) breaks the streak with the first NEW Go runtime deps since web-ui Phase 1 — `golang.org/x/sync` (singleflight fetch collapse) + `golang.org/x/image` (WebP decode-only), both `internal/art`-scoped. watch-flow-polish (2026-10-26) is back to zero. recommendation-sorting (2026-11-03) promotes `golang.org/x/text` from indirect to DIRECT (`internal/recs`'s tag normalization — trim + Unicode casefold via `x/text/cases`). browse-scale (2026-11-08) is back to zero — no `go.mod` change. tmdb-enrichment (2026-11-10) stays at zero — the tmdb plugin rides the existing go-plugin/grpc stack. android-tv-layout-parity (2026-11-17) stays at zero — the TV app's dependency set lives in `android/build.gradle.kts` (Gradle/Maven), outside `go.mod` entirely.
- Source under `mellifera/`: `cmd/`, `internal/{access,api,art,browse,enrich,identity,itest,module,naming,orchestrator,pairing,pack,plugin,recs,refusal,relay,scan,sourcestate,store,stream,web}/` (the tree below details the layers through tmdb-enrichment — the `relay`/`pairing`/`pack` packages from client-relayed-fetch and device-pairing are realized but not yet tree-documented; the accounts lineage's `access`/`identity` gained their tree entries with the 2026-11-09 docs pass), `pkg/sdk/`, `plugins/{base-scanner,tv-parser,image-enricher,serial-scanner,serial-parser,frame-grabber,shikimori,tmdb}/`, compiled `proto/mellifera/*/v1/*.pb.go` (**proto tree unchanged** — serials-library added ZERO new protos), the `web/` React SPA, and the `android/` TV client app (Kotlin/Compose — tree-documented below).
- `mellifera` binary (server) + 8 plugin binaries via `make build` / `make build-plugin` (`base-scanner`, `serial-scanner`, `tv-parser`, `image-enricher`, `serial-parser`, `frame-grabber`, `shikimori`, `tmdb`). The server serves the embedded React SPA plus the token-gated `/media` playback surface.
- `internal/itest/` — the black-box integration + QA suite, 52 files + `testdata/` in package `itest` (moved off the repo root into Go-idiomatic layout; unit tests stay beside the code they test): `integration_test.go` (scan-library) + `integration_async_test.go` (Phase B1 AC-1 async golden) + `integration_image_test.go` (Phase B2 AC-1 async image golden) + `integration_web_test.go` (web-ui keystone) + `integration_web_items_test.go` (2a items contract) + `integration_media_test.go` (media-preview media E2E) + serial E2E (`qa_serial_e2e_test.go`) + packaged-playback joint tests (`qa_playback_harness_test.go`, `qa_playback_roundtrip_test.go`, `qa_streams_joint_test.go`) + [element-pages] `element_hermetic_e2e_test.go` + `element_parsers_test.go` (hermetic attach→drain→namespace E2E over the `testdata/element-parser` fixture plugin) + [serial-watch-flow] `qa_serial_watch_flow_test.go` + [video-item-pages] `qa_video_item_pages_test.go` + [fix-episode-playback] `qa_broken_build_sweep_test.go` (the healing-sweep E2E) + [display-naming] `qa_display_naming_joint_test.go` (the store→api→module naming joints over the real server+plugin surface) + [collections-ux] `qa_item_state_joint_test.go` (the route→ledger→boot-backfill roundtrip) + [tombstone-lifecycle] `qa_tombstone_adoption_joint_test.go` (the sweep→tombstone→rescan→adoption joint) + [tmdb-enrichment] `tmdb_joint_test.go` (the five-leg tmdb joint over the stub upstream) + `qa_*_test.go` (independent acceptance + regression for all slices) + `web/src/**/*.test.{ts,tsx}` (Vitest — Phase 2a+) + `android/src/test/**/*.kt` (the TV app's JVM-only JUnit4 suite — MockWebServer wire-contract joints + pure reduce/law tests; run via `android/gradlew -p android testDebugUnitTest`).
- Inputs, still read-only: `docs/{architecture,ai-architecture,prior-art,open-questions}.md`, `.claude/skills/mellifera-build/`, `.golangci.yml`.

### Phase A additions (additive — `plugin-pipeline`)

Phase A realizes the metadata-side pipeline WITHOUT touching the scan-library
wire contract (AC-3: zero proto edits; `scanner.v1`/`plugin.v1`/`sdk.Scanner`/`sdk.Serve`
byte-identical; base-scanner launch path byte-identical). Key additions:

- **`internal/enrich` (3 symbols: `Enrich`, `Deps`, `Result`).** The metadata-side analog of `internal/scan`. An inline, serial orchestrator that, per configured `metadata_source`, runs the 4-RPC chain **Match→BuildRequest→Convert→Merge** over `metadata.v1.MetadataSource` (RPCs stubbed fetch; `AuthContext` empty — Phase B). Owns a pure `nextState` transition function (every legal + illegal transition encoded + unit-tested) that advances the `items.status` lifecycle, and authoritative per-field `_provenance` + recomputable `_view` assembly. Plugin sees only an empty document and writes its `sources.<id>` namespace (namespace isolation enforced — a foreign write is rejected+reverted; arch §3.2 L2, §3.3).
- **`plugins/tv-parser` (subprocess; no exported symbols).** The first `metadata_source` plugin. `parseTV`/`cleanTitle`/`parentDir`/`atoi` + 4 regexes moved **verbatim** from `plugins/base-scanner/tvparse.go`; base-scanner Identify now stamps only base fields (media-type-agnostic). Serves `metadata.v1.MetadataSource` on one shared gRPC server via `sdk.Serve` + `sdk.MetadataSourcePlugin`.
- **`pkg/sdk` (5→7: `MetadataSource` interface + `MetadataSourcePlugin` dispense).** The capability-2 adapter, mirroring `Scanner`/`ScannerPlugin`.
- **`internal/plugin` (9→10 WARN: `Manager.MetadataSource(pluginID, capabilityID)` accessor).** Plugin launch is now **capability-driven** — the client-plugin set is built from each plugin's declared `[]sdk.Capability` (base-scanner's set is byte-identical to scan-library's hardcoded set; AC-3 preserved).
- **`internal/module` (6→7: `MetadataSourceBinding` + `Module.MetadataSources[]`).** The `metadata_sources` enrichment chain is modeled in config order; the `tv` module seeds `tv-parser` (priority 1).
- **`internal/store` (stays 11; `items.status` is a column, not symbols).** New indexed `status` column (default `"new"`); `QueryItems` gained an additive `status` filter param (`""` ⇒ all statuses); `Item.Status` field.
- **`internal/scan` (stays 3: `Run`/`Deps`/`Result`).** New `Deps.Enrich enrich.Deps` field — scan calls enrich **between Identify and PutItem** (an exported field, not a 4th symbol).
- **`internal/api` (stays 3).** Additive `itemDTO.Status` (`json:"status"`) response field + optional `?status=` query filter.
- **`cmd/mellifera`.** Loads tv-parser alongside base-scanner and constructs `enrich.Deps` (env `MELLIFERA_TV_PARSER`, default `bin/tv-parser`).

### Phase B1 additions (additive — `async-enrichment`)

Phase B1 realizes the async enrichment substrate (architecture §4.4) WITHOUT
touching the plugin contract, the API surface, or the `scan.Result` shape (AC-3:
proto/SDK/plugins/API diff empty vs `6507277`; `func Enrich(` preserved). Key
additions:

- **`internal/enrich` (3→7: + `Queue`, `QueueConfig`, `Stats`, `NewQueue`).** The async derived-queue dispatcher (arch §4.4). `Queue` derives pending `(item, plugin)` work from `items` + the document `sources` namespaces + the `enrichment_failures` ledger (no queue/claim/lease table — INV-derived-not-stored), feeds a bounded channel (`Workers*4`), and a worker pool drains it under per-item in-memory leases (serialize-within-item, parallelize-across-items). Per-source in-memory retry/backoff (`retry.go`); terminal failure writes a ledger row + cooldown (loop-safety), a later success clears it (reset-on-success). New files: `queue.go`, `worker.go`, `lease.go`, `retry.go`. `Enrich` (sync per-item chain) is preserved (deprecate-don't-delete, AC-3); the worker shares its helpers (`runSource`/`nextState`/`applyContribution`/`appendStage`) but does not call `Enrich` directly.
- **`internal/store` (4→5 top-level: + `FailureRow`).** New `ledger.go` with `FailureRow` + `RecordFailure`/`ClearFailure`/`ListFailures` (the `enrichment_failures` ledger escape hatch — no DDL; the table existed from Phase A). New pool-wide **5s `busy_timeout`** PRAGMA in `Open`'s DSN (`withBusyTimeout`) — the root-cause fix for pooled-connection write-lock errors under the async pool. (The methods are excluded from the ≤8 budget by `check.sh`; the Phase-A "11" narrative counted them.)
- **`internal/scan` (stays 3).** Drops inline enrich: persists each item `pending` and, once the scanner stream drains, calls `Notify(ctx, libraryID)` once (new `Deps.Notify` func field, nil-safe). A re-scan whose base identity (`parsed`+`ffprobe`) changed → `stale`; an unchanged re-scan preserves the prior status (a `ready` item is not regressed). `scan.Result` shape is unchanged — only timing (scan returns before enrichment drains).
- **`internal/api` (stays 3).** Unchanged surface; `?status=` now meaningfully filters the new `pending`/`ready`/`stale` states (passes any value through; empty = all).
- **`cmd/mellifera`.** Constructs `enrich.NewQueue`, `Start`s it before the server serves (so the first scan's `Notify` lands in a running pool), wires `scan.Deps.Notify` → `queue.Notify` over the **process** ctx (not the per-request ctx), and `Stop`s on shutdown (HTTP → pool → plugins → store). Reads `MELLIFERA_ENRICH_*` knobs (defaults: workers 4, max-attempts 3, lease-TTL 60s, backoff 2s, exhausted-cool 7d, no-data-cool 30d, cool-cap 365d).
- **`integration_async_test.go`.** The B1 AC-1 async golden: scan → items `pending` → bounded poll until the async drain settles TV items to `ready` (tv-parser namespace + tmdb attempted-but-unavailable ⇒ `allSourcesTerminal` ⇒ settled), Cyrillic preserved, `?status=ready` filter asserted.

**D-Q1 (load-bearing deviation):** a source is queueable iff `AuthMode != "CLIENT"` (not the §4.4-literal `== SERVER`). The seeded `tv` module reflects this: `tv-parser` (empty `auth_mode`, queued), `tmdb` (`SERVER`, queued but unloaded in B1 → runs-but-unavailable ⇒ terminal-at-settle), `kinopoisk` (`CLIENT`, excluded from the background queue — Mode-B-only).

#### Lifecycle + document schema (V5 hybrid)

Every persisted `Item` carries an indexed `status` in `{new, pending, parsed, enriched, failed, deleted, ready, stale}`
(core-managed like `file_id`; media-type-agnostic pipeline-stage names — arch §0 #1 holds). The
orchestrator advances `new→pending→parsed→pending→enriched` on success, `→failed` on hard error
(`→pending` on retry), `→deleted` on soft-delete; `enriched` requires ≥1 source succeeded ∧ 0 failed
(a partial run stays at the furthest-valid state). **Phase B1** adds `enriched --settled--> ready`
(all queueable sources terminal: done, in-ledger-cooldown, or ran-but-produced-no-work) and the re-scan
transitions `* --stale--> stale`, `stale --rehydrate--> pending`; `failed --retry--> pending` is now
exercised by the queue (defined-but-unused in Phase A). The `document` gains (arch §3.1):
`sources.<plugin_id>` (lossless per-source namespace), `_provenance.<field_path>` (per-field source
audit), `_view.<field>` (recomputable view; Phase-A last-writer), and `_stages[]` (per-stage progress,
`stage:"metadata_source"`). **Full state machine, status meanings, and provenance-reading** ->
[`docs/api-reference.md`](api-reference.md) §4–§5; **async queue, env knobs, and the
non-blocking-scan runbook** -> [`docs/operator-runbook.md`](operator-runbook.md) §5;
behavioral requirements: `openspec/specs/{plugin-pipeline,async-enrichment}/spec.md`.

### Phase B2 additions (additive — `image-enrichment`)

Phase B2 lands the image media type + EXIF enrichment WITHOUT touching the plugin
contract, the API surface, the B1 queue, or `scan.Result` (AC-3: `proto/`/
`internal/api/`/`internal/enrich/`/`pkg/sdk/`/`go.mod` diff empty vs `e2a7562`). Key
additions:

- **`plugins/image-enricher` (subprocess; 0 exported symbols).** The second `metadata_source` plugin — a structural mirror of `plugins/tv-parser` (only the capability body differs). `Convert` reads EXIF by invoking the **system `exiftool`** binary via `os/exec` arg-slice (`-j -n <selected tags> <absPath>`, never a shell — mirrors `ffprobe.go`); maps `{ImageWidth→width, ImageHeight→height, FileType→format, Make→make, Model→model, DateTimeOriginal→date_taken, Orientation→orientation, GPSLatitude→gps_lat, GPSLongitude→gps_lon}`. `Match` applies for `module_type=="image"` or an image extension and carries `absolute_path`; `Merge` writes `sources["image-enricher"]` only. Every exiftool failure is a per-source SOFT-FAIL → empty namespace → B1 `no_data` → settle (AC-6). **NO new Go dep** — `exiftool` is a runtime dep (see the operator runbook).
- **`plugins/base-scanner` (+`image.go`).** Module-type-**gated** discovery (not a union): `walk` selects `imageMime` (jpg/jpeg/png/webp/heic/heif) only when `module_type=="image"`, else the video `mediaMime` (a union filter would discover TV cover-art jpgs — R-I4). `probeImage` decodes jpeg/png dims via stdlib `image.DecodeConfig`; webp/heic/heif/RAW base-info soft-fails (no stdlib decoder — exiftool supplies their data at enrichment). ffprobe is NEVER invoked for images.
- **`internal/scan` (stays 3).** `assembleBaseDoc` stamps `absolute_path = filepath.Join(root, rel)` into `doc["parsed"]` for EVERY item (media-type-agnostic — INV2; no `module_type` branch). This is the only file-location channel into the enricher chain (the B1 chain passes an empty Merge doc). Additive — tv-parser ignores it (TV goldens pass).
- **`internal/module` (stays 7).** Second idempotent seed: an `image` module config row binding base-scanner + image-enricher (priority 1, local/no `auth_mode`, no `filename_format`). `imageConfigJSON` is an unexported const → no new exported symbol.
- **`cmd/mellifera`.** Loads + starts + stops the image-enricher subprocess (3rd plugin), started before the server serves (INV-start-before-serve). `config.imageEnricherPath = envOr("MELLIFERA_IMAGE_ENRICHER", "bin/image-enricher")`. No new import.
- **`Makefile`.** `build-plugin` now builds 3 binaries (base-scanner, tv-parser, image-enricher); a runtime-deps comment documents ffmpeg/ffprobe + exiftool.
- **`integration_image_test.go`.** The B2 AC-1 golden: real server + 3 plugin subprocesses + REAL exiftool over stdlib-encoded image fixtures (jpeg/png + exiftool-stamped EXIF + ffmpeg webp + sips heic); scan non-blocking → items `pending` → bounded poll until settled `ready`; `sources."image-enricher"` carries real EXIF + `_provenance`/`_view`/`_stages`; soft-fail + Cyrillic + HEIC + stray-`.mkv`-gated-out asserted.

**Image lifecycle = the B1 lifecycle, unchanged.** Image items consume the SAME async queue as TV: scan persists each item `pending` (non-blocking) → the worker pool drains `(item, image-enricher)` → `enriched --settled--> ready`. EXIF provenance, soft-fail, and runtime-dep posture: **[`docs/operator-runbook.md`](operator-runbook.md)** §1/§4/§5; behavior: `openspec/specs/image-enrichment/spec.md`.

### web-ui Phase 1 additions (additive — `web-ui`)

web-ui Phase 1 lands the Go-side UI foundation WITHOUT touching the plugin contract,
the enrich queue, `scan.Result`, or proto/sdk (additive: `proto/`/`pkg/sdk`/
`internal/{scan,enrich,plugin,module}` byte-identical vs `58a1130`). Key additions:

- **`internal/web` (NEW; 2 symbols: `Handler`, `Options`).** The embedding + composition layer. `Handler(apiHandler, Options)` builds one chi router mounting `/api/*` → the passed-in api handler (nil-safe — tests serve SPA/swagger alone), `/openapi.{yaml,json}` → the embedded committed spec bytes, `/docs/*` → Swagger UI (`github.com/swaggo/http-swagger`), and `/` + `/assets/*` + SPA-fallback → the embedded SPA (`//go:embed all:dist` — the first real `go:embed` in the codebase). `/assets/*` (hashed filenames) → `Cache-Control: public, max-age=31536000, immutable`; `index.html` → `no-cache`; broken hashed assets 404 (fail fast). `Options.DevMode` collapses both to `no-cache` (for the Vite dev proxy). The public surface is intentionally unauthenticated; `/api/v1/*` carries its own role-gating. Owns NO domain logic — does not import plugin/enrich/module/scan/store.
- **`internal/api` (3→7: +`Role`, +`AdminStatus`, +`PluginHealth`, +`EnrichStats`).** Role-aware auth arrives as a TYPE not a bool: `Role` (`RoleAdmin` minted, `RoleClient` gated — the Phase-2 swap point), `Principal{Role}` with `IsAdmin()`, and two `requireRole` route groups (browse = admin+client read-only; admin = admin-only mutating + liveness). Handlers never fork on `Role` — the group is the only authZ gate (arch §11.5). 3 additive GETs ship (`/libraries`, `/items/{id}`, `/admin/status`); `/admin/status` reads a `Deps.Status` closure (built in `cmd/mellifera` over `mgr.Status`+`enrichQueue.Stats`) — the INV2 anti-corruption seam that keeps api free of plugin/enrich imports (mirrors `Deps.Scan`). `AdminStatus`/`PluginHealth`/`EnrichStats` are the exported seam-input wire types (INV4). swag annotations on all 6 handlers (comment-only metadata; INV1 preserved). `IsAdmin()` is a method → excluded from the `check.sh` count; 7 ≤ 8 green.
- **`internal/store` (stays 5; +`ListLibraries` method).** `ListLibraries(ctx) ([]Library, error)` — parameterized SQL (`?`-bound, `ORDER BY id ASC`); a method, excluded from the symbol budget.
- **`cmd/mellifera`.** Composes `web.Handler(api.New(deps), web.Options{DevMode: cfg.webDev})` as the SOLE top-level `http.Handler` (no second `http.Server`). Builds the `Deps.Status` closure (iterates the canonical `pluginIDs` set, maps `plugin.Health`→`api.PluginHealth` RFC3339-at-the-edge, reads `enrichQueue.Stats()`→`api.EnrichStats`; best-effort — a per-plugin error omits one entry, does not fail the snapshot). Reads `MELLIFERA_WEB_DEV` (`envBool`, default `false`). **artwork:** builds `art.NewService` over the blob root `<dataDir>/art` and runs the `cmd/mellifera/janitor.go` registry — a boot-run of every enabled task before serving, then one ticker goroutine per task: `streams` (the packaged-playback sweep, fixed 60 s) and `art` (`MELLIFERA_ART_INTERVAL`, default 6 h, `0` = off).
- **`Makefile`.** New `web-build` target — DEV/CI-only (`swag init -g internal/api/doc.go -o internal/web/api -ot json,yaml`; a commented Phase-2 `npm ci && npm run build`). NOT a prerequisite of `build`/`check`/`lint`/`test` (INV-node-free-gate).
- **`NOTICE`.** Records the bundled Swagger UI (Apache-2.0) served via `github.com/swaggo/http-swagger` + the code-generated OpenAPI spec.
- **`integration_web_test.go` + `qa_*_test.go`.** AC-1..AC-7 keystone (roles, swagger, list, item, admin-status, embed/delivery, build-gate node-free) + independent QA (browse-group default-deny, DTO-accuracy drift catcher, INV4 library wire key-set, empty-name asset guard, AC-7 node-free dry-run). Health-check P0/P1: 0; the two P2 cleanups (dead `Principal.Admin()` removed; byte-identical `libraryResponse`/`libraryDTO` collapsed) and two P3 doc-reconciliation notes (A-01/A-02) are recorded in the feature's review records (git history).

**Build-gate story (AC-7).** The Go gate (`make build`/`check`/`lint`/`test`) NEVER invokes `node`/`npm`/`swag` — it embeds COMMITTED artifacts (`internal/web/dist/*` — placeholder at Phase-1 time, real Vite build since 2a; `internal/web/api/openapi.{json,yaml}`). `make web-build` is the only node/swag-touching target (dev/CI). **Public-surface widens (R-2):** `/`, `/assets/*`, `/openapi.*`, `/docs` are now unauthenticated (static only — no data); all data stays behind role-gated `/api/v1/*`. Build-gate + R-2 posture + env knobs: **[`docs/operator-runbook.md`](operator-runbook.md)**.

### web-ui Phase 2a additions (additive — `web-ui-phase-2`)

Phase 2a lands the React app (scaffold + auth + admin library-management) WITHOUT
touching the Go side: `internal/api` (7 symbols), `internal/web` (2 symbols),
`cmd/mellifera`, `pkg/sdk/`, `proto/`, `plugins/`, and `go.mod` are byte-identical
vs `47f276e`; ZERO new API endpoints (the SPA consumes the 4 pre-existing routes:
`GET/POST /api/v1/libraries`, `POST /api/v1/libraries/{id}/scan`,
`GET /api/v1/admin/status`). Scoped by right-sizing: 2b (browse + item detail +
metadata rendering) + 2c (polish) are outlined for separate plans. Key additions:

- **`web/` (NEW npm project; node/npm dev-only).** Vite 5 + React 18 + TypeScript (strict) + `react-router-dom` v6 + TanStack Query v5 + Tailwind CSS v3. `vite.config.ts` sets `build.outDir = ../internal/web/dist` (the `//go:embed all:dist` target at `internal/web/web.go:20`), `emptyOutDir`, an `@/*` alias, and a dev proxy (`/api`, `/openapi.{yaml,json}`, `/docs` → `:8080`). `/web/dist/` and `node_modules/` are gitignored — the build output is committed at `internal/web/dist/`.
- **Auth layer (`web/src/lib/auth.ts` + `web/src/components/RequireAuth.tsx`).** Token-entry model (no Go login endpoint exists): `localStorage` under the fixed key `mellifera.token` (`useToken`/`getToken`/`setToken`/`clearToken`, try/catch-wrapped); `<RequireAuth>` is a presence-only guard (no format/claim validation — Go enforces authZ) that redirects to `/login` carrying `state.from`. XSS-in-localStorage is accepted for the 127.0.0.1-bound personal server (arch §11.5; revisit at D18).
- **API client (`web/src/lib/api.ts`).** DTO interfaces mirroring `internal/api/handlers.go` verbatim (`CreateLibraryRequest`, `LibraryDTO`, `LibrariesResponse`, `ScanResponse`, `PluginHealth`, `EnrichStats`, `AdminStatus`); `ApiError` (status/code/retryable); generic `apiRequest<T>` fetch wrapper — `Bearer` header whenever a token is present, `Accept: json`, JSON body stringify; 2xx → lossless `JSON.parse` (no rounding); 401 → `clearToken` + redirect to `/login`; non-2xx canonical-body → `ApiError`. `ENDPOINTS` lists ONLY the 4 pre-existing routes (AC-7).
- **Query hooks + provider root (`web/src/lib/queries.ts` + `main.tsx`).** `queryClient` singleton (mutations `retry: 0`), `useLibraries`, `useCreateLibrary` (invalidates `['libraries']` on success), `useScanLibrary` (no list invalidation — a scan does not change the row), `useAdminStatus` (`refetchInterval: 5000`). `main.tsx` = `StrictMode` > `QueryClientProvider` > `BrowserRouter`.
- **Admin panel pages.** `Login.tsx` (token-entry form, inline validation, already-authed → redirect); `admin/Admin.tsx` (shell + nav); `admin/Libraries.tsx` (list + add-library form with the NFS-mount note + per-row **Scan** button with inline `ScanResponse` and per-row error keyed by library, disabled while pending); `admin/Status.tsx` (plugin-health table + enrich-stats grid on a 5s poll; 503 → "Status unavailable"). Routing in `App.tsx`: `/login` public, `/admin/*` behind `<RequireAuth>`, `/` → `/admin` (becomes `/browse` in 2b).
- **shadcn/ui primitives (`web/src/components/ui/` — 8 files).** Copy-in `alert`, `badge`, `button`, `card`, `input`, `label`, `select`, `table` (cva variants, `forwardRef`, Apache-2.0 headers; Radix only behind `label`/`select`/`slot`). `lib/utils.ts` exports `cn()` (clsx + tailwind-merge). No shadcn runtime package.
- **`internal/web/dist/*` (REGENERATED bytes).** The real Vite build replaces the Phase-1 placeholder: `index.html` (`<div id="root">`, references the hashed assets) + `assets/index-*.js|css` (Vite-hashed names — rebuilt on every `npm run build`); `assets/app.js` placeholder deleted. The embed target, `web.Handler`, and `Options` are unchanged.
- **`Makefile` (`web-build` corrected + uncommented — R1).** `swag init -g internal/api/doc.go -o internal/web/api -ot json,yaml` + `cd web && npm ci && npm run build` (the Phase-1 comment wrongly said `cd internal/web`); a comment block records the resolved paths. Still NOT a prerequisite of `build`/`check`/`lint`/`test` (node-free gate). Known dev-tooling limitation: the `swag init` step fails on a PRE-EXISTING `json.RawMessage` parse issue (Phase-1-era, out of 2a scope) — regen the SPA via `cd web && npm run build`; the committed `openapi.{json,yaml}` remain valid.
- **`.golangci.yml`.** + `issues.exclude-dirs: [node_modules]` — a stray `.go` example file inside an npm dep's tree tripped `golangci-lint run ./...` (and thus `check.sh`) on dev hosts. `node_modules/` is gitignored, so the node-less gate host is unaffected (reviewer-accepted deviation). The complexity-budget table is unchanged.
- **Test-only Go adjustments (`internal/web/web_test.go` + `integration_web_test.go`).** The Phase-1 tests hard-coded placeholder bytes (`/assets/app.js`, "Mellifera SPA placeholder"). Both now discover the first `.js` file in `dist/assets` at test time (hash-agnostic) and assert the `<div id="root">` mount point. This resolved the T12 blocker — no production Go source changed (reviewer-accepted deviation).
- **Tests.** `web/` Vitest (api wrapper incl. 401-clearToken+redirect and lossless number round-trip; query hooks incl. cache invalidation; Libraries list/add; scan trigger; Status; document accessors). Go: `integration_web_test.go` (AC-1..AC-7 keystone) updated as above.

### web-ui Phase 2b+2c additions (additive — same openspec change, archived 2026-10-06)

Phase 2b+2c complete the user-facing SPA on top of the 2a scaffold, still with a
byte-identical Go production tree (the only Go diff is the additive
`integration_web_items_test.go` items-contract test: library-required envelopes,
pagination constants 50/200, full-document byte-fidelity, 404 shape):

- **Browse (`web/src/pages/browse/Browse.tsx`).** Library-scoped item browsing: `useItems` (`["items", params]` TanStack Query hook, `?library=&limit=&offset=`) with pagination and per-library selection; routes live under `<RequireAuth>` (`/browse`, `/items/:id`; `/` and `*` → `/browse`).
- **Item detail + metadata rendering (`ItemDetail.tsx` + `web/src/components/metadata/`).** `useItem` (`["item", id]`) + the §3.1 document renderer: `SourceCard` (per-source namespaces), recursive `JsonValue`, `ProvenanceBadge` (per-field `_provenance`), `ViewFields` (`_view`), `StagesProgress` (`_stages`). Accessors live in `web/src/lib/document.ts` (`sourcesOf`/`viewEntries`/`provenanceEntries`/`stageEntries`) — components stay presentational; `lib/api.ts` gained `ItemDTO` (field names mirror the Go json tags verbatim) + `listItems`/`getItem`.
- **Polish (2c).** `ThemeToggle` (light/dark, persisted in `localStorage` `mellifera.theme`), shared loading/error/empty states (`components/states.tsx`), `AppNav` navigation, and SPA route polish.
- **`internal/web/dist/*` regenerated** for the new build. Client roles, `RoleClient` minting, and the recent-items widget remain deferred ([`backlog.md`](backlog.md)); behavior: `openspec/specs/web-ui/spec.md`.

### serials-library additions (additive — archived 2026-10-08)

Serial (episodic TV box-set) libraries as a second first-class library kind,
with ZERO new protos (decision D-1 pattern holds — the serial trio are
`scanner`/`metadata_source` subprocesses):

- **`plugins/serial-scanner`** (scanner): walks the serial root into series
  candidates; **`plugins/serial-parser`** (`metadata_source`): serial-level +
  episode-level facts from directory structure (local, no network);
  **`plugins/frame-grabber`** (`metadata_source`): ffmpeg JPEG grabs under
  `<dataDir>/thumbs/` stamped as `sources["frame-grabber"].thumbnail_path`
  into episode documents — the fact media-preview later serves.
- **Series tables + wire**: `ser_<libraryID>_<sha16>` opaque ids; `GET
  /api/v1/series`, `/series/{id}`, `/series/{id}/episodes` in the browse
  group (the serial document is opaque on the wire exactly like an item
  document). `ready`/`stale`/`deleted` series lifecycle.
- **SPA**: the serial collection page (series grid + episode flow into the
  same ItemDetail), module-`serial` sidebar/type accents.

### web-ui-phase-3 additions (additive — archived 2026-10-08)

The viewer-shaped SPA shell on top of the admin/browse skeleton:

- **Sidebar shell** (`components/Sidebar.tsx` + `.side*` CSS): hidden by
  default, FAB toggle, independently-scrolling collections list with pinned
  nav + profile footer; detail pages highlight the parent collection entry
  (shared `["item", id]` cache key — one request total).
- **Home** (`pages/home/Home.tsx`): collection cards (+ summaries via `GET
  /libraries/{id}/summary`, folders via `/libraries/{id}/folders`), Continue /
  Next-up rails over the playback-progress endpoints (`GET /progress`,
  `GET/PUT /progress/{item_id}` — PUT is a viewer action, browse group;
  superseded 2026-11-08: browse-scale rewrites Home onto the ONE
  `GET /home` rail call).
- **Collections** (`pages/collections/Collection.tsx`): tv body (parsed chips
  + raw filename + limit/offset paging), photos body (folder-chip client-side
  filter + CSS-columns masonry with capture-date footers), serial body (the
  series grid + episode flow).
- **Admin**: collections table (sticky header, edit overlay over
  `PATCH /libraries/{id}` — identity fields immutable), no plugin/enrich UI.
- **Library mutations in the SPA**: `UpdateLibraryRequest` sends only present
  fields (Go decodes pointers); root_path/module_id are unrepresentable in
  the TS type (server 400s them regardless).

### media-preview additions (additive — archived 2026-10-09)

Real media bytes + the viewer-first detail page (the first NEW capability
spec since async-enrichment: `openspec/specs/media-serving/spec.md`):

- **`GET /api/v1/items/{id}/media`** (+ explicit HEAD — chi does not fold
  HEAD into Get) in the browse group, `internal/api/handlers.go itemMedia`:
  `http.ServeContent` bytes, Content-Type by extension, strong ETag +
  `Cache-Control: private, immutable`, 304s. Paths resolve ONLY from the
  stored document — `parsed.absolute_path` for the original,
  `sources["frame-grabber"].thumbnail_path` for `?variant=thumb`; a thumb
  miss is a 404 (no server-side fallback — strict D6). Non-image bytes carry
  `Content-Disposition: attachment` — **video downloads, it does not
  stream**; `internal/stream` stays deferred.
- **SPA media channel** (`web/src/lib/api.ts fetchItemMediaObjectUrl` +
  `queries.ts useItemMedia`): an `<img>` cannot carry the bearer header, so
  bytes are fetched through the authenticated wrapper into ONE blob object
  URL, revoked on unmount/URL-change (deliberately not TanStack-cached —
  cached object URLs would be dead). Photo masonry tiles, movie/episode
  cards, and Home collection-card previews render real images over the
  ratio-correct placeholder fallback; a thumb-less video is not previewable.
- **ItemDetail viewer-first restructure**: the Details surface (core fields,
  identifiers, `_view`, and the item's own HERO IMAGE) leads; Sources/
  Provenance/Pipeline stages collapse into one native `<details>` "Technical
  details" disclosure — content byte-identical when expanded (visibility
  changed, fidelity did not).
- **E2E**: `internal/itest/integration_media_test.go` (built server, real
  scanned fixtures, bytes + headers + 304 + error contract).

### packaged-playback additions (additive — archived 2026-10-09)

Remux-only playback without transcoding — playback time degenerates to static
file serving (no sessions, no per-play processes, no encode anywhere):

- **`internal/stream` (NEW — realized from DEFERRED; 4 counted symbols:
  `Build`, `Class`, `Classify`, `Service`).** The playback mechanism: pure
  playback classification over stored ffprobe facts (D-2 — never stored, never
  client-driven), the fMP4-HLS pack lane (one ffmpeg exec site, `-c copy`
  stream-copy only; head-first 600 s first chunk published playable; atomic
  build-nonce publish), the short-lived HMAC media token (cookie-first +
  query fallback, 4 h — never the admin secret, never logged), the
  token-gated `/media` ServeHTTP surface (playlists, segments, direct
  originals with `Range`), and `Describe` (the read-only playback
  descriptor). The direct floor (original bytes) exists for every class;
  since `tv-playback-unblock` (2026-10-31) a floor whose container is not
  `<video>`-native is disclaimed read-side — state `preparing`/`unsupported`
  + additive `state_reason` (`non_native_container`/
  `codec_not_opted_in`/`codec_unsupported`), `play_url` retained, never
  stored; tombstone-lifecycle (2026-11-09) adds the `missing`/
  `file_missing` honesty state — the between-scans vanished-file answer,
  where `play_url` IS emptied).
- **`internal/orchestrator` (NEW — pure policy core, stdlib-only imports).**
  Watch-driven serial frontier + movies pack-on-play as pure functions:
  snapshots in (store read passed IN as data), decisions out (jobs, budget
  evictions). `cmd/mellifera/playback.go` is the thin shell that executes the
  decisions — the policy core never execs ffmpeg, never writes item
  documents, never touches a library directory.
- **`internal/enrich` (+`streams.go` — the `__streams__` lane).** Packaging
  jobs ride the SAME derived queue as metadata sources under the dedicated
  `__streams__` key, through the `Deps.PackItem` func seam (enrich never
  imports stream — D-10). Lease RENEWAL while a long pack runs; failure =
  `pack_failed` ledger row with a FLAT 30-day cooldown; the lane replaces
  ONLY the document's `streams` namespace.
- **`internal/api` (+`playback.go`; +`Playback` exported → 8).**
  `GET /items/{id}/playback` (read half) + `POST /items/{id}/play` (write
  half — `retry` re-enqueues a failed pack), both browse group over nil-safe
  `Deps.Playback`/`Deps.Play` closures (nil → 503). The fresh media token
  rides `Set-Cookie`, never a body field (INV4).
- **`internal/web` (+`Options.Media`).** Mounts the stream surface at
  `/media` + `/media/*` BEFORE the SPA fallback.
- **`cmd/mellifera` (+`playback.go`).** Builds `stream.Service`, the api
  closures, the EnqueuePack dispatch and budget evictions; new env knobs
  `MELLIFERA_ORCH_BUDGET_GB` (default 32, `0` = off) and
  `MELLIFERA_MEDIA_SECRET`. `ffmpeg` is now a pack-lane runtime dep
  (per-item soft-fail — see the runbook).
- **`internal/itest` (+3)**: `qa_playback_harness_test.go` +
  `qa_playback_roundtrip_test.go` + `qa_streams_joint_test.go` (real graph
  end to end).
- OpenAPI + `internal/web/dist` regenerated. Gate-review fixes landed in the
  same commit (tail-segment serving, `TestDirectFloor`). Behavior:
  `openspec/specs/packaged-playback/spec.md`; operations:
  [`operator-runbook.md`](operator-runbook.md) §1/§2.

### element-pages additions (additive — archived 2026-10-10)

Media-first element detail pages + per-item parser attachments. NEW living
capability spec: `openspec/specs/parser-display/spec.md`; web deltas in
`openspec/specs/web-ui/spec.md`. Presentation declarations are CONFIG, not
code — the core carries `identity_fields`/`display_fields` as opaque strings
and never branches on them (AC-4; INV5 in `internal/module`):

- **`internal/module` (stays 7).** Every seed config (tv, image, serial)
  gains `identity_fields` per module + `display_fields` per scanner and
  metadata_source binding; pure presentation accessors `IdentityFields`/
  `DisplayFields` are methods (outside the symbol budget).
- **`internal/store` (+`item_parsers.go`; tables in `open.go` schemaSQL).**
  `item_parsers` (element-only attachments, keyed `(item_id, plugin_id)`,
  position = attachment order; follow the item's IDENTITY — survive
  id-preserving re-scans, die with a re-identified item) and
  `library_parsers` (the per-library parser chain). `SetItemParsers`/
  `ListItemParsers`, `SetLibraryChain`/`GetLibraryChain`/`TestLibraryChain`
  — all FULL-replacement, transactional, orphan-tolerant reads (the
  `playback_progress` pattern).
- **`internal/api` (+`parsers.go`; +`ParserBinding` + `ModulePresentation`
  → 10, WARN band).** `PUT/DELETE /items/{id}/parsers` (admin group; 400
  validation via `Deps.PluginCapabilities` BEFORE any write; 404 with
  nothing written for a ghost item), the optional ordered `parsers`
  full-replacement field on `PATCH /libraries/{id}` (empty list = 400 — a
  chain is reordered, never cleared), `extra_parsers` on the item detail
  DTO, and the additive `module` presentation block on
  `GET /libraries/{id}` via `Deps.ModulePresentation` (nil closure = block
  omitted; stored chain overlaid onto config order). OpenAPI regenerated:
  16→17 paths; `internal/web/dist` rebuilt.
- **`internal/enrich`.** Queue derivation adds two inputs: element-attached
  sources (`ListItemParsers`, items only, same D-Q1 predicate — a
  chain-declared CLIENT source stays unqueueable) and the library chain
  (`GetLibraryChain` → `chainOrderedSources`: chain order IS the queue
  priority; absent chain = config order). `Enrich` gains backward-compatible
  variadic extras — attached sources run after the chain in attachment
  order through the identical per-source path (element attachment changes
  WHO runs, not how a source writes).
- **`cmd/mellifera`.** `loadPlugin` factors the per-plugin Load+Start pair so
  `loadedCaps` is captured at the declaration site (one source for the
  validation closure); builds `Deps.ModulePresentation` over
  `module.Registry`. No new env knobs.
- **`web/src`.** ItemDetail restructured media-first: identity block from
  `identity_fields`, `components/metadata/ParserFooter.tsx` (one group per
  parser in chain order — element-only groups last, pill-marked; values
  verbatim from the parser's own namespace; absent pairs skipped
  silently), prev/next browsing with the position handoff passed from every
  grid surface (collections + serial flow), photo slideshow (fixed 2.5 s
  cadence, `s`/`S` toggle, never survives navigation). `lib/api.ts` gained
  `ParserBinding`/`ModulePresentation` DTOs + `getLibrary`; `lib/queries.ts`
  the `useLibrary` hook (non-fatal failure — the page degrades).
- **`internal/itest` (+2 + fixture).** `element_hermetic_e2e_test.go` +
  `element_parsers_test.go` over `testdata/element-parser/main.go` — the
  hermetic attach→drain→namespace E2E.

### serial additions (additive — archived 2026-10-12)

Parsing hardening for real serial layouts — plugins-only, zero new
protos/endpoints/exported symbols; deltas merged into the living
`openspec/specs/serial-library/spec.md`:

- **`plugins/serial-parser`**: NEW `releasetags.go` — the release-decoration
  vocabulary (bracket-segment rules, whole-token release-tag tables, CamelCase
  group-tag shape) as a NEUTRAL role-keyed mask (no resource brand in any
  identifier — extractable verbatim when the per-resource plugin projects
  land); `serialparse.go` grammar rework — always-season parse, anchored
  markers (incl. the "Season N" word form and "TV N" space/hyphen-dot), romans
  II–IX, and the episode number read from SxxExx / "N серия" / `[NN]` edge
  bracket / trailing standalone, with the season fallback stem → series dir →
  1; `parser.go` `Match` now ALWAYS writes season.
- **`plugins/serial-scanner`**: `sidecar.go` gains the replicated
  episode-number helpers; `walk.go` `associateSidecars` classifies a serial
  dir's sidecars into series-level facts and per-episode facts indexed by the
  same shapes (SxxExx by `{season, number}`, bare forms by number).
- **`internal/itest/qa_serial_e2e_test.go`**: expectations re-derived for the
  reworked grammar.

### display-naming additions (additive — archived 2026-10-14)

Per-item display naming — library-scoped naming options composed SERVER-side,
zero new protos or endpoints; deltas merged into the living
`openspec/specs/display-naming/spec.md`:

- **`internal/api` (+`display.go`; all-unexported composition core — the
  10-symbol WARN count holds).** Item list/detail and library responses carry
  a server-composed `display_name` (always on the wire); the per-library
  `naming_group_style`/`naming_element_name` options ride the existing
  `GET`/`PATCH /libraries/{id}` (validated BEFORE any write; a changed option
  re-composes every served name on the NEXT read — no rescan, no rebuild).
- **`internal/module`.** The display block's `item_name` is the ONE display
  key modeled in Go — `parseModule` decodes it verbatim into
  `Module.ItemName` (config data, never core logic; every other display key
  stays SPA-consumed config). The serial seed ships at `schema_version` 3
  with `"item_name": "{title} · S{season}E{episode}"` (U+00B7 separator,
  byte-matching the SPA compose); pre-v3 serial rows are promoted by a
  schema-guarded UPDATE on Open (idempotent, scoped to the serial row,
  chained after the v1→v2 upgrade).
- **`internal/store`.** `libraries` gains the `naming_group_style` /
  `naming_element_name` option columns (COALESCE partial UPDATE — a nil
  option leaves the stored column unchanged).
- **`internal/itest` (+1 file + fixtures).** `qa_display_naming_joint_test.go`
  asserts the store→api→module naming joints over the real server+plugin
  subprocess surface (module-default compose, option re-compose, the
  override/precedence tiers, group-style switching) — fully hermetic
  (datadir + library root under `t.TempDir()`).
- **`web/`.** Home/Collection cards render the server-composed
  `display_name`; the SPA never re-derives names. Vitest 153→155 cases
  (11 files).

### watch-flow-polish additions (additive — archived 2026-10-26)

UI roadmap Layer 3 — the watch surface gets context, skip affordances, a
finished-episode hand-off, and keyboard control. Pure SPA except ONE served
shape; deltas merge into the living `openspec/specs/web-ui/spec.md` (six
ADDED requirements):

- **`internal/api` (+`watch_defaults.go`; the 10-symbol WARN count holds —
  the handler is a method, the knob rides a `Deps` field).** `GET
  /watch-defaults` in the browse group serves
  `{"auto_next_countdown_seconds": <int>}` — the wired value verbatim, pure
  delegation at its purest (zero request parsing, zero branching). OpenAPI
  42→43 paths.
- **`cmd/mellifera`.** `MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS` read at the
  composition root (the `envInt` pattern: default 10, floored at 1 — a
  non-positive knob must never make auto-next an instant jump; malformed →
  default + warning) into `api.Deps.WatchDefaults`.
- **`web/src/lib`.** `nextup.ts` — the Home next-up core moved VERBATIM out of
  `pages/home/Home.tsx` (which re-exports the moved symbols; `Home.test.tsx`
  green untouched) + the sibling pick `nextEpisodeAfter` (the lowest parsed
  episode strictly after the current, `null` when none); `skipSections.ts` —
  classifies a descriptor section only when it is a `chapter` with both
  `start` and `end` and the served lowercase title matches the intro/credits
  lexicon (intro/опенинг/opening; credits/титры/ending/outro/ed) — anything
  else means NO chip (honest absence); `playerShortcuts.ts` — the pure
  `applyShortcut` table (Space play/pause, ←/→ ±10 s, ↑/↓ volume, F
  fullscreen, N/P next/prev episode, 0-9 seek-tenth; keystrokes into form
  fields or contenteditable ignored). `lib/api.ts` + `lib/queries.ts` gain
  `fetchWatchDefaults` + `useWatchDefaults`.
- **`web/src/components`.** `playback/SkipChip.tsx` — the classified-range
  chip («Пропустить вступление» / «Пропустить титры»), rendered only inside
  the range, fading after 4 s, returning on seek, activation seeking past the
  section's end through the Player's standard `seekTo`; `watch/InfoColumn.tsx`
  — the watch-view info column right of the player (SxxEyy eyebrow + served
  episode title, «Серия» description, «В ролях» cast row, the About panel as
  standing context) — every block field-driven off the served projection,
  absent field → absent block; `playback/AutoNext.tsx` — on the ended edge,
  «Следующая серия» naming the next episode with [Смотреть]/[Отмена] and the
  countdown from the SERVED shape (unavailable shape → card without
  countdown, never autoplay; [Отмена] suppresses the card for the tab session
  via `sessionStorage mellifera.autoNextCancelled`; films never render it);
  `playback/PlayerLegend.tsx` — the key legend under the player, fine-pointer
  surfaces only.
- **Golden joints (QA).** `internal/api/testdata/golden/watch_defaults.json`
  + `internal/stream/testdata/golden/sections_chapters.json` — each pinned by
  a Go producer test AND a vitest consumer block over the SAME fixture file
  (one-sided drift fails by construction); the chapters projection itself is
  unchanged. `internal/web/api` + `internal/web/dist` regenerated (a fresh
  `make web-build` rebuild leaves both trees clean). Vitest 301→363 cases
  (21→28 files).

### density-contract additions (additive — archived 2026-10-26)

UI roadmap Layer 7.1 — the density contract. Pure SPA: ZERO Go changes
(`internal/web/api` byte-identical; dist regenerated); deltas merge into the
living `openspec/specs/web-ui/spec.md` (four ADDED requirements):

- **`web/src/lib/density.ts` (NEW — 4 exported symbols).** The pure
  height-aware sizing core: `posterCardMaxWidth` (the per-card 2:3 width from
  the height budget — `min(100%, max(minCardW, calc((100vh - chrome)/rows*3/2)))`,
  floored at 120px so degenerate viewports collapse cards to a usable
  minimum), `posterTrackColumns` (fixed grid tracks following the budget var,
  min'd at half-container minus half-gap so narrow containers still get two
  columns), `photoStageMaxH` (viewport minus real chrome above, floored at a
  NON-configurable 320px), and the measured constants `SERIES_GRID_CHROME_PX`
  182 (the collection header), `PHOTO_STAGE_CHROME_PX` 136,
  `SERIES_GRID_TWO_ROW_MIN_VH` 662. No React, no DOM, no side effects —
  every function takes measurements as arguments and every viewport term
  stays verbatim `100vh` (the browser owns the viewport); `density.test.ts`
  pins the exact emitted strings AND the index.css 662 pair.
- **`web/src/pages/collections/Collection.tsx`.** The series poster grid
  becomes height-aware tier tracks: `posterTrackColumns` + the index.css
  height media query at 662px — above it the two-row tier (two full rows +
  the header fit 100vh), below it the one-row tier (cards keep real width
  instead of collapsing to the floor). Tracks follow the budget — cards fill
  their tracks, so the old clamp-inside-a-wide-track raggedness cannot
  recur. The browse cap unifies on `max-w-6xl` (Home and collection — the
  unstated two-cap split ends; ItemDetail keeps its 5xl reading cap).
- **`web/src/pages/browse/ItemDetail.tsx`.** `HeroImage` takes an optional
  style prop; the photo stage drops the fixed 80vh cap for
  `photoStageMaxH(PHOTO_STAGE_CHROME_PX)` — image + identity never clip on
  plain desktop (a live bug fix, not TV-only).
- **`web/src/styles/index.css`.** The 14px type floor (`.scard-title` was
  12.5px, `.ptile footer` 11px — readable at TV distance) + the
  `.series-poster-grid` tier rules carrying the 662px media query. The photo
  masonry needs NO work (its `columns: 4 210px` already fits short
  viewports). Vitest 363→383 cases (28 files — `density.test.ts` joins).

### tv-mode additions (additive — archived 2026-11-02)

UI roadmap Layers 7.2–7.4 — the 10-foot TV display mode. Pure SPA: ZERO Go
source changes (the swag annotation regen rode `make web-build` as a full
no-op — `internal/web/api` byte-identical; `internal/web/dist` regenerated);
NEW living spec: `openspec/specs/tv-mode/spec.md`:

- **`web/src/lib/tvmode.ts` (NEW).** Device autodetect as a best-effort
  ladder — Chromium `userAgentData.getHighEntropyValues(["model"])` →
  `navigator.userAgent` regex → wide-short-viewport + no-touch
  corroboration (never sufficient alone) — sets the FIRST-load default
  only; the manual «Режим ТВ: Авто / Вкл / Выкл» override persists in
  localStorage `mellifera.tv` (the `mellifera.theme` idiom) and ALWAYS
  wins, applied live as the `tv` class on `<html>` (boot import in
  `main.tsx`; upgrade-only async probe). An unknown box falls to the
  desktop layout with the override still reachable.
- **`web/src/lib/focusWalker.ts` (NEW) + `components/TvFocusRoot.tsx` (NEW,
  mounted in `App.tsx`).** The D-pad focus grid-walker — focus index ±1 /
  ±columns over row-major grids, per-axis hold-clamp, no library; Arrow
  moves focus through the page's links/buttons, Enter/OK activates
  natively. Focus = the locked accent idiom, always visible in tv mode;
  `TvFocusRoot` arms the walker on the `tv` class and the photo stage
  yields structurally via `data-tv-yield`.
- **Media keys onto the shared table.** `lib/playerShortcuts.ts` gains the
  media-key rows normalized onto the SAME player actions as the shipped 3.4
  keyboard — `MediaPlayPause`, `MediaTrackNext`/`MediaPrevTrack`,
  `MediaFastForward`/`MediaRewind`, and `MediaStop` (exits playback through
  the new `exitWatch` action); desktop rows byte-identical, one table, and
  the 3.4 key legend renders on TV as-is.
- **History-Back overlays.** Every `DialogShell` overlay pushes a history
  entry on open (`mellifera:overlay` state token); Android TV Back (a
  history-back, not a key event) pops and closes the overlay — never exits
  the SPA; at root, Back stays router-back. Esc, scrim click-away, and the
  focus trap are unchanged. Pinned by `lib/overlayContract.test.ts`.
- **Persistent chrome + the immersive photo stage.** The `⋯`/gear triggers
  stay visible in tv mode (TV Chrome reports `pointer: fine`, so the shipped
  `@media (pointer: coarse)` persistent reveal alone misses TV);
  `pages/browse/ItemDetail.tsx`'s photo preview becomes an immersive stage —
  image always inside the viewport against one status line, metadata hidden,
  ←/→ prev/next photo, Enter toggles the slideshow, Back returns to the
  grid.
- **`web/src/styles/index.css` — the `.tv` block.** Every size a vw/vh-derived
  clamp (never a fixed px — type ≈1.05vw clamped 16→30px, so a 4K panel at
  dpr 1 lands the same physical density as 1080p at dpr 2), ~2.5%
  overscan-safe edge padding, rows fit 100vh (building on the shipped 7.1
  density contract, never re-doing it), a lifted content cap, a thicker
  focus ring. Default desktop rendering unchanged (proven by the
  desktop-unchanged guard task). Pinned by `lib/tvCssContract.test.ts` (the
  fs contract: no-bare-px sweep, ≥8-declaration guard). The web test floor
  stands at 41 files / 578 cases at the change's gate; the Go suite is
  untouched by the change's duties (`go test ./...` remains the GATE
  anchor).

### android-tv-client additions (additive — archived 2026-11-17; extended by tv-style-parity, archived 2026-11-26)

The Android TV client app under `android/` — a separate Kotlin/Compose
toolchain beside the Go server and the web SPA, coupled to the server by the
HTTP wire contract alone (ZERO Go source, endpoint, proto, or `go.mod`
changes). Built through the `android-tv-app` loop, closed by the
`android-tv-layout-parity` change (NEW living spec:
`openspec/specs/android-tv-client/spec.md` — the layout-parity contract:
text-visibility default, card anatomy, Home/series-detail/collection-body
mirrors of the web UI, watch-flow affordances, body-epoch race guard, grid
cursor actuation, collections-rail geometry) and extended by the
`tv-style-parity` change (per-screen SPA parity: three-mode type scale via
`typeSize`/`LocalUiScale` with «Обычный» ×1.5 the default, height-aware
grid density via `ui/UiScale.kt`'s gridPlan (the fixed-3 constants retired),
`ui/UiPrefs.kt` + the `ui/SettingsOverlay.kt` rail «Настройки» row
(`ui_scale`/`grid_columns`/`episode_columns` persisted in SessionStore,
live re-tile), series-page episode grid (`browse/EpisodeCard.kt`,
first-unwatched initial focus), photo fit-over-blur tiles, the two-leg
player title bar, and `HomeFlow.resumeRefetch()` on foreground):


- **App shape.** Single Gradle module (root project IS the app module),
  single `MainActivity` (`singleTask`, LAUNCHER + LEANBACK_LAUNCHER,
  touchscreen/leanback features optional) over one `AppViewModel` whose
  state is `state/Playback.kt`'s pure reduce — surfaces: `browse/`
  (home/rails/collections/series detail/photo viewer), `home/`, `playback/`
  + `player/` (Media3/ExoPlayer with the `PlayerController` seam, beacon
  progress, skip-sections, next-up), `pairing/` (the device-pairing
  surface over `SessionStore`), `dpad/` + `nav/` (the key-map and focus
  laws), `net/` (Retrofit + kotlinx-serialization client, DTOs mirroring
  the Go json tags), `diag/` (the debug-events telemetry channel), `ui/`
  (theme + shell + type scale + layout parity).
- **Stack pins** (T0 probe-proven, `android/build.gradle.kts`): Gradle
  8.10.2 / AGP 8.7.3 / Kotlin 2.0.21 / Compose BOM 2024.12.01 +
  tv-material 1.0.1 / Media3 1.4.1 / Retrofit 2.11.0 + OkHttp 4.12.0 /
  Coil 2.7.0; compileSdk+targetSdk 35, minSdk 23, JDK 17.
- **Build + test.** JVM-only tests:
  `ANDROID_HOME="$HOME/Library/Android/sdk" android/gradlew -p android
  testDebugUnitTest` (305 tests / 0 failures at the tv-style-parity
  closeout, 210 at layout-parity; MockWebServer
  wire-contract joints + pure law tests — no emulator needed). APK:
  `android/gradlew -p android assembleRelease -PversionName=… -PversionCode=…`
  → `android/build/outputs/apk/release/`, staged copies in `android/apk/`
  (gitignored). Laws: **D4** the APK filename IS the version wire contract
  (`mellifera-tv-<version>.apk`, served under `/apk` — filename↔bytes
  identity, the GLOSSARY Pack entry's sibling); **D6** release is signed
  ONLY from gitignored `android/keystore.properties` — `assembleRelease`
  without it fails loudly (a debug-signed release would block updates on
  the TV forever).
- **Server-side dependencies it rides (all pre-existing):** the device-pairing
  surface, `GET /home`, the `/media` token-gated playback surface, the
  versioned `/apk` drop, and the debug-events channel.

### Capability model

Two capability types now ship (the open-set the core knows): `scanner` (base-scanner, serial-scanner) and
`metadata_source` (tv-parser, image-enricher, serial-parser, frame-grabber, shikimori, tmdb — still ZERO new capability types;
`image_provider` stays reserved). Phase A MAPS the user's parser/enricher categories
onto these two capabilities with **zero new protos** (decision D-1): tv-parser, image-enricher, and any enricher
implement `metadata.v1.MetadataSource`. Plugin selection is driven strictly by `module.MetadataSources[]`
(config), never by `if mediaType == "..."` (AC-4 — media-type literals appear only in `internal/module` seed config).
element-pages reuses exactly this pair as the attachable parser types: the
`PUT /items/{id}/parsers` and `PATCH /libraries/{id}` validation accepts a
plugin id only when its declared capabilities include `scanner` or
`metadata_source` (via the `Deps.PluginCapabilities` closure over the same
`[]sdk.Capability` literals the `cmd` Load sites carry).

**Still NOT built** (deferred): the `internal/janitor` package
(cleanup cron — artwork shipped the cmd-level sweep registry
`cmd/mellifera/janitor.go` instead); the **Phase B3 remainder** — the `kinopoisk` external enricher (CLIENT-mode Mode-B — user-credential flows are a separate track) and `_view` arbitration (still last-writer); **Phase C** — post-actions (needs arch design). Also: `go:embed`
first-run plugin extraction (dev-mode filesystem-path loading is used instead — D11/Q20); session-based
multi-user auth (single admin token for MVP — D18/Q15); store methods for reserved tables
(`RecordProgress`/`GetResume` — tables exist, methods deferred); an admin HTTP route over
`store.ListFailures` (the method ships in B1; the route is deferred — B1-light). Realized in B1 (no
longer deferred): the **async enrichment queue** + worker pool + per-item leases + the
`enrichment_failures` ledger + `failed→pending` retry + the `ready`/`stale` lifecycle states + the
pool-wide `busy_timeout`. **Realized in B2 (no longer deferred):** image+EXIF enrichment (image media
type + the `image-enricher` `metadata_source` subprocess + module-type-gated image discovery); RAW image
discovery (`.cr2/.nef/.arw/.dng`) remains deferred (exiftool reads RAW natively — cheap to add to `imageMime` later).
**Realized in web-ui Phase 1 (no longer deferred):** the Go-side UI foundation — `internal/web` (SPA +
Swagger composition via `go:embed`) + role-aware auth (`Principal{Role}`/`requireRole`) + 3 additive
GETs + the `Deps.Status` liveness closure + the `make web-build` regen path (the `Principal` abstraction
grounds the deferred session-based multi-user auth, D18/Q15). **Realized in web-ui Phase 2a+2b+2c (no longer
deferred):** the real React app — `web/` (`package.json` + `vite.config.ts` + `web/src/`), the
token-entry auth layer (`localStorage` + `<RequireAuth>`), the admin panel (libraries list/add/scan +
status), the client **browse** panel + item detail with §3.1 metadata rendering, and the polish layer
(theme toggle, shared states) — embedded as the REAL Vite build at `internal/web/dist/` (the Phase-1
placeholder shell is gone). **Realized in web-ui 2b+2c (no longer deferred):** the full
user-facing browse/detail surface + theme + shared states. **Realized in
serials-library (no longer deferred):** serial libraries end-to-end (the
serial trio of plugins, series tables + `/series*` wire, the series grid +
episode flow) — with the frame-grabber thumbnail fact that media-preview
serves. **Realized in web-ui-phase-3 (no longer deferred):** the sidebar
shell, Home rails over playback progress (superseded 2026-11-08 — Home now
rides the served `GET /home` rail), the three collection bodies, the
admin collections table + edit overlay, `PATCH /libraries/{id}`. **Realized
in media-preview (no longer deferred):** item media byte serving (the
`media-serving` capability — originals + frame-grabber thumbs, document-only
path resolution) and the SPA's real-image rendering + the viewer-first
ItemDetail. **Realized in packaged-playback (no longer deferred):**
`internal/stream` — video no longer merely downloads: remux-only fMP4-HLS
pack playback over the token-gated `/media` surface (stream-copy only, no
encode; the direct floor keeps original bytes with `Range` for every item),
plus the `__streams__` enrichment lane and the watch-driven orchestrator
policy. **Realized in element-pages (no longer deferred):** per-item parser
attachments + the library parser chain (the `parser-display` capability —
`item_parsers`/`library_parsers` tables, `PUT/DELETE /items/{id}/parsers`,
`PATCH …parsers`, the `module` presentation block) and the media-first
element detail page (identity badges, chain-ordered footer, prev/next,
slideshow). **Realized in tmdb-enrichment (no longer deferred):** the TMDB
external metadata source — the `plugins/tmdb` subprocess (SERVER-mode, the
`required_secrets` handshake declaration, the `server:`-scoped redacted-ref
substitution at the one executor seam incl. relay descriptors, unconfigured
dormancy, `PUT /items/{id}/identify`, the serial seed v4 binding, the
`internal/sourcestate` sentinel leaf) — the deferred-B3 slice minus
kinopoisk. **Still deferred:** the `internal/janitor` package (the cmd-level janitor registry shipped in artwork), client
panels for non-admin roles + the `RoleClient` resolver (type exists, no
minter yet), the B3 remainder (`kinopoisk` CLIENT-mode + `_view` arbitration — the TMDB half is **realized in tmdb-enrichment**), Phase C (post-action) — see
[`backlog.md`](backlog.md).

The per-feature wf records (plans, contracts, reviews, qa, state) were removed on
2026-10-06 — behavior lives in `openspec/specs/` (scan-library, plugin-pipeline,
async-enrichment, image-enrichment, web-ui, serial-library, media-serving, and
the playback-progress additions inside web-ui), the gate records in
`openspec/changes/archive/`, and the full records in git history.

## Layer `client-relayed-fetch` (2026-10-27)

The enrichment fetch executor no longer assumes the server reaches upstreams.
Every fetch failure classifies into the closed set `network|upstream|protocol|spec`
(`internal/enrich/fetch.go`); a network-class failure ends the run **deferred** and
hands the whole request plan (primary + extras, positional) to a durable
`relay_jobs` queue (`internal/store/relayjobs.go` — the SQL methods; the descriptor
shapes `PlanSpec`/`RelayJob`/`RelayResult` live in `internal/relay`, the
exported-symbol-budget vocabulary split). Authenticated clients serve the queue:
`POST /api/v1/relay/claim` + `POST /api/v1/relay/{id}/result`
(`internal/api/relay.go`), executed in the browser by the SPA relay loop
(`web/src/lib/relay.ts` + `relayWorker.ts`, mounted in the authenticated shell —
15 s poll, idle backoff, 401 stop). Completion clears the `relayed` ledger row and
wakes the library; three failed relay rounds land terminal `exhausted` (the
standard doubling schedule). Identify search rides the same transport (≤60 s
poll). Admin surface: per-plugin `failures` count on `GET /api/v1/admin/plugins`,
optional `plugin_id`/`limit`/`offset` on `GET /api/v1/enrich/failures`, and the
`/admin/plugins/{pluginId}/failures` drill-down page. Knobs:
`MELLIFERA_RELAY_LEASE` (2m claim handout) and `MELLIFERA_RELAY_MAX_BODY` (2 MiB
result cap). Key-bearing URLs redact everywhere (`redactURLs` in
`internal/enrich/relay.go` — the one redaction home).

## Open questions the planner must resolve

From the enhanced objective (nice-to-have unless marked blocking):

1. Whether to split the slice into a thinner first vertical if the full slice is too large for one clean pass (explicitly authorized).
2. SQLite driver — `modernc.org/sqlite` (recommended; planner confirms).
3. Module path — `github.com/mellifera/mellifera` (confirm or flag).
4. (Blocking at completion only) Whether `.claude/` (gitignored repo-wide) gets force-added on commit.
5. (Blocking at completion only) Whether `docs/` design docs get committed with the feature or separately.
<!-- /wf:regen:annotations -->

## Directory Layout

```
dynamic-metadata-filters/
├── .claude/             # 12 files
│   ├── projects/  # 1 files
│   │   └── -Users-aldfiar-projects-go-mellifera/  # 1 files
│   │       └── memory/  # 1 files
│   │           └── comment-noise-audit-2026-11.md
│   └── skills/    # 11 files
│       ├── adb-local/        # 3 files
│       │   ├── SKILL.md
│       │   ├── relay_pair.py
│       │   └── relay_serve.py
│       ├── go-clean-code/    # 1 files
│       │   └── SKILL.md
│       ├── mellifera-build/  # 6 files
│       │   ├── module-template/  # 4 files
│       │   │   ├── README.md
│       │   │   ├── doc.go
│       │   │   ├── greet.go
│       │   │   └── greet_test.go
│       │   ├── scripts/          # 1 files
│       │   │   └── check.sh
│       │   └── SKILL.md
│       └── mellifera-ui/     # 1 files
│           └── SKILL.md
├── .github/             # 1 files
│   └── workflows/  # 1 files
│       └── docker.yml
├── .playwright-cli/     # 2 files
│   ├── console-2026-11-04T17-16-40-915Z.log
│   └── page-2026-11-04T17-16-41-011Z.yml
├── android/             # 119 files
│   ├── apk/                 # 1 files
│   │   └── .gitkeep
│   ├── gradle/              # 2 files
│   │   └── wrapper/  # 2 files
│   │       ├── gradle-wrapper.jar
│   │       └── gradle-wrapper.properties
│   ├── src/                 # 110 files
│   │   ├── main/  # 54 files
│   │   │   ├── java/                # 51 files
│   │   │   │   └── tv/  # 51 files
│   │   │   │       └── mellifera/  # 51 files
│   │   │   │           ├── browse/          # 12 files
│   │   │   │           │   ├── ArtworkUrl.kt
│   │   │   │           │   ├── BrowseFlow.kt
│   │   │   │           │   ├── BrowseScreen.kt
│   │   │   │           │   ├── EpisodeCard.kt
│   │   │   │           │   ├── FallbackArtwork.kt
│   │   │   │           │   ├── FallbackGradient.kt
│   │   │   │           │   ├── HomeRows.kt
│   │   │   │           │   ├── ItemCards.kt
│   │   │   │           │   ├── LayoutParity.kt
│   │   │   │           │   ├── PhotoViewer.kt
│   │   │   │           │   ├── SeriesGrid.kt
│   │   │   │           │   └── SeriesHero.kt
│   │   │   │           ├── diag/            # 7 files
│   │   │   │           │   ├── AnalyticsTracer.kt
│   │   │   │           │   ├── CapabilitySnapshot.kt
│   │   │   │           │   ├── DeviceFactsCollector.kt
│   │   │   │           │   ├── Sender.kt
│   │   │   │           │   ├── Telemetry.kt
│   │   │   │           │   ├── TelemetryGate.kt
│   │   │   │           │   └── Tracer.kt
│   │   │   │           ├── dpad/            # 2 files
│   │   │   │           │   ├── KeyMap.kt
│   │   │   │           │   └── KeyRouting.kt
│   │   │   │           ├── home/            # 2 files
│   │   │   │           │   ├── HomeCards.kt
│   │   │   │           │   └── HomeFlow.kt
│   │   │   │           ├── nav/             # 1 files
│   │   │   │           │   └── InitialFocus.kt
│   │   │   │           ├── net/             # 2 files
│   │   │   │           │   ├── Api.kt
│   │   │   │           │   └── Dtos.kt
│   │   │   │           ├── pairing/         # 4 files
│   │   │   │           │   ├── PairingFlow.kt
│   │   │   │           │   ├── PairingScreen.kt
│   │   │   │           │   ├── PollClassifier.kt
│   │   │   │           │   └── SessionStore.kt
│   │   │   │           ├── playback/        # 7 files
│   │   │   │           │   ├── BeaconWorker.kt
│   │   │   │           │   ├── ControlsHide.kt
│   │   │   │           │   ├── NextUp.kt
│   │   │   │           │   ├── PlayerInfo.kt
│   │   │   │           │   ├── PlayerOrchestration.kt
│   │   │   │           │   ├── PlayerScreen.kt
│   │   │   │           │   └── SkipSections.kt
│   │   │   │           ├── player/          # 3 files
│   │   │   │           │   ├── Media3Controller.kt
│   │   │   │           │   ├── PlayerController.kt
│   │   │   │           │   └── VoiceoverSelection.kt
│   │   │   │           ├── state/           # 1 files
│   │   │   │           │   └── Playback.kt
│   │   │   │           ├── ui/              # 8 files
│   │   │   │           │   ├── App.kt
│   │   │   │           │   ├── Colors.kt
│   │   │   │           │   ├── Focus.kt
│   │   │   │           │   ├── LayoutParity.kt
│   │   │   │           │   ├── SettingsOverlay.kt
│   │   │   │           │   ├── TypeScale.kt
│   │   │   │           │   ├── UiPrefs.kt
│   │   │   │           │   └── UiScale.kt
│   │   │   │           ├── AppViewModel.kt
│   │   │   │           └── MainActivity.kt
│   │   │   ├── res/                 # 2 files
│   │   │   │   └── values/  # 2 files
│   │   │   │       ├── colors.xml
│   │   │   │       └── themes.xml
│   │   │   └── AndroidManifest.xml
│   │   └── test/  # 56 files
│   │       └── java/  # 56 files
│   │           ├── android/  # 1 files
│   │           │   └── os/  # 1 files
│   │           │       └── Trace.kt
│   │           └── tv/       # 55 files
│   │               └── mellifera/  # 55 files
│   │                   ├── browse/          # 16 files
│   │                   │   ├── fixtures/                # 1 files
│   │                   │   │   └── Fixtures.kt
│   │                   │   ├── ArtworkUrlTest.kt
│   │                   │   ├── BodyBackTest.kt
│   │                   │   ├── BodyEpochTest.kt
│   │                   │   ├── CollectionsTest.kt
│   │                   │   ├── EpisodesTest.kt
│   │                   │   ├── FallbackArtworkTest.kt
│   │                   │   ├── FallbackGradientTest.kt
│   │                   │   ├── ItemCardsTest.kt
│   │                   │   ├── ItemsBodyTest.kt
│   │                   │   ├── LayoutParityTest.kt
│   │                   │   ├── PhotoFlowTest.kt
│   │                   │   ├── RailLawTest.kt
│   │                   │   ├── RefreshTest.kt
│   │                   │   ├── SeriesGridTest.kt
│   │                   │   └── SeriesHeroTest.kt
│   │                   ├── diag/            # 5 files
│   │                   │   ├── CapabilitySnapshotTest.kt
│   │                   │   ├── DiagnosticsFormatTest.kt
│   │                   │   ├── SenderTest.kt
│   │                   │   ├── TelemetryGateTest.kt
│   │                   │   └── TracerTest.kt
│   │                   ├── dpad/            # 2 files
│   │                   │   ├── FocusLawTest.kt
│   │                   │   └── KeyRoutingTest.kt
│   │                   ├── home/            # 2 files
│   │                   │   ├── HomeCardsTest.kt
│   │                   │   └── HomeFlowTest.kt
│   │                   ├── joint/           # 6 files
│   │                   │   ├── CollectionsWireJointTest.kt
│   │                   │   ├── DebugEventsWireJointTest.kt
│   │                   │   ├── PairingWireJointTest.kt
│   │                   │   ├── PlaybackWireJointTest.kt
│   │                   │   ├── ProgressWireJointTest.kt
│   │                   │   └── WireFixtures.kt
│   │                   ├── nav/             # 1 files
│   │                   │   └── BackRestorationTest.kt
│   │                   ├── net/             # 2 files
│   │                   │   ├── ApiContractTest.kt
│   │                   │   └── FacetsTest.kt
│   │                   ├── pairing/         # 4 files
│   │                   │   ├── AddressEntryTest.kt
│   │                   │   ├── PairingFlowTest.kt
│   │                   │   ├── PollClassifierTest.kt
│   │                   │   └── SessionStoreTest.kt
│   │                   ├── playback/        # 8 files
│   │                   │   ├── BeaconWorkerTest.kt
│   │                   │   ├── ControlsHideTest.kt
│   │                   │   ├── Media3ControllerTest.kt
│   │                   │   ├── NextUpTest.kt
│   │                   │   ├── PlayerInfoTest.kt
│   │                   │   ├── PlayerOrchestrationTest.kt
│   │                   │   ├── SkipSectionsTest.kt
│   │                   │   └── VoiceoverSelectionTest.kt
│   │                   ├── state/           # 2 files
│   │                   │   ├── PlaybackReduceTest.kt
│   │                   │   └── RenditionPlanTest.kt
│   │                   ├── ui/              # 5 files
│   │                   │   ├── AppThemeTest.kt
│   │                   │   ├── FocusRingTest.kt
│   │                   │   ├── LayoutParityTest.kt
│   │                   │   ├── SettingsOverlayTest.kt
│   │                   │   └── TypeScaleTest.kt
│   │                   ├── AppSmokeTest.kt
│   │                   └── TestSupport.kt
│   ├── .gitignore
│   ├── build.gradle.kts
│   ├── gradle.properties
│   ├── gradlew
│   ├── gradlew.bat
│   └── settings.gradle.kts
├── cmd/                 # 38 files
│   └── mellifera/  # 38 files
│       ├── browse_wiring.go
│       ├── browse_wiring_test.go
│       ├── chain_mute_test.go
│       ├── config_test.go
│       ├── decision_log.go
│       ├── decision_log_test.go
│       ├── demotion_test.go
│       ├── descriptor_missing_test.go
│       ├── httplog.go
│       ├── janitor.go
│       ├── janitor_test.go
│       ├── main.go
│       ├── main_test.go
│       ├── optional_load_test.go
│       ├── pack_gate_log_test.go
│       ├── playback.go
│       ├── playback_gate_test.go
│       ├── plugin_configs_closure_test.go
│       ├── recs_backfill.go
│       ├── recs_backfill_test.go
│       ├── recs_janitor.go
│       ├── recs_janitor_test.go
│       ├── recs_probes_test.go
│       ├── relay_test.go
│       ├── retention_test.go
│       ├── scanflight.go
│       ├── scanflight_test.go
│       ├── served.go
│       ├── served_test.go
│       ├── suppression_test.go
│       ├── thumb.go
│       ├── thumb_test.go
│       ├── urgent_lane_test.go
│       ├── watch_defaults_test.go
│       ├── watch_detect.go
│       ├── watch_detect_test.go
│       ├── watched.go
│       └── watched_test.go
├── docs/                # 12 files
│   ├── .docs_state.json
│   ├── .project_context.json
│   ├── ai-architecture.md
│   ├── api-reference.md
│   ├── architecture.md
│   ├── backlog.md
│   ├── open-questions.md
│   ├── operator-runbook.md
│   ├── playback-postmortem-2026-10-31.md
│   ├── prior-art.md
│   ├── project_structure.md
│   └── ui-roadmap.md
├── internal/            # 357 files
│   ├── access/        # 5 files
│   │   ├── context.go
│   │   ├── context_test.go
│   │   ├── doc.go
│   │   ├── viewer.go
│   │   └── viewer_test.go
│   ├── api/           # 91 files
│   │   ├── testdata/                     # 3 files
│   │   │   └── golden/  # 3 files
│   │   │       ├── missing_art.json
│   │   │       ├── title_vectors.json
│   │   │       └── watch_defaults.json
│   │   ├── admin_groups.go
│   │   ├── admin_groups_test.go
│   │   ├── admin_scoping.go
│   │   ├── admin_scoping_test.go
│   │   ├── admin_status_test.go
│   │   ├── admin_users.go
│   │   ├── admin_users_test.go
│   │   ├── art.go
│   │   ├── art_test.go
│   │   ├── auth.go
│   │   ├── auth_chain_test.go
│   │   ├── auth_login_test.go
│   │   ├── browse_scale_joint_test.go
│   │   ├── debug_events.go
│   │   ├── debug_events_test.go
│   │   ├── device_debug_test.go
│   │   ├── display.go
│   │   ├── display_patch_test.go
│   │   ├── display_test.go
│   │   ├── display_wire_test.go
│   │   ├── doc.go
│   │   ├── enrich_admin.go
│   │   ├── enrich_admin_test.go
│   │   ├── facets.go
│   │   ├── facets_test.go
│   │   ├── golden_title_vectors_test.go
│   │   ├── handlers.go
│   │   ├── handlers_viewer_test.go
│   │   ├── home.go
│   │   ├── home_test.go
│   │   ├── identify.go
│   │   ├── identify_test.go
│   │   ├── item_identify_test.go
│   │   ├── item_media_test.go
│   │   ├── item_parsers_test.go
│   │   ├── item_state_test.go
│   │   ├── libraries_test.go
│   │   ├── metadata_test.go
│   │   ├── middleware.go
│   │   ├── middleware_test.go
│   │   ├── pairing.go
│   │   ├── pairing_test.go
│   │   ├── parsers.go
│   │   ├── parsers_changed_test.go
│   │   ├── playback.go
│   │   ├── playback_events.go
│   │   ├── playback_events_test.go
│   │   ├── playback_precheck_test.go
│   │   ├── playback_test.go
│   │   ├── plugin_admin.go
│   │   ├── plugin_admin_secrets_test.go
│   │   ├── plugin_admin_test.go
│   │   ├── profile.go
│   │   ├── profile_test.go
│   │   ├── progress_recs_test.go
│   │   ├── progress_test.go
│   │   ├── qa_roles_test.go
│   │   ├── recs_golden_test.go
│   │   ├── recs_ordering.go
│   │   ├── recs_ordering_test.go
│   │   ├── relay.go
│   │   ├── relay_test.go
│   │   ├── role_gating_test.go
│   │   ├── roles_test.go
│   │   ├── router.go
│   │   ├── router_test.go
│   │   ├── scan_inline_test.go
│   │   ├── search.go
│   │   ├── search_test.go
│   │   ├── series_test.go
│   │   ├── source_admin.go
│   │   ├── source_admin_library_test.go
│   │   ├── source_admin_options_test.go
│   │   ├── source_admin_patch_test.go
│   │   ├── source_admin_preview_test.go
│   │   ├── source_admin_test.go
│   │   ├── source_chain_test.go
│   │   ├── title_change_poke_test.go
│   │   ├── titles.go
│   │   ├── titles_test.go
│   │   ├── tombstone_serve_test.go
│   │   ├── unconfigured_test.go
│   │   ├── viewer.go
│   │   ├── viewer_test.go
│   │   ├── watch_defaults.go
│   │   ├── watch_defaults_test.go
│   │   ├── watchdefaults_golden_test.go
│   │   └── watched_stamp_test.go
│   ├── art/           # 13 files
│   │   ├── testdata/                # 1 files
│   │   │   └── golden/  # 1 files
│   │   │       └── poster_repair.json
│   │   ├── doc.go
│   │   ├── image.go
│   │   ├── image_test.go
│   │   ├── ingest.go
│   │   ├── ingest_test.go
│   │   ├── serve.go
│   │   ├── serve_test.go
│   │   ├── service.go
│   │   ├── service_test.go
│   │   ├── settle.go
│   │   ├── settle_test.go
│   │   └── tombstone_serve_test.go
│   ├── browse/        # 7 files
│   │   ├── doc.go
│   │   ├── facets.go
│   │   ├── facets_test.go
│   │   ├── search.go
│   │   ├── search_test.go
│   │   ├── service.go
│   │   └── service_test.go
│   ├── enrich/        # 43 files
│   │   ├── adopt_guard_test.go
│   │   ├── anchor_test.go
│   │   ├── chain.go
│   │   ├── chain_test.go
│   │   ├── doc.go
│   │   ├── enrich.go
│   │   ├── enrich_test.go
│   │   ├── episode_titles.go
│   │   ├── episode_titles_test.go
│   │   ├── extras_test.go
│   │   ├── fetch.go
│   │   ├── fetch_test.go
│   │   ├── gate_derivation_test.go
│   │   ├── gates.go
│   │   ├── gates_test.go
│   │   ├── genres.go
│   │   ├── genres_test.go
│   │   ├── identify_item_test.go
│   │   ├── lease.go
│   │   ├── lease_test.go
│   │   ├── provenance.go
│   │   ├── qa_c01_stages_roundtrip_test.go
│   │   ├── queue.go
│   │   ├── queue_test.go
│   │   ├── reenrich.go
│   │   ├── reenrich_test.go
│   │   ├── relay.go
│   │   ├── relay_test.go
│   │   ├── request_plan_test.go
│   │   ├── retry.go
│   │   ├── retry_test.go
│   │   ├── search.go
│   │   ├── search_test.go
│   │   ├── seed_bindings_test.go
│   │   ├── series_queue_test.go
│   │   ├── server_auth_test.go
│   │   ├── settle_gate_parity_test.go
│   │   ├── state.go
│   │   ├── streams.go
│   │   ├── streams_test.go
│   │   ├── unconfigured_test.go
│   │   ├── worker.go
│   │   └── worker_test.go
│   ├── identity/      # 13 files
│   │   ├── doc.go
│   │   ├── group.go
│   │   ├── groups_test.go
│   │   ├── password.go
│   │   ├── resolve.go
│   │   ├── resolve_test.go
│   │   ├── service.go
│   │   ├── session.go
│   │   ├── sessions_test.go
│   │   ├── state.go
│   │   ├── state_test.go
│   │   ├── user.go
│   │   └── users_test.go
│   ├── itest/         # 58 files
│   │   ├── externalstubbin/                        # 3 files
│   │   │   ├── main.go
│   │   │   ├── pluginsvc.go
│   │   │   └── source.go
│   │   ├── testdata/                               # 1 files
│   │   │   └── element-parser/  # 1 files
│   │   │       └── main.go
│   │   ├── accounts_ac_matrix_test.go
│   │   ├── accounts_joint_test.go
│   │   ├── dynamic_filters_joint_test.go
│   │   ├── element_hermetic_e2e_test.go
│   │   ├── element_parsers_test.go
│   │   ├── eviction_joint_test.go
│   │   ├── eviction_shell_test.go
│   │   ├── integration_async_test.go
│   │   ├── integration_image_test.go
│   │   ├── integration_media_test.go
│   │   ├── integration_test.go
│   │   ├── integration_web_items_test.go
│   │   ├── integration_web_test.go
│   │   ├── optional_plugin_joint_test.go
│   │   ├── pack_manifest_audio_joint_test.go
│   │   ├── playback_capability_gate_joint_test.go
│   │   ├── playback_unblock_joint_test.go
│   │   ├── qa_acceptance_test.go
│   │   ├── qa_artwork_joint_test.go
│   │   ├── qa_async_acceptance_test.go
│   │   ├── qa_auth_test.go
│   │   ├── qa_broken_build_sweep_test.go
│   │   ├── qa_display_naming_joint_test.go
│   │   ├── qa_embed_buildgate_test.go
│   │   ├── qa_endpoints_test.go
│   │   ├── qa_episode_titles_joint_test.go
│   │   ├── qa_film_joint_test.go
│   │   ├── qa_identify_joint_test.go
│   │   ├── qa_image_e2e_test.go
│   │   ├── qa_image_fixtures_test.go
│   │   ├── qa_image_regression_test.go
│   │   ├── qa_item_state_joint_test.go
│   │   ├── qa_media_data_joint_test.go
│   │   ├── qa_pairing_joint_test.go
│   │   ├── qa_pipeline_regression_test.go
│   │   ├── qa_playback_harness_test.go
│   │   ├── qa_playback_roundtrip_test.go
│   │   ├── qa_plugin_logs_joint_test.go
│   │   ├── qa_recs_roundtrip_test.go
│   │   ├── qa_relay_joint_test.go
│   │   ├── qa_rescan_preservation_test.go
│   │   ├── qa_resilience_test.go
│   │   ├── qa_serial_e2e_test.go
│   │   ├── qa_serial_watch_flow_test.go
│   │   ├── qa_shikimori_joint_test.go
│   │   ├── qa_source_gate_joint_test.go
│   │   ├── qa_streams_joint_test.go
│   │   ├── qa_tombstone_adoption_joint_test.go
│   │   ├── qa_two_viewers_joint_test.go
│   │   ├── qa_video_item_pages_test.go
│   │   ├── qa_watch_scan_joint_test.go
│   │   ├── reheal_eviction_joint_test.go
│   │   ├── tmdb_joint_test.go
│   │   └── tv_unblock_joint_test.go
│   ├── module/        # 6 files
│   │   ├── doc.go
│   │   ├── parse_test.go
│   │   ├── registry.go
│   │   ├── registry_serial_v2_test.go
│   │   ├── registry_setoptions_test.go
│   │   └── registry_test.go
│   ├── naming/        # 6 files
│   │   ├── binding.go
│   │   ├── display.go
│   │   ├── display_test.go
│   │   ├── metadata.go
│   │   ├── metadata_test.go
│   │   └── tags.go
│   ├── orchestrator/  # 5 files
│   │   ├── budget.go
│   │   ├── budget_test.go
│   │   ├── doc.go
│   │   ├── frontier.go
│   │   └── frontier_test.go
│   ├── pack/          # 2 files
│   │   ├── doc.go
│   │   └── pack.go
│   ├── pairing/       # 3 files
│   │   ├── doc.go
│   │   ├── service.go
│   │   └── service_test.go
│   ├── plugin/        # 7 files
│   │   ├── testdata/        # 1 files
│   │   │   └── fakeplugin/  # 1 files
│   │   │       └── main.go
│   │   ├── doc.go
│   │   ├── lifecycle.go
│   │   ├── logring.go
│   │   ├── logring_test.go
│   │   ├── manager.go
│   │   └── manager_test.go
│   ├── recs/          # 3 files
│   │   ├── doc.go
│   │   ├── recs.go
│   │   └── recs_test.go
│   ├── refusal/       # 1 files
│   │   └── refusal.go
│   ├── relay/         # 1 files
│   │   └── relay.go
│   ├── scan/          # 11 files
│   │   ├── adopt.go
│   │   ├── adopt_test.go
│   │   ├── carry_test.go
│   │   ├── doc.go
│   │   ├── joint_truncated_grpc_test.go
│   │   ├── parsed_abs_test.go
│   │   ├── run.go
│   │   ├── run_test.go
│   │   ├── series_test.go
│   │   ├── sweep_items_test.go
│   │   └── sweep_truncated_stream_test.go
│   ├── sourcestate/   # 1 files
│   │   └── sourcestate.go
│   ├── store/         # 35 files
│   │   ├── accounts_test.go
│   │   ├── adopt.go
│   │   ├── adopt_test.go
│   │   ├── art.go
│   │   ├── art_test.go
│   │   ├── device_debug_test.go
│   │   ├── doc.go
│   │   ├── item_parsers.go
│   │   ├── item_parsers_test.go
│   │   ├── items.go
│   │   ├── ledger.go
│   │   ├── ledger_reads_test.go
│   │   ├── ledger_rebuild_test.go
│   │   ├── ledger_test.go
│   │   ├── ledger_writes_test.go
│   │   ├── libraries.go
│   │   ├── libraries_test.go
│   │   ├── metadata_source_prefs.go
│   │   ├── metadata_source_prefs_test.go
│   │   ├── open.go
│   │   ├── pairing.go
│   │   ├── pairing_test.go
│   │   ├── progress.go
│   │   ├── progress_test.go
│   │   ├── recs.go
│   │   ├── recs_test.go
│   │   ├── relayjobs.go
│   │   ├── relayjobs_test.go
│   │   ├── series.go
│   │   ├── series_test.go
│   │   ├── store_test.go
│   │   ├── tombstone_serve_test.go
│   │   ├── viewer.go
│   │   ├── viewer_reads_test.go
│   │   └── viewer_test.go
│   ├── stream/        # 28 files
│   │   ├── testdata/                       # 1 files
│   │   │   └── golden/  # 1 files
│   │   │       └── sections_chapters.json
│   │   ├── classification.go
│   │   ├── classification_test.go
│   │   ├── codecs.go
│   │   ├── codecs_test.go
│   │   ├── describe.go
│   │   ├── describe_codecs_test.go
│   │   ├── describe_honesty_test.go
│   │   ├── describe_layout_test.go
│   │   ├── doc.go
│   │   ├── fixture_test.go
│   │   ├── master.go
│   │   ├── master_test.go
│   │   ├── media_test.go
│   │   ├── pack.go
│   │   ├── pack_flow_log_test.go
│   │   ├── pack_multi_audio_test.go
│   │   ├── pack_repro_tail_window_test.go
│   │   ├── pack_test.go
│   │   ├── packgate_test.go
│   │   ├── playlist.go
│   │   ├── playlist_test.go
│   │   ├── rendition_test.go
│   │   ├── sections_golden_test.go
│   │   ├── serve.go
│   │   ├── service.go
│   │   ├── token.go
│   │   └── validate.go
│   ├── watch/         # 6 files
│   │   ├── doc.go
│   │   ├── engine.go
│   │   ├── engine_test.go
│   │   ├── fsnotify.go
│   │   ├── watch.go
│   │   └── watch_test.go
│   └── web/           # 12 files
│       ├── api/                # 2 files
│       │   ├── openapi.json
│       │   └── openapi.yaml
│       ├── dist/               # 3 files
│       │   ├── assets/     # 2 files
│       │   │   ├── index-NNOIqz9c.css
│       │   │   └── index-iZhmwizc.js
│       │   └── index.html
│       ├── apk.go
│       ├── apk_test.go
│       ├── doc.go
│       ├── qa_swagger_test.go
│       ├── swagger.go
│       ├── web.go
│       └── web_test.go
├── openspec/            # 743 files
│   ├── changes/     # 708 files
│   │   ├── 2026-10-30-frontier-pinned-eviction/  # 4 files
│   │   │   ├── specs/          # 1 files
│   │   │   │   └── packaged-playback/  # 1 files
│   │   │   │       └── spec.md
│   │   │   ├── .openspec.yaml
│   │   │   ├── proposal.md
│   │   │   └── tasks.md
│   │   ├── archive/                              # 682 files
│   │   │   ├── 2026-10-06-web-ui-phase-2/                          # 7 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── web-ui/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-08-serials-library/                         # 7 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── serial-library/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-08-web-ui-phase-3/                          # 10 files
│   │   │   │   ├── specs/              # 3 files
│   │   │   │   │   ├── playback-progress/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── scan-library/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design-mockup.html
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-09-media-preview/                           # 8 files
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── media-serving/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/         # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-09-packaged-playback/                       # 10 files
│   │   │   │   ├── specs/          # 4 files
│   │   │   │   │   ├── async-enrichment/   # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── media-serving/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── packaged-playback/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-10-element-pages/                           # 9 files
│   │   │   │   ├── handoffs/       # 1 files
│   │   │   │   │   └── wf-coder.json
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── parser-display/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/          # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-11-fix-episode-playback/                    # 12 files
│   │   │   │   ├── handoffs/       # 4 files
│   │   │   │   │   ├── qa.json
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   ├── wf-debugger.json
│   │   │   │   │   └── wf-reviewer.json
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── packaged-playback/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-11-serial-watch-flow/                       # 12 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── coder.json
│   │   │   │   │   └── qa.json
│   │   │   │   ├── specs/          # 4 files
│   │   │   │   │   ├── media-serving/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── packaged-playback/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── serial-library/     # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-11-video-item-pages/                        # 10 files
│   │   │   │   ├── handoffs/       # 3 files
│   │   │   │   │   ├── coder.json
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   └── wf-qa.json
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── web-ui/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-12-film-name-parsing/                       # 10 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   └── wf-qa.json
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── release-name-parsing/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── serial-library/        # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-12-serial/                                  # 9 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   └── wf-qa.json
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── serial-library/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-12-serial-followups/                        # 8 files
│   │   │   │   ├── handoffs/       # 1 files
│   │   │   │   │   └── wf-coder.json
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── serial-library/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-12-unified-parser/                          # 13 files
│   │   │   │   ├── handoffs/       # 4 files
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   ├── wf-planner.json
│   │   │   │   │   ├── wf-qa.json
│   │   │   │   │   └── wf-reviewer.json
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── parser-display/        # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── release-name-parsing/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── serial-library/        # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-13-continue-nextup-media/                   # 13 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── session.json
│   │   │   │   │   └── wf-coder.json
│   │   │   │   ├── specs/          # 5 files
│   │   │   │   │   ├── media-serving/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── playback-progress/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── scan-library/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── serial-library/     # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-13-enrichment/                              # 11 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   └── wf-qa.json
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── async-enrichment/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── plugin-pipeline/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── shikimori-enrichment/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-13-fix-truncated-scan-sweep/                # 11 files
│   │   │   │   ├── handoffs/       # 3 files
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   ├── wf-debugger.json
│   │   │   │   │   └── wf-qa.json
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── scan-library/    # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── serial-library/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-14-display-naming/                          # 11 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   └── wf-qa.json
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── display-naming/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── parser-display/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/          # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-14-preserve-enrichment-rescan/              # 9 files
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── async-enrichment/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── scan-library/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── serial-library/    # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-16-design/                                  # 7 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── web-ui/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-20-plugin-admin-surfaces/                   # 8 files
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── plugin-admin/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/        # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-20-plugin-title-enrichment/                 # 11 files
│   │   │   │   ├── specs/          # 5 files
│   │   │   │   │   ├── async-enrichment/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── display-naming/         # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── metadata-source-admin/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── shikimori-enrichment/   # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                 # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-22-media-data-convention/                   # 9 files
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── media-data-convention/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── plugin-pipeline/        # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── shikimori-enrichment/   # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-23-device-pairing/                          # 9 files
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── device-pairing/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/          # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── plan.yaml
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-23-episode-titles/                          # 10 files
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── async-enrichment/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── plugin-pipeline/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── shikimori-enrichment/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── plan.yaml
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-23-fix-episode-playback-start/              # 6 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── wf-coder.json
│   │   │   │   │   └── wf-debugger.json
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── proposal.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-23-identify-match-override/                 # 11 files
│   │   │   │   ├── specs/          # 4 files
│   │   │   │   │   ├── async-enrichment/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── metadata-source-admin/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── plugin-pipeline/        # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                 # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── plan.yaml
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-24-artwork/                                 # 11 files
│   │   │   │   ├── specs/          # 4 files
│   │   │   │   │   ├── artwork/               # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── media-serving/         # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── shikimori-enrichment/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── plan.yaml
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-26-density-contract/                        # 11 files
│   │   │   │   ├── contracts/      # 3 files
│   │   │   │   │   ├── 1.1-density-core.md
│   │   │   │   │   ├── 2.1-poster-row-clamp.md
│   │   │   │   │   └── 3.1-photo-stage-cap.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── web-ui/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── closeout.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-26-watch-flow-polish/                       # 14 files
│   │   │   │   ├── contracts/      # 6 files
│   │   │   │   │   ├── 2.1-nextup-move.md
│   │   │   │   │   ├── 3.1-skip-chip.md
│   │   │   │   │   ├── 3.2-info-column.md
│   │   │   │   │   ├── 3.3-auto-next.md
│   │   │   │   │   ├── 3.4-keyboard.md
│   │   │   │   │   └── 4.1-golden-joints.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── web-ui/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── closeout.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-27-client-relayed-fetch/                    # 22 files
│   │   │   │   ├── contracts/      # 11 files
│   │   │   │   │   ├── 1.1-relay-store.md
│   │   │   │   │   ├── 2.1-relay-enqueue.md
│   │   │   │   │   ├── 2.2-relay-mechanics.md
│   │   │   │   │   ├── 3.2-deferred-handoff.md
│   │   │   │   │   ├── 4.1-claim-route.md
│   │   │   │   │   ├── 4.2-result-route.md
│   │   │   │   │   ├── 5.1-search-relay.md
│   │   │   │   │   ├── 6.1-relay-lib.md
│   │   │   │   │   ├── 6.2-relay-worker.md
│   │   │   │   │   ├── 6.4-plugin-failures-page.md
│   │   │   │   │   └── 7.1-relay-joint.md
│   │   │   │   ├── handoffs/       # 1 files
│   │   │   │   │   └── session.md
│   │   │   │   ├── specs/          # 4 files
│   │   │   │   │   ├── async-enrichment/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── client-relayed-fetch/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── plugin-admin/          # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-27-fix-poster-legacy-placeholder-backfill/  # 13 files
│   │   │   │   ├── contracts/      # 4 files
│   │   │   │   │   ├── 1.1-settle-repair.md
│   │   │   │   │   ├── 2.1-posters-reason.md
│   │   │   │   │   ├── 2.2-series-fallback.md
│   │   │   │   │   └── 3.1-art-401.md
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── artwork/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/   # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── closeout.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-31-playback-capability-gate/                # 13 files
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── packaged-playback/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 4 files
│   │   │   │   │   ├── 1.2.md
│   │   │   │   │   ├── 1.3.md
│   │   │   │   │   ├── 2.1.md
│   │   │   │   │   └── 5.1.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-31-playlist-token-propagation/              # 4 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── packaged-playback/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── proposal.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-10-31-tv-playback-unblock/                     # 13 files
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── packaged-playback/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 4 files
│   │   │   │   │   ├── 1.1.md
│   │   │   │   │   ├── 3.1.md
│   │   │   │   │   ├── 4.2.md
│   │   │   │   │   └── 5.1.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-01-fix-hls-light-audio/                     # 6 files
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-01-fix-reheal-eviction/                     # 12 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── packaged-playback/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 4 files
│   │   │   │   │   ├── 1.1.md
│   │   │   │   │   ├── 1.2.md
│   │   │   │   │   ├── 2.1.md
│   │   │   │   │   └── 2.2.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-01-fix-tv-unblock-2/                        # 14 files
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── packaged-playback/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 6 files
│   │   │   │   │   ├── 1.1.md
│   │   │   │   │   ├── 1.2.md
│   │   │   │   │   ├── 1.3.md
│   │   │   │   │   ├── 2.1.md
│   │   │   │   │   ├── 2.2.md
│   │   │   │   │   └── 3.1.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-01-pack-manifest-audio/                     # 13 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── packaged-playback/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 5 files
│   │   │   │   │   ├── 1.1.md
│   │   │   │   │   ├── 1.2.md
│   │   │   │   │   ├── 3.1.md
│   │   │   │   │   ├── 4.2.md
│   │   │   │   │   └── 5.1.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-01-repack-descriptor-trigger/               # 3 files
│   │   │   │   ├── specs/        # 1 files
│   │   │   │   │   └── packaged-playback/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── close-out.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-02-fix-autodetect/                          # 9 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── session.md
│   │   │   │   │   └── wf-debugger.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── tv-mode/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-02-fix-tv-server-ua/                        # 8 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── session.md
│   │   │   │   │   └── wf-debugger.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── tv-mode/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── close-out.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-02-tv-dpr-scaling/                          # 9 files
│   │   │   │   ├── handoffs/       # 1 files
│   │   │   │   │   └── session.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── tv-mode/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-02-tv-mode/                                 # 9 files
│   │   │   │   ├── handoffs/       # 1 files
│   │   │   │   │   └── session.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── tv-mode/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-03-recommendation-sorting/                  # 10 files
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── playback-progress/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── recommendation-sorting/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-03-watched-states/                          # 9 files
│   │   │   │   ├── specs/          # 2 files
│   │   │   │   │   ├── recommendation-sorting/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-04-collections-ux/                          # 11 files
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── playback-progress/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── recommendation-sorting/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-04-watched-toggle-label/                    # 7 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── web-ui/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-05-l6-accounts-access/                      # 20 files
│   │   │   │   ├── contracts/      # 1 files
│   │   │   │   │   └── 4.5-system-sweep.md
│   │   │   │   ├── specs/          # 11 files
│   │   │   │   │   ├── accounts/                # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── artwork/                 # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── client-relayed-fetch/    # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── device-pairing/          # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── media-serving/           # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── metadata-source-admin/   # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── playback-progress/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── recommendation-sorting/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── scan-library/            # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── serial-library/          # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-05-watched-signal-refinement/               # 9 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── web-ui/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-08-browse-scale/                            # 14 files
│   │   │   │   ├── contracts/      # 1 files
│   │   │   │   │   └── 4.1-joint-itest.md
│   │   │   │   ├── specs/          # 5 files
│   │   │   │   │   ├── global-search/           # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── home-continue/           # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── library-facets/          # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── recommendation-sorting/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-08-eviction/                                # 12 files
│   │   │   │   ├── contracts/      # 1 files
│   │   │   │   │   └── 5.1-joint-suppression-play.md
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── async-enrichment/   # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── packaged-playback/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-09-home-rail/                               # 14 files
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── home-continue/           # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── recommendation-sorting/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/                  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 3 files
│   │   │   │   │   ├── 1.1.md
│   │   │   │   │   ├── 1.2.md
│   │   │   │   │   └── 2.1.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-09-tombstone-lifecycle/                     # 18 files
│   │   │   │   ├── contracts/      # 6 files
│   │   │   │   │   ├── 2.2-item-sweep.md
│   │   │   │   │   ├── 2.3-identity-adoption.md
│   │   │   │   │   ├── 2.5-identity-amendment.md
│   │   │   │   │   ├── 2.6-adoption-safety.md
│   │   │   │   │   ├── 3.1-descriptor-missing.md
│   │   │   │   │   └── 3.2-serve-law.md
│   │   │   │   ├── specs/          # 4 files
│   │   │   │   │   ├── packaged-playback/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── playback-progress/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── scan-library/       # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── web-ui/             # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-10-fix-trash-rerename/                      # 7 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── packaged-playback/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-10-plugin-options-ui/                       # 9 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── web-ui/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-10-tmdb-enrichment/                         # 11 files
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── async-enrichment/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── plugin-admin/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── tmdb-enrichment/   # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-11-cleanup/                                 # 11 files
│   │   │   │   ├── tasks/          # 3 files
│   │   │   │   │   ├── 3.1.md
│   │   │   │   │   ├── 4.1.md
│   │   │   │   │   └── 5.1.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-11-watch-scan/                              # 9 files
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── watch-scan/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-17-android-tv-layout-parity/                # 18 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── session.md
│   │   │   │   │   └── surveyor.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── android-tv-client/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 7 files
│   │   │   │   │   ├── 10.1.md
│   │   │   │   │   ├── 14.1.md
│   │   │   │   │   ├── 15.1.md
│   │   │   │   │   ├── 15.2.md
│   │   │   │   │   ├── 15.4.md
│   │   │   │   │   ├── 6.1.md
│   │   │   │   │   └── 9.2.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-20-tv-style-parity/                         # 14 files
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── session.md
│   │   │   │   │   └── wf-surveyor.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── android-tv-client/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 3 files
│   │   │   │   │   ├── 1.1.md
│   │   │   │   │   ├── 1.2.md
│   │   │   │   │   └── 1.3.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-26-tv-style-parity/                         # 14 files
│   │   │   │   ├── handoffs/       # 3 files
│   │   │   │   │   ├── session.md
│   │   │   │   │   ├── wf-qa.md
│   │   │   │   │   └── wf-reviewer.md
│   │   │   │   ├── specs/          # 1 files
│   │   │   │   │   └── android-tv-client/  # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 2 files
│   │   │   │   │   ├── 17.1.md
│   │   │   │   │   └── 19.1.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-27-android-tv-app/                          # 18 files
│   │   │   │   ├── contracts/      # 1 files
│   │   │   │   │   └── 7.1-wire-joints.md
│   │   │   │   ├── handoffs/       # 2 files
│   │   │   │   │   ├── session.md
│   │   │   │   │   └── wf-surveyor.md
│   │   │   │   ├── specs/          # 4 files
│   │   │   │   │   ├── android-app-delivery/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── android-tv-client/     # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── device-pairing/        # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── device-telemetry/      # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── tasks/          # 5 files
│   │   │   │   │   ├── 1.2.md
│   │   │   │   │   ├── 1.3.md
│   │   │   │   │   ├── 5.1.md
│   │   │   │   │   ├── 5.11.md
│   │   │   │   │   └── 5.5.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   └── tasks.md
│   │   │   ├── 2026-11-27-external-plugins/                        # 11 files
│   │   │   │   ├── specs/          # 3 files
│   │   │   │   │   ├── async-enrichment/      # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   ├── client-relayed-fetch/  # 1 files
│   │   │   │   │   │   └── spec.md
│   │   │   │   │   └── plugin-pipeline/       # 1 files
│   │   │   │   │       └── spec.md
│   │   │   │   ├── .openspec.yaml
│   │   │   │   ├── README.md
│   │   │   │   ├── close-out.md
│   │   │   │   ├── design.md
│   │   │   │   ├── integration.md
│   │   │   │   ├── proposal.md
│   │   │   │   ├── review.md
│   │   │   │   └── tasks.md
│   │   │   └── .gitkeep
│   │   ├── dynamic-metadata-filters/             # 10 files
│   │   │   ├── handoffs/       # 2 files
│   │   │   │   ├── session.md
│   │   │   │   └── wf-surveyor.md
│   │   │   ├── specs/          # 2 files
│   │   │   │   ├── library-facets/         # 1 files
│   │   │   │   │   └── spec.md
│   │   │   │   └── media-data-convention/  # 1 files
│   │   │   │       └── spec.md
│   │   │   ├── .openspec.yaml
│   │   │   ├── README.md
│   │   │   ├── design.md
│   │   │   ├── integration.md
│   │   │   ├── proposal.md
│   │   │   └── tasks.md
│   │   ├── transcode-lane/                       # 10 files
│   │   │   ├── specs/          # 1 files
│   │   │   │   └── packaged-playback/  # 1 files
│   │   │   │       └── spec.md
│   │   │   ├── tasks/          # 5 files
│   │   │   │   ├── 1.1.md
│   │   │   │   ├── 1.2.md
│   │   │   │   ├── 2.2.md
│   │   │   │   ├── 3.1.md
│   │   │   │   └── 4.1.md
│   │   │   ├── .openspec.yaml
│   │   │   ├── design.md
│   │   │   ├── proposal.md
│   │   │   └── tasks.md
│   │   └── tv-debug-overlay/                     # 2 files
│   │       ├── close-out.md
│   │       └── tasks.md
│   ├── schemas/     # 5 files
│   │   └── lite/  # 5 files
│   │       ├── templates/   # 4 files
│   │       │   ├── design.md
│   │       │   ├── proposal.md
│   │       │   ├── spec.md
│   │       │   └── tasks.md
│   │       └── schema.yaml
│   ├── specs/       # 29 files
│   │   ├── accounts/                # 1 files
│   │   │   └── spec.md
│   │   ├── android-tv-client/       # 1 files
│   │   │   └── spec.md
│   │   ├── artwork/                 # 1 files
│   │   │   └── spec.md
│   │   ├── async-enrichment/        # 1 files
│   │   │   └── spec.md
│   │   ├── client-relayed-fetch/    # 1 files
│   │   │   └── spec.md
│   │   ├── device-pairing/          # 1 files
│   │   │   └── spec.md
│   │   ├── display-naming/          # 1 files
│   │   │   └── spec.md
│   │   ├── global-search/           # 1 files
│   │   │   └── spec.md
│   │   ├── home-continue/           # 1 files
│   │   │   └── spec.md
│   │   ├── image-enrichment/        # 1 files
│   │   │   └── spec.md
│   │   ├── library-facets/          # 1 files
│   │   │   └── spec.md
│   │   ├── media-data-convention/   # 1 files
│   │   │   └── spec.md
│   │   ├── media-serving/           # 1 files
│   │   │   └── spec.md
│   │   ├── metadata-source-admin/   # 1 files
│   │   │   └── spec.md
│   │   ├── packaged-playback/       # 1 files
│   │   │   └── spec.md
│   │   ├── parser-display/          # 1 files
│   │   │   └── spec.md
│   │   ├── playback-progress/       # 1 files
│   │   │   └── spec.md
│   │   ├── plugin-admin/            # 1 files
│   │   │   └── spec.md
│   │   ├── plugin-pipeline/         # 1 files
│   │   │   └── spec.md
│   │   ├── recommendation-sorting/  # 1 files
│   │   │   └── spec.md
│   │   ├── release-name-parsing/    # 1 files
│   │   │   └── spec.md
│   │   ├── scan-library/            # 1 files
│   │   │   └── spec.md
│   │   ├── serial-library/          # 1 files
│   │   │   └── spec.md
│   │   ├── shikimori-enrichment/    # 1 files
│   │   │   └── spec.md
│   │   ├── tmdb-enrichment/         # 1 files
│   │   │   └── spec.md
│   │   ├── tv-mode/                 # 1 files
│   │   │   └── spec.md
│   │   ├── watch-scan/              # 1 files
│   │   │   └── spec.md
│   │   ├── web-ui/                  # 1 files
│   │   │   └── spec.md
│   │   └── .gitkeep
│   └── config.yaml
├── pkg/                 # 9 files
│   ├── releasename/  # 3 files
│   │   ├── parse.go
│   │   ├── parse_test.go
│   │   └── tags.go
│   └── sdk/          # 6 files
│       ├── doc.go
│       ├── metadata.go
│       ├── metadata_test.go
│       ├── scanner.go
│       ├── sdk_test.go
│       └── serve.go
├── plugins/             # 73 files
│   ├── base-scanner/    # 15 files
│   │   ├── doc.go
│   │   ├── ffprobe.go
│   │   ├── ffprobe_test.go
│   │   ├── helpers_test.go
│   │   ├── image.go
│   │   ├── image_test.go
│   │   ├── main.go
│   │   ├── pathguard.go
│   │   ├── pathguard_test.go
│   │   ├── pluginsvc.go
│   │   ├── qa_injection_test.go
│   │   ├── scanner.go
│   │   ├── scanner_test.go
│   │   ├── smoke_test.go
│   │   └── walk.go
│   ├── frame-grabber/   # 5 files
│   │   ├── ffmpeg.go
│   │   ├── grabber.go
│   │   ├── grabber_test.go
│   │   ├── main.go
│   │   └── pluginsvc.go
│   ├── image-enricher/  # 7 files
│   │   ├── doc.go
│   │   ├── enricher.go
│   │   ├── enricher_test.go
│   │   ├── exiftool.go
│   │   ├── exiftool_test.go
│   │   ├── main.go
│   │   └── pluginsvc.go
│   ├── serial-parser/   # 6 files
│   │   ├── main.go
│   │   ├── parser.go
│   │   ├── parser_test.go
│   │   ├── pluginsvc.go
│   │   ├── releasetags.go
│   │   └── serialparse.go
│   ├── serial-scanner/  # 10 files
│   │   ├── doc.go
│   │   ├── ffprobe.go
│   │   ├── helpers_test.go
│   │   ├── main.go
│   │   ├── pathguard.go
│   │   ├── pluginsvc.go
│   │   ├── scanner.go
│   │   ├── serial_test.go
│   │   ├── sidecar.go
│   │   └── walk.go
│   ├── shikimori/       # 13 files
│   │   ├── buildrequest_test.go
│   │   ├── convert.go
│   │   ├── convert_test.go
│   │   ├── doc.go
│   │   ├── main.go
│   │   ├── match_test.go
│   │   ├── pluginsvc.go
│   │   ├── search.go
│   │   ├── search_test.go
│   │   ├── seriesname.go
│   │   ├── seriesname_test.go
│   │   ├── source.go
│   │   └── upstream_test.go
│   ├── tmdb/            # 11 files
│   │   ├── buildrequest_test.go
│   │   ├── convert.go
│   │   ├── convert_test.go
│   │   ├── doc.go
│   │   ├── main.go
│   │   ├── match_test.go
│   │   ├── pluginsvc.go
│   │   ├── pluginsvc_test.go
│   │   ├── search.go
│   │   ├── search_test.go
│   │   └── source.go
│   └── tv-parser/       # 6 files
│       ├── doc.go
│       ├── main.go
│       ├── parser.go
│       ├── parser_test.go
│       ├── pluginsvc.go
│       └── tvparse.go
├── proto/               # 13 files
│   └── mellifera/  # 13 files
│       ├── common/    # 2 files
│       │   └── v1/  # 2 files
│       │       ├── common.pb.go
│       │       └── common.proto
│       ├── metadata/  # 5 files
│       │   └── v1/  # 5 files
│       │       ├── metadata.pb.go
│       │       ├── metadata.proto
│       │       ├── metadata_grpc.pb.go
│       │       ├── request_spec.pb.go
│       │       └── request_spec.proto
│       ├── plugin/    # 3 files
│       │   └── v1/  # 3 files
│       │       ├── plugin.pb.go
│       │       ├── plugin.proto
│       │       └── plugin_grpc.pb.go
│       └── scanner/   # 3 files
│           └── v1/  # 3 files
│               ├── scanner.pb.go
│               ├── scanner.proto
│               └── scanner_grpc.pb.go
├── scripts/             # 2 files
│   ├── dev.sh
│   └── tv_layout_probe.py
├── web/                 # 138 files
│   ├── src/                # 126 files
│   │   ├── components/  # 62 files
│   │   │   ├── admin/                   # 2 files
│   │   │   │   ├── BindingOptionsEditor.test.tsx
│   │   │   │   └── BindingOptionsEditor.tsx
│   │   │   ├── manage/                  # 5 files
│   │   │   │   ├── IdentifySeries.test.tsx
│   │   │   │   ├── IdentifySeries.tsx
│   │   │   │   ├── ManageActions.tsx
│   │   │   │   ├── PosterOverlay.test.tsx
│   │   │   │   └── PosterOverlay.tsx
│   │   │   ├── metadata/                # 9 files
│   │   │   │   ├── JsonValue.tsx
│   │   │   │   ├── ParserFooter.tsx
│   │   │   │   ├── ProvenanceBadge.tsx
│   │   │   │   ├── SourceCard.tsx
│   │   │   │   ├── StagesProgress.tsx
│   │   │   │   ├── Synopsis.test.tsx
│   │   │   │   ├── Synopsis.tsx
│   │   │   │   ├── ViewFields.tsx
│   │   │   │   └── metadata.test.tsx
│   │   │   ├── playback/                # 11 files
│   │   │   │   ├── AutoNext.test.tsx
│   │   │   │   ├── AutoNext.tsx
│   │   │   │   ├── Player.test.tsx
│   │   │   │   ├── Player.tsx
│   │   │   │   ├── PlayerHlsBuild.test.tsx
│   │   │   │   ├── PlayerLegend.test.tsx
│   │   │   │   ├── PlayerLegend.tsx
│   │   │   │   ├── SkipChip.test.tsx
│   │   │   │   ├── SkipChip.tsx
│   │   │   │   ├── autoNextPrefs.test.tsx
│   │   │   │   └── completedWrite.test.tsx
│   │   │   ├── ui/                      # 8 files
│   │   │   │   ├── alert.tsx
│   │   │   │   ├── badge.tsx
│   │   │   │   ├── button.tsx
│   │   │   │   ├── card.tsx
│   │   │   │   ├── input.tsx
│   │   │   │   ├── label.tsx
│   │   │   │   ├── select.tsx
│   │   │   │   └── table.tsx
│   │   │   ├── watch/                   # 2 files
│   │   │   │   ├── InfoColumn.test.tsx
│   │   │   │   └── InfoColumn.tsx
│   │   │   ├── ApkDownload.test.tsx
│   │   │   ├── ApkDownload.tsx
│   │   │   ├── Artwork.test.tsx
│   │   │   ├── Artwork.tsx
│   │   │   ├── DialogShell.test.tsx
│   │   │   ├── DialogShell.tsx
│   │   │   ├── FacetChips.test.tsx
│   │   │   ├── FacetChips.tsx
│   │   │   ├── Profile.test.tsx
│   │   │   ├── Profile.tsx
│   │   │   ├── RequireAuth.tsx
│   │   │   ├── SearchPalette.test.tsx
│   │   │   ├── SearchPalette.tsx
│   │   │   ├── Sidebar.test.tsx
│   │   │   ├── Sidebar.tsx
│   │   │   ├── ThemeToggle.tsx
│   │   │   ├── TvDebugOverlay.test.tsx
│   │   │   ├── TvDebugOverlay.tsx
│   │   │   ├── TvFocusRoot.test.tsx
│   │   │   ├── TvFocusRoot.tsx
│   │   │   ├── TvModeToggle.test.tsx
│   │   │   ├── TvModeToggle.tsx
│   │   │   ├── WatchedStates.test.tsx
│   │   │   ├── WatchedStates.tsx
│   │   │   └── states.tsx
│   │   ├── lib/         # 34 files
│   │   │   ├── api.test.ts
│   │   │   ├── api.ts
│   │   │   ├── artwork.test.ts
│   │   │   ├── auth.ts
│   │   │   ├── clampCssContract.test.ts
│   │   │   ├── density.test.ts
│   │   │   ├── density.ts
│   │   │   ├── document.test.ts
│   │   │   ├── document.ts
│   │   │   ├── focusWalker.test.ts
│   │   │   ├── focusWalker.ts
│   │   │   ├── naming.test.ts
│   │   │   ├── naming.ts
│   │   │   ├── nextup.test.ts
│   │   │   ├── nextup.ts
│   │   │   ├── overlayContract.test.ts
│   │   │   ├── playerShortcuts.test.ts
│   │   │   ├── playerShortcuts.ts
│   │   │   ├── queries.test.tsx
│   │   │   ├── queries.ts
│   │   │   ├── relay.test.ts
│   │   │   ├── relay.ts
│   │   │   ├── relayWorker.test.tsx
│   │   │   ├── relayWorker.ts
│   │   │   ├── skipSections.test.ts
│   │   │   ├── skipSections.ts
│   │   │   ├── subtitles.test.ts
│   │   │   ├── subtitles.ts
│   │   │   ├── tvCssContract.test.ts
│   │   │   ├── tvmode.test.ts
│   │   │   ├── tvmode.ts
│   │   │   ├── utils.ts
│   │   │   ├── watchedRows.test.ts
│   │   │   └── watchedRows.ts
│   │   ├── pages/       # 26 files
│   │   │   ├── admin/          # 16 files
│   │   │   │   ├── accounts/                # 3 files
│   │   │   │   │   ├── ExplainViewer.tsx
│   │   │   │   │   ├── GroupsPanel.tsx
│   │   │   │   │   └── UsersPanel.tsx
│   │   │   │   ├── Accounts.test.tsx
│   │   │   │   ├── Accounts.tsx
│   │   │   │   ├── AdminTabs.tsx
│   │   │   │   ├── Collections.test.tsx
│   │   │   │   ├── Collections.tsx
│   │   │   │   ├── Pairing.test.tsx
│   │   │   │   ├── Pairing.tsx
│   │   │   │   ├── PluginFailures.test.tsx
│   │   │   │   ├── PluginFailures.tsx
│   │   │   │   ├── Plugins.test.tsx
│   │   │   │   ├── Plugins.tsx
│   │   │   │   ├── Sources.test.tsx
│   │   │   │   └── Sources.tsx
│   │   │   ├── browse/         # 2 files
│   │   │   │   ├── ItemDetail.test.tsx
│   │   │   │   └── ItemDetail.tsx
│   │   │   ├── collections/    # 2 files
│   │   │   │   ├── Collection.test.tsx
│   │   │   │   └── Collection.tsx
│   │   │   ├── home/           # 2 files
│   │   │   │   ├── Home.test.tsx
│   │   │   │   └── Home.tsx
│   │   │   ├── pair/           # 2 files
│   │   │   │   ├── PairingEntry.test.tsx
│   │   │   │   └── PairingEntry.tsx
│   │   │   ├── Login.test.tsx
│   │   │   └── Login.tsx
│   │   ├── styles/      # 1 files
│   │   │   └── index.css
│   │   ├── types/       # 1 files
│   │   │   └── hls-light.d.ts
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .gitignore
│   ├── README.md
│   ├── devproxy.test.ts
│   ├── eslint.config.js
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   ├── tsconfig.node.json
│   └── vite.config.ts
├── .dockerignore
├── .env.example
├── .gitignore
├── .golangci.yml
├── .license-header.txt
├── Dockerfile
├── GLOSSARY.md
├── LICENSE
├── Makefile
├── NOTICE
├── README.md
├── buf.gen.yaml
├── buf.yaml
├── compose.yaml
├── go.mod
└── go.sum
```

## Agents

0 agent bodies in core/agents/ (frontmatter composed per platform):

## Skills

0 SKILL.md modules in core/skills/:

## Generated artifacts

- `.tmp/.source_map.json` — source map (files=723; auto-built on miss/stale by `wf index` consumers)
- `.tmp/.project_context.json` — project context (/analyze is its only writer): project=? kind=?

## File Counts

| directory | tracked files |
| --- | --- |
| .claude/ | 12 |
| .claude/projects/ | 1 |
| .claude/projects/-Users-aldfiar-projects-go-mellifera/ | 1 |
| .claude/projects/-Users-aldfiar-projects-go-mellifera/memory/ | 1 |
| .claude/skills/ | 11 |
| .claude/skills/adb-local/ | 3 |
| .claude/skills/go-clean-code/ | 1 |
| .claude/skills/mellifera-build/ | 6 |
| .claude/skills/mellifera-build/module-template/ | 4 |
| .claude/skills/mellifera-build/scripts/ | 1 |
| .claude/skills/mellifera-ui/ | 1 |
| .github/ | 1 |
| .github/workflows/ | 1 |
| .playwright-cli/ | 2 |
| android/ | 119 |
| android/apk/ | 1 |
| android/gradle/ | 2 |
| android/gradle/wrapper/ | 2 |
| android/src/ | 110 |
| android/src/main/ | 54 |
| android/src/main/java/ | 51 |
| android/src/main/java/tv/ | 51 |
| android/src/main/java/tv/mellifera/ | 51 |
| android/src/main/java/tv/mellifera/browse/ | 12 |
| android/src/main/java/tv/mellifera/diag/ | 7 |
| android/src/main/java/tv/mellifera/dpad/ | 2 |
| android/src/main/java/tv/mellifera/home/ | 2 |
| android/src/main/java/tv/mellifera/nav/ | 1 |
| android/src/main/java/tv/mellifera/net/ | 2 |
| android/src/main/java/tv/mellifera/pairing/ | 4 |
| android/src/main/java/tv/mellifera/playback/ | 7 |
| android/src/main/java/tv/mellifera/player/ | 3 |
| android/src/main/java/tv/mellifera/state/ | 1 |
| android/src/main/java/tv/mellifera/ui/ | 8 |
| android/src/main/res/ | 2 |
| android/src/main/res/values/ | 2 |
| android/src/test/ | 56 |
| android/src/test/java/ | 56 |
| android/src/test/java/android/ | 1 |
| android/src/test/java/android/os/ | 1 |
| android/src/test/java/tv/ | 55 |
| android/src/test/java/tv/mellifera/ | 55 |
| android/src/test/java/tv/mellifera/browse/ | 16 |
| android/src/test/java/tv/mellifera/browse/fixtures/ | 1 |
| android/src/test/java/tv/mellifera/diag/ | 5 |
| android/src/test/java/tv/mellifera/dpad/ | 2 |
| android/src/test/java/tv/mellifera/home/ | 2 |
| android/src/test/java/tv/mellifera/joint/ | 6 |
| android/src/test/java/tv/mellifera/nav/ | 1 |
| android/src/test/java/tv/mellifera/net/ | 2 |
| android/src/test/java/tv/mellifera/pairing/ | 4 |
| android/src/test/java/tv/mellifera/playback/ | 8 |
| android/src/test/java/tv/mellifera/state/ | 2 |
| android/src/test/java/tv/mellifera/ui/ | 5 |
| cmd/ | 38 |
| cmd/mellifera/ | 38 |
| docs/ | 12 |
| internal/ | 357 |
| internal/access/ | 5 |
| internal/api/ | 91 |
| internal/api/testdata/ | 3 |
| internal/api/testdata/golden/ | 3 |
| internal/art/ | 13 |
| internal/art/testdata/ | 1 |
| internal/art/testdata/golden/ | 1 |
| internal/browse/ | 7 |
| internal/enrich/ | 43 |
| internal/identity/ | 13 |
| internal/itest/ | 58 |
| internal/itest/externalstubbin/ | 3 |
| internal/itest/testdata/ | 1 |
| internal/itest/testdata/element-parser/ | 1 |
| internal/module/ | 6 |
| internal/naming/ | 6 |
| internal/orchestrator/ | 5 |
| internal/pack/ | 2 |
| internal/pairing/ | 3 |
| internal/plugin/ | 7 |
| internal/plugin/testdata/ | 1 |
| internal/plugin/testdata/fakeplugin/ | 1 |
| internal/recs/ | 3 |
| internal/refusal/ | 1 |
| internal/relay/ | 1 |
| internal/scan/ | 11 |
| internal/sourcestate/ | 1 |
| internal/store/ | 35 |
| internal/stream/ | 28 |
| internal/stream/testdata/ | 1 |
| internal/stream/testdata/golden/ | 1 |
| internal/watch/ | 6 |
| internal/web/ | 12 |
| internal/web/api/ | 2 |
| internal/web/dist/ | 3 |
| internal/web/dist/assets/ | 2 |
| openspec/ | 743 |
| openspec/changes/ | 708 |
| openspec/changes/2026-10-30-frontier-pinned-eviction/ | 4 |
| openspec/changes/2026-10-30-frontier-pinned-eviction/specs/ | 1 |
| openspec/changes/2026-10-30-frontier-pinned-eviction/specs/packaged-playback/ | 1 |
| openspec/changes/archive/ | 682 |
| openspec/changes/archive/2026-10-06-web-ui-phase-2/ | 7 |
| openspec/changes/archive/2026-10-06-web-ui-phase-2/specs/ | 1 |
| openspec/changes/archive/2026-10-06-web-ui-phase-2/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-08-serials-library/ | 7 |
| openspec/changes/archive/2026-10-08-serials-library/specs/ | 1 |
| openspec/changes/archive/2026-10-08-serials-library/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-08-web-ui-phase-3/ | 10 |
| openspec/changes/archive/2026-10-08-web-ui-phase-3/specs/ | 3 |
| openspec/changes/archive/2026-10-08-web-ui-phase-3/specs/playback-progress/ | 1 |
| openspec/changes/archive/2026-10-08-web-ui-phase-3/specs/scan-library/ | 1 |
| openspec/changes/archive/2026-10-08-web-ui-phase-3/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-09-media-preview/ | 8 |
| openspec/changes/archive/2026-10-09-media-preview/specs/ | 2 |
| openspec/changes/archive/2026-10-09-media-preview/specs/media-serving/ | 1 |
| openspec/changes/archive/2026-10-09-media-preview/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-09-packaged-playback/ | 10 |
| openspec/changes/archive/2026-10-09-packaged-playback/specs/ | 4 |
| openspec/changes/archive/2026-10-09-packaged-playback/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-10-09-packaged-playback/specs/media-serving/ | 1 |
| openspec/changes/archive/2026-10-09-packaged-playback/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-10-09-packaged-playback/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-10-element-pages/ | 9 |
| openspec/changes/archive/2026-10-10-element-pages/handoffs/ | 1 |
| openspec/changes/archive/2026-10-10-element-pages/specs/ | 2 |
| openspec/changes/archive/2026-10-10-element-pages/specs/parser-display/ | 1 |
| openspec/changes/archive/2026-10-10-element-pages/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-11-fix-episode-playback/ | 12 |
| openspec/changes/archive/2026-10-11-fix-episode-playback/handoffs/ | 4 |
| openspec/changes/archive/2026-10-11-fix-episode-playback/specs/ | 2 |
| openspec/changes/archive/2026-10-11-fix-episode-playback/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-10-11-fix-episode-playback/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-11-serial-watch-flow/ | 12 |
| openspec/changes/archive/2026-10-11-serial-watch-flow/handoffs/ | 2 |
| openspec/changes/archive/2026-10-11-serial-watch-flow/specs/ | 4 |
| openspec/changes/archive/2026-10-11-serial-watch-flow/specs/media-serving/ | 1 |
| openspec/changes/archive/2026-10-11-serial-watch-flow/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-10-11-serial-watch-flow/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-11-serial-watch-flow/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-11-video-item-pages/ | 10 |
| openspec/changes/archive/2026-10-11-video-item-pages/handoffs/ | 3 |
| openspec/changes/archive/2026-10-11-video-item-pages/specs/ | 1 |
| openspec/changes/archive/2026-10-11-video-item-pages/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-12-film-name-parsing/ | 10 |
| openspec/changes/archive/2026-10-12-film-name-parsing/handoffs/ | 2 |
| openspec/changes/archive/2026-10-12-film-name-parsing/specs/ | 2 |
| openspec/changes/archive/2026-10-12-film-name-parsing/specs/release-name-parsing/ | 1 |
| openspec/changes/archive/2026-10-12-film-name-parsing/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-12-serial/ | 9 |
| openspec/changes/archive/2026-10-12-serial-followups/ | 8 |
| openspec/changes/archive/2026-10-12-serial-followups/handoffs/ | 1 |
| openspec/changes/archive/2026-10-12-serial-followups/specs/ | 1 |
| openspec/changes/archive/2026-10-12-serial-followups/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-12-serial/handoffs/ | 2 |
| openspec/changes/archive/2026-10-12-serial/specs/ | 1 |
| openspec/changes/archive/2026-10-12-serial/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-12-unified-parser/ | 13 |
| openspec/changes/archive/2026-10-12-unified-parser/handoffs/ | 4 |
| openspec/changes/archive/2026-10-12-unified-parser/specs/ | 3 |
| openspec/changes/archive/2026-10-12-unified-parser/specs/parser-display/ | 1 |
| openspec/changes/archive/2026-10-12-unified-parser/specs/release-name-parsing/ | 1 |
| openspec/changes/archive/2026-10-12-unified-parser/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-13-continue-nextup-media/ | 13 |
| openspec/changes/archive/2026-10-13-continue-nextup-media/handoffs/ | 2 |
| openspec/changes/archive/2026-10-13-continue-nextup-media/specs/ | 5 |
| openspec/changes/archive/2026-10-13-continue-nextup-media/specs/media-serving/ | 1 |
| openspec/changes/archive/2026-10-13-continue-nextup-media/specs/playback-progress/ | 1 |
| openspec/changes/archive/2026-10-13-continue-nextup-media/specs/scan-library/ | 1 |
| openspec/changes/archive/2026-10-13-continue-nextup-media/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-13-continue-nextup-media/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-13-enrichment/ | 11 |
| openspec/changes/archive/2026-10-13-enrichment/handoffs/ | 2 |
| openspec/changes/archive/2026-10-13-enrichment/specs/ | 3 |
| openspec/changes/archive/2026-10-13-enrichment/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-10-13-enrichment/specs/plugin-pipeline/ | 1 |
| openspec/changes/archive/2026-10-13-enrichment/specs/shikimori-enrichment/ | 1 |
| openspec/changes/archive/2026-10-13-fix-truncated-scan-sweep/ | 11 |
| openspec/changes/archive/2026-10-13-fix-truncated-scan-sweep/handoffs/ | 3 |
| openspec/changes/archive/2026-10-13-fix-truncated-scan-sweep/specs/ | 2 |
| openspec/changes/archive/2026-10-13-fix-truncated-scan-sweep/specs/scan-library/ | 1 |
| openspec/changes/archive/2026-10-13-fix-truncated-scan-sweep/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-14-display-naming/ | 11 |
| openspec/changes/archive/2026-10-14-display-naming/handoffs/ | 2 |
| openspec/changes/archive/2026-10-14-display-naming/specs/ | 3 |
| openspec/changes/archive/2026-10-14-display-naming/specs/display-naming/ | 1 |
| openspec/changes/archive/2026-10-14-display-naming/specs/parser-display/ | 1 |
| openspec/changes/archive/2026-10-14-display-naming/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-14-preserve-enrichment-rescan/ | 9 |
| openspec/changes/archive/2026-10-14-preserve-enrichment-rescan/specs/ | 3 |
| openspec/changes/archive/2026-10-14-preserve-enrichment-rescan/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-10-14-preserve-enrichment-rescan/specs/scan-library/ | 1 |
| openspec/changes/archive/2026-10-14-preserve-enrichment-rescan/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-10-16-design/ | 7 |
| openspec/changes/archive/2026-10-16-design/specs/ | 1 |
| openspec/changes/archive/2026-10-16-design/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-20-plugin-admin-surfaces/ | 8 |
| openspec/changes/archive/2026-10-20-plugin-admin-surfaces/specs/ | 2 |
| openspec/changes/archive/2026-10-20-plugin-admin-surfaces/specs/plugin-admin/ | 1 |
| openspec/changes/archive/2026-10-20-plugin-admin-surfaces/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-20-plugin-title-enrichment/ | 11 |
| openspec/changes/archive/2026-10-20-plugin-title-enrichment/specs/ | 5 |
| openspec/changes/archive/2026-10-20-plugin-title-enrichment/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-10-20-plugin-title-enrichment/specs/display-naming/ | 1 |
| openspec/changes/archive/2026-10-20-plugin-title-enrichment/specs/metadata-source-admin/ | 1 |
| openspec/changes/archive/2026-10-20-plugin-title-enrichment/specs/shikimori-enrichment/ | 1 |
| openspec/changes/archive/2026-10-20-plugin-title-enrichment/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-22-media-data-convention/ | 9 |
| openspec/changes/archive/2026-10-22-media-data-convention/specs/ | 3 |
| openspec/changes/archive/2026-10-22-media-data-convention/specs/media-data-convention/ | 1 |
| openspec/changes/archive/2026-10-22-media-data-convention/specs/plugin-pipeline/ | 1 |
| openspec/changes/archive/2026-10-22-media-data-convention/specs/shikimori-enrichment/ | 1 |
| openspec/changes/archive/2026-10-23-device-pairing/ | 9 |
| openspec/changes/archive/2026-10-23-device-pairing/specs/ | 2 |
| openspec/changes/archive/2026-10-23-device-pairing/specs/device-pairing/ | 1 |
| openspec/changes/archive/2026-10-23-device-pairing/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-23-episode-titles/ | 10 |
| openspec/changes/archive/2026-10-23-episode-titles/specs/ | 3 |
| openspec/changes/archive/2026-10-23-episode-titles/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-10-23-episode-titles/specs/plugin-pipeline/ | 1 |
| openspec/changes/archive/2026-10-23-episode-titles/specs/shikimori-enrichment/ | 1 |
| openspec/changes/archive/2026-10-23-fix-episode-playback-start/ | 6 |
| openspec/changes/archive/2026-10-23-fix-episode-playback-start/handoffs/ | 2 |
| openspec/changes/archive/2026-10-23-identify-match-override/ | 11 |
| openspec/changes/archive/2026-10-23-identify-match-override/specs/ | 4 |
| openspec/changes/archive/2026-10-23-identify-match-override/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-10-23-identify-match-override/specs/metadata-source-admin/ | 1 |
| openspec/changes/archive/2026-10-23-identify-match-override/specs/plugin-pipeline/ | 1 |
| openspec/changes/archive/2026-10-23-identify-match-override/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-24-artwork/ | 11 |
| openspec/changes/archive/2026-10-24-artwork/specs/ | 4 |
| openspec/changes/archive/2026-10-24-artwork/specs/artwork/ | 1 |
| openspec/changes/archive/2026-10-24-artwork/specs/media-serving/ | 1 |
| openspec/changes/archive/2026-10-24-artwork/specs/shikimori-enrichment/ | 1 |
| openspec/changes/archive/2026-10-24-artwork/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-26-density-contract/ | 11 |
| openspec/changes/archive/2026-10-26-density-contract/contracts/ | 3 |
| openspec/changes/archive/2026-10-26-density-contract/specs/ | 1 |
| openspec/changes/archive/2026-10-26-density-contract/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-26-watch-flow-polish/ | 14 |
| openspec/changes/archive/2026-10-26-watch-flow-polish/contracts/ | 6 |
| openspec/changes/archive/2026-10-26-watch-flow-polish/specs/ | 1 |
| openspec/changes/archive/2026-10-26-watch-flow-polish/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-27-client-relayed-fetch/ | 22 |
| openspec/changes/archive/2026-10-27-client-relayed-fetch/contracts/ | 11 |
| openspec/changes/archive/2026-10-27-client-relayed-fetch/handoffs/ | 1 |
| openspec/changes/archive/2026-10-27-client-relayed-fetch/specs/ | 4 |
| openspec/changes/archive/2026-10-27-client-relayed-fetch/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-10-27-client-relayed-fetch/specs/client-relayed-fetch/ | 1 |
| openspec/changes/archive/2026-10-27-client-relayed-fetch/specs/plugin-admin/ | 1 |
| openspec/changes/archive/2026-10-27-client-relayed-fetch/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-27-fix-poster-legacy-placeholder-backfill/ | 13 |
| openspec/changes/archive/2026-10-27-fix-poster-legacy-placeholder-backfill/contracts/ | 4 |
| openspec/changes/archive/2026-10-27-fix-poster-legacy-placeholder-backfill/specs/ | 2 |
| openspec/changes/archive/2026-10-27-fix-poster-legacy-placeholder-backfill/specs/artwork/ | 1 |
| openspec/changes/archive/2026-10-27-fix-poster-legacy-placeholder-backfill/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-31-playback-capability-gate/ | 13 |
| openspec/changes/archive/2026-10-31-playback-capability-gate/specs/ | 2 |
| openspec/changes/archive/2026-10-31-playback-capability-gate/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-10-31-playback-capability-gate/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-31-playback-capability-gate/tasks/ | 4 |
| openspec/changes/archive/2026-10-31-playlist-token-propagation/ | 4 |
| openspec/changes/archive/2026-10-31-playlist-token-propagation/specs/ | 1 |
| openspec/changes/archive/2026-10-31-playlist-token-propagation/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-10-31-tv-playback-unblock/ | 13 |
| openspec/changes/archive/2026-10-31-tv-playback-unblock/specs/ | 2 |
| openspec/changes/archive/2026-10-31-tv-playback-unblock/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-10-31-tv-playback-unblock/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-10-31-tv-playback-unblock/tasks/ | 4 |
| openspec/changes/archive/2026-11-01-fix-hls-light-audio/ | 6 |
| openspec/changes/archive/2026-11-01-fix-reheal-eviction/ | 12 |
| openspec/changes/archive/2026-11-01-fix-reheal-eviction/specs/ | 1 |
| openspec/changes/archive/2026-11-01-fix-reheal-eviction/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-11-01-fix-reheal-eviction/tasks/ | 4 |
| openspec/changes/archive/2026-11-01-fix-tv-unblock-2/ | 14 |
| openspec/changes/archive/2026-11-01-fix-tv-unblock-2/specs/ | 2 |
| openspec/changes/archive/2026-11-01-fix-tv-unblock-2/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-11-01-fix-tv-unblock-2/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-01-fix-tv-unblock-2/tasks/ | 6 |
| openspec/changes/archive/2026-11-01-pack-manifest-audio/ | 13 |
| openspec/changes/archive/2026-11-01-pack-manifest-audio/specs/ | 1 |
| openspec/changes/archive/2026-11-01-pack-manifest-audio/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-11-01-pack-manifest-audio/tasks/ | 5 |
| openspec/changes/archive/2026-11-01-repack-descriptor-trigger/ | 3 |
| openspec/changes/archive/2026-11-01-repack-descriptor-trigger/specs/ | 1 |
| openspec/changes/archive/2026-11-01-repack-descriptor-trigger/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-11-02-fix-autodetect/ | 9 |
| openspec/changes/archive/2026-11-02-fix-autodetect/handoffs/ | 2 |
| openspec/changes/archive/2026-11-02-fix-autodetect/specs/ | 1 |
| openspec/changes/archive/2026-11-02-fix-autodetect/specs/tv-mode/ | 1 |
| openspec/changes/archive/2026-11-02-fix-tv-server-ua/ | 8 |
| openspec/changes/archive/2026-11-02-fix-tv-server-ua/handoffs/ | 2 |
| openspec/changes/archive/2026-11-02-fix-tv-server-ua/specs/ | 1 |
| openspec/changes/archive/2026-11-02-fix-tv-server-ua/specs/tv-mode/ | 1 |
| openspec/changes/archive/2026-11-02-tv-dpr-scaling/ | 9 |
| openspec/changes/archive/2026-11-02-tv-dpr-scaling/handoffs/ | 1 |
| openspec/changes/archive/2026-11-02-tv-dpr-scaling/specs/ | 1 |
| openspec/changes/archive/2026-11-02-tv-dpr-scaling/specs/tv-mode/ | 1 |
| openspec/changes/archive/2026-11-02-tv-mode/ | 9 |
| openspec/changes/archive/2026-11-02-tv-mode/handoffs/ | 1 |
| openspec/changes/archive/2026-11-02-tv-mode/specs/ | 1 |
| openspec/changes/archive/2026-11-02-tv-mode/specs/tv-mode/ | 1 |
| openspec/changes/archive/2026-11-03-recommendation-sorting/ | 10 |
| openspec/changes/archive/2026-11-03-recommendation-sorting/specs/ | 3 |
| openspec/changes/archive/2026-11-03-recommendation-sorting/specs/playback-progress/ | 1 |
| openspec/changes/archive/2026-11-03-recommendation-sorting/specs/recommendation-sorting/ | 1 |
| openspec/changes/archive/2026-11-03-recommendation-sorting/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-03-watched-states/ | 9 |
| openspec/changes/archive/2026-11-03-watched-states/specs/ | 2 |
| openspec/changes/archive/2026-11-03-watched-states/specs/recommendation-sorting/ | 1 |
| openspec/changes/archive/2026-11-03-watched-states/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-04-collections-ux/ | 11 |
| openspec/changes/archive/2026-11-04-collections-ux/specs/ | 3 |
| openspec/changes/archive/2026-11-04-collections-ux/specs/playback-progress/ | 1 |
| openspec/changes/archive/2026-11-04-collections-ux/specs/recommendation-sorting/ | 1 |
| openspec/changes/archive/2026-11-04-collections-ux/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-04-watched-toggle-label/ | 7 |
| openspec/changes/archive/2026-11-04-watched-toggle-label/specs/ | 1 |
| openspec/changes/archive/2026-11-04-watched-toggle-label/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/ | 20 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/contracts/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/ | 11 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/accounts/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/artwork/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/client-relayed-fetch/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/device-pairing/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/media-serving/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/metadata-source-admin/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/playback-progress/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/recommendation-sorting/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/scan-library/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/serial-library/ | 1 |
| openspec/changes/archive/2026-11-05-l6-accounts-access/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-05-watched-signal-refinement/ | 9 |
| openspec/changes/archive/2026-11-05-watched-signal-refinement/specs/ | 1 |
| openspec/changes/archive/2026-11-05-watched-signal-refinement/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-08-browse-scale/ | 14 |
| openspec/changes/archive/2026-11-08-browse-scale/contracts/ | 1 |
| openspec/changes/archive/2026-11-08-browse-scale/specs/ | 5 |
| openspec/changes/archive/2026-11-08-browse-scale/specs/global-search/ | 1 |
| openspec/changes/archive/2026-11-08-browse-scale/specs/home-continue/ | 1 |
| openspec/changes/archive/2026-11-08-browse-scale/specs/library-facets/ | 1 |
| openspec/changes/archive/2026-11-08-browse-scale/specs/recommendation-sorting/ | 1 |
| openspec/changes/archive/2026-11-08-browse-scale/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-08-eviction/ | 12 |
| openspec/changes/archive/2026-11-08-eviction/contracts/ | 1 |
| openspec/changes/archive/2026-11-08-eviction/specs/ | 3 |
| openspec/changes/archive/2026-11-08-eviction/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-11-08-eviction/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-11-08-eviction/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-09-home-rail/ | 14 |
| openspec/changes/archive/2026-11-09-home-rail/specs/ | 3 |
| openspec/changes/archive/2026-11-09-home-rail/specs/home-continue/ | 1 |
| openspec/changes/archive/2026-11-09-home-rail/specs/recommendation-sorting/ | 1 |
| openspec/changes/archive/2026-11-09-home-rail/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-09-home-rail/tasks/ | 3 |
| openspec/changes/archive/2026-11-09-tombstone-lifecycle/ | 18 |
| openspec/changes/archive/2026-11-09-tombstone-lifecycle/contracts/ | 6 |
| openspec/changes/archive/2026-11-09-tombstone-lifecycle/specs/ | 4 |
| openspec/changes/archive/2026-11-09-tombstone-lifecycle/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-11-09-tombstone-lifecycle/specs/playback-progress/ | 1 |
| openspec/changes/archive/2026-11-09-tombstone-lifecycle/specs/scan-library/ | 1 |
| openspec/changes/archive/2026-11-09-tombstone-lifecycle/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-10-fix-trash-rerename/ | 7 |
| openspec/changes/archive/2026-11-10-fix-trash-rerename/specs/ | 1 |
| openspec/changes/archive/2026-11-10-fix-trash-rerename/specs/packaged-playback/ | 1 |
| openspec/changes/archive/2026-11-10-plugin-options-ui/ | 9 |
| openspec/changes/archive/2026-11-10-plugin-options-ui/specs/ | 1 |
| openspec/changes/archive/2026-11-10-plugin-options-ui/specs/web-ui/ | 1 |
| openspec/changes/archive/2026-11-10-tmdb-enrichment/ | 11 |
| openspec/changes/archive/2026-11-10-tmdb-enrichment/specs/ | 3 |
| openspec/changes/archive/2026-11-10-tmdb-enrichment/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-11-10-tmdb-enrichment/specs/plugin-admin/ | 1 |
| openspec/changes/archive/2026-11-10-tmdb-enrichment/specs/tmdb-enrichment/ | 1 |
| openspec/changes/archive/2026-11-11-cleanup/ | 11 |
| openspec/changes/archive/2026-11-11-cleanup/tasks/ | 3 |
| openspec/changes/archive/2026-11-11-watch-scan/ | 9 |
| openspec/changes/archive/2026-11-11-watch-scan/specs/ | 1 |
| openspec/changes/archive/2026-11-11-watch-scan/specs/watch-scan/ | 1 |
| openspec/changes/archive/2026-11-17-android-tv-layout-parity/ | 18 |
| openspec/changes/archive/2026-11-17-android-tv-layout-parity/handoffs/ | 2 |
| openspec/changes/archive/2026-11-17-android-tv-layout-parity/specs/ | 1 |
| openspec/changes/archive/2026-11-17-android-tv-layout-parity/specs/android-tv-client/ | 1 |
| openspec/changes/archive/2026-11-17-android-tv-layout-parity/tasks/ | 7 |
| openspec/changes/archive/2026-11-20-tv-style-parity/ | 14 |
| openspec/changes/archive/2026-11-20-tv-style-parity/handoffs/ | 2 |
| openspec/changes/archive/2026-11-20-tv-style-parity/specs/ | 1 |
| openspec/changes/archive/2026-11-20-tv-style-parity/specs/android-tv-client/ | 1 |
| openspec/changes/archive/2026-11-20-tv-style-parity/tasks/ | 3 |
| openspec/changes/archive/2026-11-26-tv-style-parity/ | 14 |
| openspec/changes/archive/2026-11-26-tv-style-parity/handoffs/ | 3 |
| openspec/changes/archive/2026-11-26-tv-style-parity/specs/ | 1 |
| openspec/changes/archive/2026-11-26-tv-style-parity/specs/android-tv-client/ | 1 |
| openspec/changes/archive/2026-11-26-tv-style-parity/tasks/ | 2 |
| openspec/changes/archive/2026-11-27-android-tv-app/ | 18 |
| openspec/changes/archive/2026-11-27-android-tv-app/contracts/ | 1 |
| openspec/changes/archive/2026-11-27-android-tv-app/handoffs/ | 2 |
| openspec/changes/archive/2026-11-27-android-tv-app/specs/ | 4 |
| openspec/changes/archive/2026-11-27-android-tv-app/specs/android-app-delivery/ | 1 |
| openspec/changes/archive/2026-11-27-android-tv-app/specs/android-tv-client/ | 1 |
| openspec/changes/archive/2026-11-27-android-tv-app/specs/device-pairing/ | 1 |
| openspec/changes/archive/2026-11-27-android-tv-app/specs/device-telemetry/ | 1 |
| openspec/changes/archive/2026-11-27-android-tv-app/tasks/ | 5 |
| openspec/changes/archive/2026-11-27-external-plugins/ | 11 |
| openspec/changes/archive/2026-11-27-external-plugins/specs/ | 3 |
| openspec/changes/archive/2026-11-27-external-plugins/specs/async-enrichment/ | 1 |
| openspec/changes/archive/2026-11-27-external-plugins/specs/client-relayed-fetch/ | 1 |
| openspec/changes/archive/2026-11-27-external-plugins/specs/plugin-pipeline/ | 1 |
| openspec/changes/dynamic-metadata-filters/ | 10 |
| openspec/changes/dynamic-metadata-filters/handoffs/ | 2 |
| openspec/changes/dynamic-metadata-filters/specs/ | 2 |
| openspec/changes/dynamic-metadata-filters/specs/library-facets/ | 1 |
| openspec/changes/dynamic-metadata-filters/specs/media-data-convention/ | 1 |
| openspec/changes/transcode-lane/ | 10 |
| openspec/changes/transcode-lane/specs/ | 1 |
| openspec/changes/transcode-lane/specs/packaged-playback/ | 1 |
| openspec/changes/transcode-lane/tasks/ | 5 |
| openspec/changes/tv-debug-overlay/ | 2 |
| openspec/schemas/ | 5 |
| openspec/schemas/lite/ | 5 |
| openspec/schemas/lite/templates/ | 4 |
| openspec/specs/ | 29 |
| openspec/specs/accounts/ | 1 |
| openspec/specs/android-tv-client/ | 1 |
| openspec/specs/artwork/ | 1 |
| openspec/specs/async-enrichment/ | 1 |
| openspec/specs/client-relayed-fetch/ | 1 |
| openspec/specs/device-pairing/ | 1 |
| openspec/specs/display-naming/ | 1 |
| openspec/specs/global-search/ | 1 |
| openspec/specs/home-continue/ | 1 |
| openspec/specs/image-enrichment/ | 1 |
| openspec/specs/library-facets/ | 1 |
| openspec/specs/media-data-convention/ | 1 |
| openspec/specs/media-serving/ | 1 |
| openspec/specs/metadata-source-admin/ | 1 |
| openspec/specs/packaged-playback/ | 1 |
| openspec/specs/parser-display/ | 1 |
| openspec/specs/playback-progress/ | 1 |
| openspec/specs/plugin-admin/ | 1 |
| openspec/specs/plugin-pipeline/ | 1 |
| openspec/specs/recommendation-sorting/ | 1 |
| openspec/specs/release-name-parsing/ | 1 |
| openspec/specs/scan-library/ | 1 |
| openspec/specs/serial-library/ | 1 |
| openspec/specs/shikimori-enrichment/ | 1 |
| openspec/specs/tmdb-enrichment/ | 1 |
| openspec/specs/tv-mode/ | 1 |
| openspec/specs/watch-scan/ | 1 |
| openspec/specs/web-ui/ | 1 |
| pkg/ | 9 |
| pkg/releasename/ | 3 |
| pkg/sdk/ | 6 |
| plugins/ | 73 |
| plugins/base-scanner/ | 15 |
| plugins/frame-grabber/ | 5 |
| plugins/image-enricher/ | 7 |
| plugins/serial-parser/ | 6 |
| plugins/serial-scanner/ | 10 |
| plugins/shikimori/ | 13 |
| plugins/tmdb/ | 11 |
| plugins/tv-parser/ | 6 |
| proto/ | 13 |
| proto/mellifera/ | 13 |
| proto/mellifera/common/ | 2 |
| proto/mellifera/common/v1/ | 2 |
| proto/mellifera/metadata/ | 5 |
| proto/mellifera/metadata/v1/ | 5 |
| proto/mellifera/plugin/ | 3 |
| proto/mellifera/plugin/v1/ | 3 |
| proto/mellifera/scanner/ | 3 |
| proto/mellifera/scanner/v1/ | 3 |
| scripts/ | 2 |
| web/ | 138 |
| web/src/ | 126 |
| web/src/components/ | 62 |
| web/src/components/admin/ | 2 |
| web/src/components/manage/ | 5 |
| web/src/components/metadata/ | 9 |
| web/src/components/playback/ | 11 |
| web/src/components/ui/ | 8 |
| web/src/components/watch/ | 2 |
| web/src/lib/ | 34 |
| web/src/pages/ | 26 |
| web/src/pages/admin/ | 16 |
| web/src/pages/admin/accounts/ | 3 |
| web/src/pages/browse/ | 2 |
| web/src/pages/collections/ | 2 |
| web/src/pages/home/ | 2 |
| web/src/pages/pair/ | 2 |
| web/src/styles/ | 1 |
| web/src/types/ | 1 |
