# async-enrichment Specification

## Purpose
The async enrichment capability decouples metadata enrichment from scanning: scan persists items at `pending`, hands off via a post-drain notify, and a process-lifetime worker pool drains a derived queue of `(item, plugin)` work under per-item leases — with in-memory retry/backoff, a durable `enrichment_failures` ledger for loop-safety, and `ready`/`stale` lifecycle states. There is no queue table; pending work is derived from `items`, document namespaces, and the ledger. Seeded from docs/async-enrichment (shipped as feat(async-enrichment) Phase B1).

## Requirements

### Requirement: Non-blocking scan handoff
The system SHALL persist each discovered item with `status='pending'` during scan, call `Deps.Notify(libraryID)` exactly once after the scanner stream drains, and return the scan response without awaiting enrichment. The `scan.Result` response shape SHALL be unchanged; only timing changes.

#### Scenario: Scan returns before enrichment completes
- **WHEN** `POST /api/v1/libraries/{id}/scan` is called on a library with items
- **THEN** the response returns promptly after discovery + identify + persist with items at `pending`, and workers drain those items to `ready` in the background

### Requirement: Derived pending work set
The queue SHALL derive pending `(item, plugin)` tasks from existing data — the item row, the module bindings EFFECTIVELY ENABLED for the item's library (the binding's configured enabled flag AND the operator's module- and library-scope gates resolved per row), absent `sources.<plugin>` document namespaces, and the ledger — with no queue, claim, or lease table. Derivation SHALL skip pairs whose ledger `next_eligible_at` is in the future, and a cleared ledger row SHALL make its pair derivable again.

#### Scenario: Done and cooling pairs are not re-derived
- **WHEN** derivation runs against an item whose `tv-parser` namespace exists and a pair whose ledger cooldown has not elapsed
- **THEN** neither pair is enqueued; only sources with absent namespaces and no active cooldown are derived as pending

#### Scenario: A gated source is not derived

- **WHEN** derivation resolves the bindings for a row whose library carries a module-scope disable for one plugin and a library-scope disable for another
- **THEN** both gated sources are absent from the resolved set — no pair is enqueued for either, their document namespaces are untouched, and ungated sources derive exactly as before

<!-- wf:probe id=bae8da0f439049f0 -->
```bash
set -e
go test ./internal/enrich -run TestGateResolution -count=1
```
<!-- /wf:probe -->

### Requirement: Queueable-source rule (AuthMode)
The queue SHALL treat a source as queueable iff its binding `AuthMode != "CLIENT"`. Empty/local (e.g. `tv-parser`) and `SERVER` sources SHALL be queued; `CLIENT` sources SHALL be excluded from the background queue.

#### Scenario: CLIENT source excluded
- **WHEN** derivation considers a module binding with `AuthMode: CLIENT` (e.g. `kinopoisk`)
- **THEN** that source is not derived into pending work

### Requirement: Bounded worker pool
The queue SHALL feed derived items onto a bounded channel and drain it with a fixed pool of worker goroutines (default 4, env-overridable). A single source failure SHALL never abort the pool.

#### Scenario: Pool drains derived work
- **WHEN** a scan notifies the started queue of new pending items
- **THEN** pool workers claim and drain the items' queueable sources asynchronously to a terminal outcome

### Requirement: Per-item lease mutual exclusion

The queue SHALL hold at most one in-memory lease per `item_id` at a time,
serializing an item's sources in priority order while parallelizing across
items. Leases SHALL expire lazily (checked on dispatch/acquire probes) with
no sweeper goroutine and no lease writes to the database. A worker whose
source run outlasts the lease TTL SHALL renew the lease while the run
continues, so a live long run is never treated as dead mid-flight; renewal
ends when the run ends.

#### Scenario: Second worker blocked by held lease
- **WHEN** an item's lease is held by one worker and another dispatch considers the same item
- **THEN** the item is not dispatched again while the lease is held

<!-- wf:probe id=de7c950bedd00de7 -->
```bash
set -e
go test ./internal/enrich -run 'TestQueue_LeaseNoDouble|TestLeaseMap$'
```
<!-- /wf:probe -->

#### Scenario: Dead holder's lease reclaimed
- **WHEN** a lease's TTL has elapsed (e.g. its holder died) and a later dispatch probes it
- **THEN** the lease is treated as expired and the item is re-dispatchable

<!-- wf:probe id=eb2302f8cc5808e7 -->
```bash
set -e
go test ./internal/enrich -run 'TestQueue_LeaseNoDouble|TestLeaseMap$'
```
<!-- /wf:probe -->

#### Scenario: Long run renews its lease

- **WHEN** a source run lasts longer than the lease TTL and a concurrent dispatch considers the same item while the run is still going
- **THEN** the renewed lease blocks the concurrent dispatch for as long as the run lives, and the item becomes re-dispatchable only after the run ends

<!-- wf:probe id=4bf96963522b5ebc -->
```bash
set -e
go test ./internal/enrich -run TestLeaseMap
```
<!-- /wf:probe -->

### Requirement: Per-source retry with backoff
The worker SHALL wrap each source run in a bounded retry loop: transient failures SHALL requeue in-memory with exponential backoff up to `MaxAttempts` (default 3). Success SHALL short-circuit the loop.

#### Scenario: Transient failure retries then recovers
- **WHEN** a source RPC fails transiently and succeeds on a later attempt
- **THEN** the source completes without a terminal outcome being recorded

### Requirement: Enrichment-failures ledger (loop-safety)

The store SHALL persist terminal source outcomes to the `enrichment_failures`
ledger via `RecordFailure` (upsert on `(item_id, plugin_id)`), `ClearFailure`,
and `ListFailures`. Writes SHALL occur on terminal failure — `exhausted`
(retries spent, doubling cooldown capped at a max), `no_data` (flat cooldown),
or `pack_failed` (a failed packaging run on the `__streams__` lane, flat
cooldown with no doubling) — and at a client-relay handoff: `relayed` (a flat
cooldown, default 10 minutes, no doubling — the pair stays quiet while the
relay job lives). A `relayed` row SHALL clear when the relay job completes so
the pair re-derives, and SHALL become terminal `exhausted` with the standard
doubling schedule after the relay's give-up budget (three relay rounds). No
per-claim or on-success writes occur beyond these.

#### Scenario: Exhausted source terminally fails to ledger
- **WHEN** a source fails through all `MaxAttempts` backoff rounds
- **THEN** an `exhausted` ledger row is recorded with a future `next_eligible_at`, derivation skips the pair until eligibility, and no infinite retry loop occurs

<!-- wf:probe id=4bcdfd9bb8cf9188 -->
```bash
set -e
go test ./internal/enrich -run TestQueue_RetryToLedger
```
<!-- /wf:probe -->

#### Scenario: Reset on success
- **WHEN** a `(item, plugin)` pair with an existing ledger row eventually succeeds
- **THEN** the row is deleted and the pair becomes derivable again

<!-- wf:probe id=c28a961b6d43b2c8 -->
```bash
set -e
go test ./internal/enrich -run TestQueue_ResetOnSuccess
```
<!-- /wf:probe -->

#### Scenario: Failed pack cools down flat

- **WHEN** a packaging run fails terminally, then fails again shortly after an explicit play-time retry
- **THEN** each failure records a `pack_failed` ledger row under `__streams__` with a flat 30-day cooldown — no doubling across repeated failures — and the item is not re-enqueued for packaging until the cooldown elapses or play requests retry again

<!-- wf:probe id=951501b58d2cba69 -->
```bash
set -e
go test ./internal/enrich -run TestStreamsLane
```
<!-- /wf:probe -->

#### Scenario: A relay handoff cools flat and clears on completion

- **WHEN** a queueable source's fetch fails with a network-class error and the
  request plan hands off to the relay queue, then the claimed client posts a
  successful result
- **THEN** the ledger row for the pair reads `relayed` with a flat ~10-minute
  eligibility while the job lives — derivation skips the pair — and after the
  result lands the row is cleared so the pair re-derives and consumes the
  stored response

<!-- wf:probe id=7c1e4d20a95b3f16 -->
```bash
set -e
go test ./internal/enrich -run 'TestRelayEnqueue|TestRelayIngest' -count=1
```
<!-- /wf:probe -->

#### Scenario: Three failed relay rounds land terminal exhausted

- **WHEN** three consecutive relay jobs for a pair end without a usable
  result
- **THEN** the ledger row becomes terminal `exhausted` with the standard
  doubling schedule — the pair cools long and derivation stays quiet until
  eligibility or an explicit re-enrichment

<!-- wf:probe id=3f9b82c6de104a77 -->
```bash
set -e
go test ./internal/enrich -run TestRelayIngest -count=1
```
<!-- /wf:probe -->

### Requirement: Restart resume without lost or looping work
The queue's in-memory state (channel, leases, retry counters) SHALL be discarded on shutdown; pending work SHALL survive in `items` + namespaces + the ledger. On every `Start`, the pool SHALL re-derive pending work and SHALL NOT re-derive pairs within ledger cooldown. `Start` SHALL be re-entrant after `Stop`.

#### Scenario: Restart re-derives pending, skips cooling pairs
- **WHEN** the core restarts with items at `pending` and an exhausted pair within its cooldown
- **THEN** pending items are re-derived and drained, while the cooling pair stays skipped until its `next_eligible_at` elapses

### Requirement: Lifecycle states ready and stale

The lifecycle state machine SHALL accept `pending --settled--> ready`, `parsed --settled--> ready`, and `enriched --settled--> ready` — settlement fires when all of the item's queueable sources are terminal (namespace written, in-ledger-cooldown, or ran-but-produced-no-work), regardless of whether any source succeeded — plus `* --stale--> stale`, `stale --rehydrate--> pending`, and SHALL exercise `failed --retry--> pending`. Source success gates ONLY the `--enriched-->` advancement; a chain whose every source ends terminal-but-unsuccessful settles from the in-flight status it holds instead of freezing there, while a still-progressing chain — any queueable source with neither a namespace, a ledger row, nor a recorded attempt — never settles. A re-scan SHALL drive `* --stale--> stale` only when the row's parsed identity changed since its last good scan; a re-scan whose parsed identity is unchanged — ffprobe-only drift included — SHALL preserve the prior status and the row's derived namespaces, so an enriched library keeps its anchors across rescans and re-enriches only on real identity change (the streams lane still drops streams on ffprobe drift per packaged-playback). An explicit source re-enrichment SHALL additionally accept `ready --refresh--> pending` and `enriched --refresh--> pending`, applied to exactly the rows whose namespaces the sweep stripped, so `pending` stays a truthful will-fetch signal (today a refresh can never move a status). Illegal transitions (e.g. `ready --parsed-->`) SHALL be rejected; new statuses SHALL list via the unchanged `GET /api/v1/items?status=` passthrough.

#### Scenario: Item settles to ready after drain
- **WHEN** every queueable source of an enriched item reaches a terminal outcome (namespace written, in cooldown, or ran-but-produced-no-work)
- **THEN** the item advances to `ready` and is listable via `?status=ready`

#### Scenario: Terminal-unsuccessful chains settle to ready
- **WHEN** an in-flight item's every queueable source ends terminal-but-unsuccessful — every Match declines (skipped, no ledger), a success commits an empty namespace (`no_data` ledger cooldown), or attempts exhaust into the ledger
- **THEN** the item settles to `ready` from the in-flight status it holds (`pending` or `parsed`) instead of freezing there, and is listable via `?status=ready`

#### Scenario: A still-progressing chain does not settle
- **WHEN** any queueable source still has genuine pending work — neither a namespace, a ledger row, nor a recorded attempt
- **THEN** the item keeps its in-flight status (not `ready`), and the success-gated advancement to `enriched` is unchanged for chains with at least one success

#### Scenario: Changed file re-scan marks stale
- **WHEN** a re-scan detects a file's parsed identity changed since its last good scan
- **THEN** the item advances `stale → pending` for re-enrichment, while a re-scan whose parsed identity is unchanged — including ffprobe-only drift — preserves the prior status and the derived namespaces (a `ready` item is not regressed)

#### Scenario: Failed item retried
- **WHEN** an item is `failed` (e.g. cancelled context) and the next derive pass runs
- **THEN** the item transitions `failed → pending` and is re-enqueued

#### Scenario: Explicit re-enrich flips stripped rows to pending

- **WHEN** a re-enrichment sweep strips a `ready` (or `enriched`) row's `shikimori` namespace and the derivation re-runs for it
- **THEN** the stripped row's status is `pending` while its work drains, and rows the sweep did not strip keep their prior status

### Requirement: Pool-wide SQLite busy timeout
The store SHALL configure a pool-wide `busy_timeout` (5s) in its DSN so concurrent writers (scan `PutItem`, API reads, queue writes) do not fail on lock contention.

#### Scenario: Concurrent writers coexist
- **WHEN** the queue writes documents while scan persists items and the API serves reads
- **THEN** writers wait out brief locks instead of erroring

### Requirement: Env configuration with safe fallback
Queue knobs (workers, max attempts, lease TTL, backoff, exhausted/no-data cooldowns, cooldown cap) SHALL be env-overridable with arch defaults. A missing, empty, or malformed value SHALL fall back to the default and log a warning; startup SHALL NOT abort on an enrich knob.

#### Scenario: Malformed knob falls back
- **WHEN** an enrich env var is set to a malformed value at startup
- **THEN** the default is used, a warning is logged, and the queue starts normally

### Requirement: Additive refactor — contracts preserved
The async migration SHALL be dispatch-only: the plugin RPC contract, SDK surface, `plugins/tv-parser`, API endpoints, and `scan.Result` shape SHALL be unchanged, and the synchronous `enrich.Enrich` per-item entry SHALL be preserved (deprecate-don't-delete) as the worker-internal chain body.

#### Scenario: Plugin and API surface unbroken
- **WHEN** the B1 refactor is inspected at the wire level
- **THEN** no proto, SDK symbol, plugin, or API endpoint changed, and `func Enrich(` remains present in `internal/enrich`

### Requirement: Packaging work rides the enrichment queue

Video packaging jobs SHALL dispatch through the async enrichment queue as a
dedicated lane keyed `__streams__` — plugin-id-like, implemented in its own
file, flowing through the same per-item leases, retries, and failure ledger
as metadata sources. The lane SHALL NOT participate in metadata-completion
semantics: derivation of metadata sources, item lifecycle states, and
metadata namespace completion are untouched by packaging work. Ledger rows
recorded under `__streams__` SHALL be exempt from any future
unregistered-plugin purge.

#### Scenario: Packaging job drains with lease and ledger semantics

- **WHEN** a packaging job is enqueued for an item and the queue drains it
- **THEN** the item's lease is held for the duration of the run, a terminal packaging failure records a ledger row under `__streams__`, and the item's metadata completion is unaffected

<!-- wf:probe id=05847a1e4d6f6b44 -->
```bash
set -e
go test ./internal/enrich -run TestStreamsLane
```
<!-- /wf:probe -->

#### Scenario: Packaging work never moves lifecycle states

- **WHEN** a packaging job runs to completion, and separately to terminal failure, on an item that is settled `ready`
- **THEN** the item's status and metadata namespaces are exactly as they were before each run

<!-- wf:probe id=dd9284dc315629b2 -->
```bash
set -e
go test ./internal/enrich -run TestStreamsLane
```
<!-- /wf:probe -->

#### Scenario: Lane joint round trip under failure, long runs, and re-scan

- **WHEN** the pipeline is exercised end to end with a packaging run that fails terminally, a packaging run injected to outlast the lease TTL, and a re-scan of a file whose base is unchanged and whose item carries packaged state
- **THEN** the failure cools down flat in the ledger, the long run's renewed lease blocks concurrent dispatch until the run ends, and the re-scan carries the packaged state forward

<!-- wf:probe id=4c95d3b2b0ed233c -->
```bash
set -e
command -v ffmpeg >/dev/null || { echo "ffmpeg is required to verify the pack lane"; exit 1; }
go test ./internal/itest -run TestStreamsJoint
```
<!-- /wf:probe -->

### Requirement: Explicit source re-enrichment

The queue SHALL expose `ReenrichSource(ctx, libraryID, pluginID, rowIDs...)`
for an explicit, operator-triggered refresh of one plugin's namespace: for
each scoped row, acquired under that row's own lease (non-blocking, the
same primitive the workers use), it SHALL purge `doc.sources.<pluginID>`,
the `_provenance` entries with `plugin_id == pluginID`, and the `_view`
entries with `source == pluginID`, then persist. The purge SHALL NEVER
touch `doc.identifiers` (the id anchor) or any other plugin's namespace,
and SHALL be structurally unable to reach `title_overrides` (a separate
control table). Explicit rowIDs naming a SERIES row SHALL scope that row's
episode items as well — a routed `sources.<pluginID>` on an episode
document is the series run's side-output and refreshes with the series'
strip; a whole-library sweep already scopes every item and series row
carrying the plugin's namespace. It SHALL call `ClearFailure` for the swept
plugin on every stripped row (the cooldown bypass for explicit actions —
automatic paths never bypass). Rows skipped because a worker held the lease
SHALL be counted and re-attempted in one bounded retry pass (persist is
unconditional on the worker path, so an unleased strip can otherwise be
silently resurrected by an in-flight worker). It SHALL return the counts
{stripped, deferred} and then notify the library so the existing
derivation re-runs the stripped pairs through the unchanged namespace
gates — no predicate extension, no new trigger machinery.

#### Scenario: Re-enrich strips the plugin namespace and re-derives

- **WHEN** a row carries `sources.shikimori` with its `_provenance` and `_view` entries plus identifiers, and ReenrichSource runs for plugin `shikimori` followed by a derive pass
- **THEN** the shikimori namespace, its `_provenance` entries, and its `_view` entries are gone, `identifiers` and other plugins' namespaces survive, and the pair re-enriches (a fresh namespace lands)

<!-- wf:probe id=914b286412f19be1 -->
```bash
set -e
go test ./internal/enrich -run TestReenrichSource
```
<!-- /wf:probe -->

#### Scenario: Lease-held rows are retried once and counted, never silently stripped

- **WHEN** a worker holds a scoped row's lease while the sweep runs
- **THEN** the row is counted as deferred, one bounded retry pass re-attempts it, and a row that stays lease-held keeps its namespace intact

<!-- wf:probe id=5e2a4dc4f670dd6f -->
```bash
set -e
go test ./internal/enrich -run TestReenrichSource
```
<!-- /wf:probe -->

#### Scenario: Re-enrich clears the plugin's ledger cooldown

- **WHEN** a scoped pair sits in the failures ledger within its cooldown when the sweep strips it
- **THEN** the ledger row for that plugin is cleared so derivation re-derives the pair immediately, while other plugins' ledger rows keep their cooldowns

<!-- wf:probe id=3d8fea4521127fa9 -->
```bash
set -e
go test ./internal/enrich -run TestReenrichSource
```
<!-- /wf:probe -->

#### Scenario: A series strip cascades to its routed episode titles

- **WHEN** ReenrichSource names a series row for plugin `shikimori` while
that series' episode documents carry routed `sources.shikimori` titles
- **THEN** the episode documents' shikimori namespaces, `_provenance`, and
`_view` entries strip alongside the series row's, identifiers and other
plugins' namespaces survive on every stripped row, and the notified library
re-derives so the fresh series run rewrites the titles

<!-- wf:probe id=a8b4d13d3800d62a -->
```bash
set -e
go test ./internal/enrich -run TestReenrichSourceSeriesCascade -count=1
```
<!-- /wf:probe -->

#### Scenario: Joint round trip — an enriched row re-enriches through the real chain

- **WHEN** a library item enriched by the shikimori plugin over a stub HTTP upstream (paced by the per-plugin fetch gate) is re-enriched via ReenrichSource and the running queue drains it
- **THEN** a fresh fetch runs against the stub upstream, a fresh namespace lands, and a prior failure ledger row for the pair is gone

<!-- wf:probe id=c15847567fe4d92a -->
```bash
set -e
go test ./internal/itest -run TestShikimoriJoint
```
<!-- /wf:probe -->

#### Scenario: A failed explicit re-run cools down flat

- **WHEN** a pair re-enriched by an explicit refresh fails terminally, then fails terminally again after a further explicit refresh
- **THEN** each failure records a fresh ledger cooldown at the flat schedule — no doubling across explicit retries — after a full in-memory retry budget, while automatically-triggered failures keep the standard doubling schedule

<!-- wf:probe id=1773ffc2a915df71 -->
```bash
set -e
go test ./internal/enrich -run TestReenrichFlatCooldown
```
<!-- /wf:probe -->

### Requirement: Fresh-boot library registration

On `Start`, the queue SHALL seed its known-library registry from the
store's library list when the in-memory registry is empty, so the initial
derivation sweep covers libraries whose items were persisted by a previous
process (today the sweep only sees libraries registered in this process by
a scan, which makes the restart sweep vacuous on a fresh boot).

#### Scenario: Boot sweep covers libraries persisted before the process started

- **WHEN** the core starts against a store holding items at `pending` from a previous run, with no scan having run in this process
- **THEN** the initial sweep derives and drains those items' pending work

<!-- wf:probe id=8d88afe40e771705 -->
```bash
set -e
go test ./internal/enrich -run TestBootSweep
```
<!-- /wf:probe -->

### Requirement: Parser changes wake derivation

After a successful item-parser attachment or clearing, the api SHALL
invoke a nil-safe `Deps.OnParsersChanged` closure for the affected
library, and the process wiring SHALL connect it to the queue's library
notification, so attached (or removed) parser sources join or leave
derivation without a rescan.

#### Scenario: Attaching parsers enqueues newly-applicable sources without a rescan

- **WHEN** parsers are attached to a library's items through the parser API and the queue is running
- **THEN** the newly-applicable sources are derived and drained without any scan call

<!-- wf:probe id=c307d6069013f76b -->
```bash
set -e
go test ./internal/api -run ParsersChanged
```
<!-- /wf:probe -->

### Requirement: Re-enrichment admin API

The admin API SHALL expose re-enrichment as Deps-closure endpoints
(nil-safe, cmd-wired — the api package stays free of enrich/plugin
imports): `POST /api/v1/libraries/{id}/refresh` with body `{plugin_id`
required, `row_ids?}` returns `202 {queued, stripped, deferred}` on
acceptance; `409` with a `refresh_in_flight` error when a whole-library
sweep for that library is already in flight (per-row refreshes bypass the
guard); `400` for an unknown plugin; `404` for unknown rows. Omitting
`row_ids` means a whole-library sweep. `GET
/api/v1/libraries/{id}/enrich/preview?plugin_id=…` returns `{matches,
pending, cooling, versions}` computed on demand from the stored documents
and the ledger — the consent surface where `versions` is a histogram over
`_provenance` plugin versions (drift is computed, never stored). `GET
/api/v1/enrich/failures` returns the ledger rows with best-effort
`row_kind`/`title` resolved handler-side; rows whose entity is gone from
both tables render `row_kind: "gone"` and are never filtered
(loop-safety rows must stay visible). A plugin version change alone SHALL
trigger nothing automatic — no sweep on any automatic path — so the
preview histogram is the only drift surface until an operator opts in.

#### Scenario: Whole-library refresh returns 202 with counts

- **WHEN** POST /libraries/{id}/refresh names a loaded plugin on a library with enriched rows and no sweep in flight
- **THEN** the response is 202 carrying the strip counts, the stripped rows re-derive, and their statuses move to `pending` while the work drains

<!-- wf:probe id=14f57c1338b8878b -->
```bash
set -e
go test ./internal/api -run LibraryRefresh
```
<!-- /wf:probe -->

#### Scenario: A refresh while a library sweep is in flight returns 409

- **WHEN** a second whole-library refresh arrives while the first sweep for that library is still in flight
- **THEN** the second request gets 409 with a `refresh_in_flight` error, while a per-row refresh (explicit `row_ids`) is not blocked by the guard

<!-- wf:probe id=882854f018329a8b -->
```bash
set -e
go test ./internal/api -run LibraryRefresh
```
<!-- /wf:probe -->

#### Scenario: Unknown plugin or unknown rows are rejected 400/404

- **WHEN** a refresh names a plugin that is not loaded, or `row_ids` naming rows that do not exist in the library
- **THEN** the unknown plugin request gets 400 and the unknown-rows request gets 404, with neither triggering a strip

<!-- wf:probe id=68c80bb605095f04 -->
```bash
set -e
go test ./internal/api -run LibraryRefresh
```
<!-- /wf:probe -->

#### Scenario: Preview reports the consent state for a plugin

- **WHEN** GET /libraries/{id}/enrich/preview?plugin_id=shikimori runs on a library where some rows carry the namespace at mixed plugin versions and one pair sits in the ledger
- **THEN** the response counts matches (namespaced rows), pending (derivable rows), cooling (ledger-held rows), and a `versions` histogram over the `_provenance` plugin versions

<!-- wf:probe id=3d01781627b5cdf6 -->
```bash
set -e
go test ./internal/api -run EnrichPreview
```
<!-- /wf:probe -->

#### Scenario: Version bump alone triggers nothing automatic

- **WHEN** the shikimori plugin binary is replaced with a higher plugin version and the core restarts, with scan, boot, and derivation paths all running
- **THEN** no stored document changes and no sweep starts on any automatic path — the only observable drift is the preview's versions histogram, until an operator explicitly refreshes

UNPROBEABLE — absence of behavior across all automatic paths is a
judgment call confirmed by inspection at the gate, not a single
mechanical probe.

#### Scenario: Failures endpoint lists ledger rows including gone rows

- **WHEN** GET /api/v1/enrich/failures runs with the ledger holding rows for a live item, a live series, and an entity deleted from both tables
- **THEN** all three render — the live rows with their best-effort title and row kind, and the deleted entity as `row_kind: "gone"` — and none is filtered out

<!-- wf:probe id=db7696a0a33a97ab -->
```bash
set -e
go test ./internal/api -run EnrichFailures
```
<!-- /wf:probe -->

#### Scenario: The re-enrichment closures are process-wired nil-safe

- **WHEN** the cmd wiring constructs the pacing gate, the refresh closure (owning the per-library whole-sweep in-flight guard), the preview closure, and the parser-changed hook, and `make build && go vet ./cmd/...` runs from the repo root
- **THEN** the gate exits 0 node-free with the closures wired and no api→enrich/plugin import introduced

<!-- wf:probe id=2e87e40f064499a3 -->
```bash
set -e
make build && go vet ./cmd/...
```
<!-- /wf:probe -->

### Requirement: Operator source gating wakes derivation

Setting a gate (module scope or library scope) to enabled SHALL wake derivation
for the affected libraries through the queue's existing `Notify` — no rescan,
no new lifecycle transitions, no stored-state rewrite; rows already carrying
the source's namespace SHALL derive nothing. Disabling a source SHALL wake
nothing. Drain and settle SHALL consume ONE gate resolution per (pass, row): a
gate flip landing mid-drain SHALL NOT flip the settle verdict until the next
pass, and the extras' synthesized default bindings SHALL pass through the same
resolution as configured ones.

#### Scenario: Enable wakes derivation without a rescan

- **WHEN** a disabled source is re-enabled and the queue wake runs
- **THEN** rows lacking the source's namespace derive it through the normal chain with no scan call, and rows already carrying the namespace derive nothing for that source

<!-- wf:probe id=de17e2ba196a1bbf -->
```bash
set -e
go test ./internal/enrich -run TestGateDerivation -count=1
```
<!-- /wf:probe -->

#### Scenario: Drain and settle share one resolution per pass

- **WHEN** a gate disable lands between a row's drain decision and its settle check within the same pass
- **THEN** the pass settles on the resolution taken at drain — the row is not re-queued for the source mid-pass — and the flip takes effect on the next pass

<!-- wf:probe id=2ba564501bad907f -->
```bash
set -e
go test ./internal/enrich -run TestSettleGateParity -count=1
```
<!-- /wf:probe -->

#### Scenario: Disable wakes nothing

- **WHEN** a source's gate flips to disabled
- **THEN** no derivation wake is scheduled by that write and no pair for that source enters the queue; the source becomes dormant on the next wake some other event causes

UNPROBEABLE — negative wake-absence over async timing is a judgment call, not
machine-checkable in a probe; accepted at review inspection.

### Requirement: Series identify override

The admin API SHALL expose `PUT /api/v1/series/{id}/identify` with body
`{source_id, external_id}` (both required non-empty strings) as a
Deps-closure endpoint (nil-safe, cmd-wired — the api package stays free of
enrich/plugin imports). The action SHALL run under the row's own lease and
SHALL: write the picked id into the series document's
`identifiers.<source_id>_id` key, OVERWRITING the previous anchor (a
replaced id has no reader once the operator has confirmed the replacement);
then run the same explicit strip as ReenrichSource for that source's
namespace — a purge that never touches `identifiers` or any other plugin's
namespace — and notify the library so derivation re-runs the pair. The
stored anchor makes that run id-anchored, so the next fetch fetches BY the
picked id (the by-id template already exists in the plugin). The action
SHALL clear the source's ledger cooldown for the row like every explicit
action and SHALL answer `202` with `{queued, stripped, deferred}`. A row
whose lease is held SHALL be reported deferred with NOTHING written. An
unknown series SHALL be `404`, an unknown or non-search source `400`, a
malformed or empty-field body `400` — in every error case nothing is
written. The action SHALL NOT modify any title-bearing namespace nor the
stored title override: the display name composes byte-identically before
and after.

#### Scenario: Identify re-anchors and the next run fetches by the picked id

- **WHEN** the identify action lands `{shikimori, 15041}` on a series whose
identifiers anchor a different id
- **THEN** the stored identifiers carry `shikimori_id` 15041, the shikimori
namespace is stripped and re-derived, and the re-derived run's Match is
anchored on 15041 — the id lookup, not a title search
<!-- wf:probe id=91da05fc3b0902ba -->
```bash
set -e
go test ./internal/enrich -run TestIdentifySeries -count=1
```
<!-- /wf:probe -->

#### Scenario: The display name and title state stay byte-identical

- **WHEN** identify lands on a series carrying a stored title override and
enriched title namespaces
- **THEN** the title_overrides row, the document's title-bearing namespaces,
and the composed display name read back byte-identical
<!-- wf:probe id=80282767bd6fda29 -->
```bash
set -e
go test ./internal/enrich -run TestIdentifySeries -count=1
```
<!-- /wf:probe -->

#### Scenario: A busy row is deferred with nothing written

- **WHEN** the row's lease is held by a worker while identify runs
- **THEN** the answer reports deferred 1, the document is byte-identical —
no anchor write and no strip — and a retry after the lease frees lands
<!-- wf:probe id=cf33047694193cb1 -->
```bash
set -e
go test ./internal/enrich -run TestIdentifySeries -count=1
```
<!-- /wf:probe -->

#### Scenario: Unknown series, unknown source, and malformed bodies write nothing

- **WHEN** the identify route targets an unknown series id, names a source
that is not loaded, or carries an empty external_id
- **THEN** the answers are `404`, `400`, and `400` respectively with the
canonical error body, and no document changes in any of the three cases
<!-- wf:probe id=7039a7931ea43277 -->
```bash
set -e
go test ./internal/api -run TestSeriesIdentify -count=1
```
<!-- /wf:probe -->

#### Scenario: The identify flow holds across the pipeline

- **WHEN** the identify PUT runs against the real graph — server, shikimori
subprocess, and a stub upstream carrying a different anime under the picked
id
- **THEN** the anchored leg fetches `GET /api/animes/{picked_id}`, the fresh
namespace reflects the picked anime's facts, and the served series keeps its
display name
<!-- wf:probe id=0b49adc00de64a1d -->
```bash
set -e
go test ./internal/itest -run TestIdentifyMatchJoint -count=1
```
<!-- /wf:probe -->

### Requirement: Series-run episode-title routing

When a SERIES row's source run converts per-episode contributions, the worker
SHALL route each entry onto the series' episode documents: an episode
document whose parsed episode facts — any namespace carrying BOTH season and
episode as integers, the same namespace-agnostic read the display composer
uses — match the entry (the series' own season fact, the entry's episode
number) gains the entry's fields as `sources.<plugin_id>` plus the standard
`_provenance` and `_view` stamps naming the source. The write SHALL run under
that episode row's own lease (the workers' primitive, non-blocking); rows
whose lease is held SHALL be counted and re-attempted in one bounded retry
pass, and a row that stays held keeps its document intact. An episode
document with no matching entry SHALL be untouched. Routing SHALL be
best-effort: a series run with contributions but no matching episode
documents SHALL still succeed and settle exactly as before. Routing SHALL
NOT touch lifecycle states, the derivation predicates, or Match — episode
documents still never match series-level sources at Match, and their own
`<item, plugin>` pairs stay skipped stages (a routed namespace makes the
pair terminal through the unchanged has-namespace gate).

#### Scenario: Series-run routing writes matched episode titles

- **WHEN** a series row's anchored run converts episode-title entries and the
series' episode documents carry matching (season, episode) facts
- **THEN** each matched episode document gains `sources.shikimori` carrying
the entry's title with `_provenance` and `_view` entries naming shikimori,
and the series row settles unchanged

<!-- wf:probe id=217507cd10a37e00 -->
```bash
set -e
go test ./internal/enrich -run TestEpisodeTitleRouting -count=1
```
<!-- /wf:probe -->

#### Scenario: A season or number mismatch stays untouched

- **WHEN** an episode document's facts name a season or episode number no
entry matches
- **THEN** the document carries no shikimori namespace afterwards and the
run reports no failure

<!-- wf:probe id=afdda99a67ca59e7 -->
```bash
set -e
go test ./internal/enrich -run TestEpisodeTitleRouting -count=1
```
<!-- /wf:probe -->

#### Scenario: A lease-held episode row is deferred and retried once

- **WHEN** a worker holds an episode row's lease while the series run's
routing writes
- **THEN** the row is counted and re-attempted once after a short delay, and
a row that stays held keeps its document byte-identical

<!-- wf:probe id=34316033f7b252f0 -->
```bash
set -e
go test ./internal/enrich -run TestEpisodeTitleRouting -count=1
```
<!-- /wf:probe -->

#### Scenario: No routing without a series-run namespace

- **WHEN** a series run converts no per-episode entries (a search run, an
unfetched episodes extra, or a run that skipped)
- **THEN** no episode document changes and the run settles exactly as the
chain always has

<!-- wf:probe id=8144f0e26163002c -->
```bash
set -e
go test ./internal/enrich -run TestEpisodeTitleRouting -count=1
```
<!-- /wf:probe -->

### Requirement: Per-plugin failure drill-down

The failures listing (`GET /api/v1/enrich/failures`) SHALL accept OPTIONAL
query parameters `plugin_id`, `limit`, and `offset`: a `plugin_id` filter
scopes the listing to one plugin; `limit` (default 50, capped at 200) bounds
the window served newest-first by `failed_at`; `offset` advances the window.
A request without parameters SHALL be answered exactly as today — the full,
unfiltered ledger with the same row shape (the never-filtered guarantee is
untouched). Invalid numeric parameters SHALL be rejected with 400. All
parameterized reads only; the existing unpaginated store read stays
untouched.

#### Scenario: No parameters answer the full list unchanged

- **WHEN** the endpoint is called with no query parameters over a ledger
  holding rows for several plugins
- **THEN** every row is served in today's shape — the full unfiltered list,
  including gone-entity rows — the same answer the endpoint gave before this
  change

#### Scenario: The drill-down window is plugin-scoped and limited

- **WHEN** the endpoint is called with `plugin_id=shikimori` and `limit=50`
  over a ledger holding 120 rows for that plugin plus rows for other plugins
- **THEN** exactly the 50 newest rows (by `failed_at`) for shikimori are
  served — no other plugin's rows and no older shikimori rows in this window

### Requirement: Play-priority pack dispatch

Packaging jobs requested by an actual play (the play verb's enqueue seam —
a plain pack-on-play and a failed-run retry alike) SHALL dispatch through a
dedicated preferred lane that the worker pool serves ahead of the shared
dispatch buffer, so a play's pack never starves behind a backlog of
background work. Background packaging jobs — the sweep's frontier
enqueues, the integrity repack, the descriptor's lazy re-heal — SHALL keep
the shared buffer and SHALL NEVER enter the preferred lane. A preferred-lane
enqueue that cannot be accepted (the lane is full, or the queue is not
running) SHALL return an error to the caller — honest backpressure the
caller surfaces (the play verb answers `queued:false`); it SHALL NOT
silently drop and SHALL NOT spill into the shared buffer. The shared
buffer's contract is unchanged: non-blocking drop-on-full, exactly as
before. The preferred lane's capacity is a locked constant — no new env
knob.

#### Scenario: A play-requested pack dispatches ahead of queued background work

- **WHEN** the shared buffer holds a backlog of background packaging tasks draining under a busy worker pool, and a play enqueues a pack through the preferred lane
- **THEN** the play's pack is taken by a worker ahead of the backlog's head — the viewer's pack starts building while the background tasks wait

#### Scenario: An idle queue wakes a parked worker for the play pack

- **WHEN** the queue is idle — the shared buffer empty and every worker parked waiting on the shared dispatch receive — and a play enqueues a pack through the preferred lane
- **THEN** a parked worker wakes and dispatches the play's pack without any shared-lane work arriving first — the play never waits on background traffic to be discovered

#### Scenario: A full preferred lane refuses the play enqueue honestly

- **WHEN** the preferred lane is full (or the queue is stopped) and a play attempts its enqueue
- **THEN** the attempt returns an error naming the refusal, nothing is buffered, the shared buffer is untouched, and the play verb answers `queued:false` — the honest deferral the client renders, never a silent drop

#### Scenario: Background work never enters the preferred lane

- **WHEN** the sweep fronts a pilot, the integrity sweep re-enqueues a broken build, and a descriptor GET arms its lazy re-heal, all while the preferred lane sits empty
- **THEN** all three land in the shared buffer and none in the preferred lane — the lane stays reserved for plays

### Requirement: Server-mode auth context resolution

The chain SHALL resolve a SERVER-mode binding's required secrets from the
binding's store-backed config before BuildRequest: every secret name the plugin
declares in its handshake `required_secrets` SHALL resolve to a configured value,
BuildRequest SHALL receive `AuthContext` with mode `SERVER` (the secret values
themselves never enter the plugin process), and request-spec execution SHALL
resolve `server:`-scoped `redacted_ref` variables from that config at the one
executor seam — including the fully resolved descriptors a relayed fetch hands out
(client-relayed-fetch's server-authored rule). A binding whose required secrets do
not resolve SHALL be UNCONFIGURED: derivation SHALL NOT derive work for it (dormant
read-time semantics — no ledger row, no retry churn), and its interactive search
and identify actions SHALL answer unavailable with the missing-secret reason. The
`client:` redacted_ref scope SHALL remain unsupported (Mode B unbuilt, the explicit
error); CLIENT bindings stay excluded from the background queue (the
queueable-source rule is unchanged), and a local/anonymous binding without
declared secrets SHALL behave byte-identically to today.

#### Scenario: A configured SERVER binding enriches with resolved substitution

- **WHEN** the chain runs a SERVER binding whose binding config carries values for every declared required secret
- **THEN** BuildRequest receives mode SERVER, the executed spec's `server:` redacted refs are substituted from the binding config, and a network-class failure hands out a fully resolved relay descriptor with no template syntax and no placeholder

#### Scenario: An unconfigured SERVER binding stays dormant

- **WHEN** derivation considers a SERVER binding whose binding config lacks a value for a declared required secret
- **THEN** no work is derived for that pair (no ledger row, no retry), and the source's interactive search answers unavailable naming the missing configuration

#### Scenario: The client scope stays unsupported and anonymous sources are byte-identical

- **WHEN** a spec carries a `client:`-scoped redacted ref, and separately a local source builds a spec with no secret variables
- **THEN** the client-scoped ref is rejected with the explicit unsupported error, and the anonymous source's fetch path executes unchanged from today

### Requirement: Item identify override

The admin API SHALL expose `PUT /api/v1/items/{id}/identify` with body
`{source_id, external_id}` (both required non-empty strings) as a Deps-closure
endpoint (nil-safe, cmd-wired — the api package stays free of enrich/plugin
imports), generalizing the series identify override over any item row (films are
items in tv libraries). The action SHALL run under the row's own lease and SHALL
behave exactly as the series override: write the picked id into the item
document's `identifiers.<source_id>_id` key OVERWRITING the previous anchor, run
the same explicit strip of that source's namespace (never touching `identifiers`
or another plugin's namespace), and notify the library so derivation re-runs the
pair id-anchored. The action SHALL clear the source's ledger cooldown for the row
like every explicit action and SHALL answer `202` with
`{queued, stripped, deferred}`. A row whose lease is held SHALL be reported
deferred with NOTHING written. An unknown item SHALL be `404`, an unknown or
non-search source `400`, a malformed or empty-field body `400`, an UNCONFIGURED
source `503` — in every error case nothing is written. The action SHALL NOT modify
any title-bearing namespace nor the stored title override: the display name
composes byte-identically before and after.

#### Scenario: Identify re-anchors an item and the next run fetches by the picked id

- **WHEN** the identify action lands `{tmdb, 12345}` on a film item whose identifiers anchor a different id
- **THEN** the stored identifiers carry `tmdb_id` 12345, the tmdb namespace is stripped and re-derived, and the re-derived run's Match is anchored on 12345 — the id lookup, not a title search

#### Scenario: A busy row is deferred with nothing written

- **WHEN** the item's lease is held by a worker while identify runs
- **THEN** the answer reports deferred 1 and the document is byte-identical — no anchor write and no strip

#### Scenario: Error cases write nothing

- **WHEN** the identify route targets an unknown item id, names a source that is not loaded, or carries an empty external_id
- **THEN** the answers are `404`, `400`, and `400` respectively with the canonical error body, and no document changes in any of the three cases

### Requirement: No-relay source trait

A metadata-source binding MAY declare a `no_relay` trait in its module config.
The config decode SHALL treat an absent or false trait as relay-eligible and
decode it with byte-identical behavior for every existing config (no existing
binding changes meaning). A trait-carrying binding's DERIVATION is unchanged —
it still derives per the queueable-source rule and the configured SERVER
dormancy law. What the trait changes is the fetch side: a fetch failure on a
trait-carrying source SHALL take the plain chain-failure path — the run SHALL
NEVER defer to the relay queue, SHALL NOT consult the relay cache, and its
fully-substituted request plan SHALL never be handed to the relay (the
relay-side law is client-relayed-fetch's). The trait exists so a source whose
descriptors are environment-bound (LAN URLs, personal credentials) keeps them
off the claim pool by config rather than by plugin knowledge.

#### Scenario: Trait-carrying source's network failure stays a chain failure

- **WHEN** a trait-carrying source's fetch fails with a network-class error
  while the relay is enabled
- **THEN** the run fails through the normal retry and ledger paths exactly as
  a non-relay-eligible failure does today — no relay job is created and no
  `relayed` ledger row is written

#### Scenario: Trait-carrying source never consults the relay cache

- **WHEN** a trait-carrying source's run reaches the fetch point while a done,
  unconsumed relay job exists for the pair
- **THEN** the run skips the cache consult entirely and performs a server
  fetch, leaving the stored job unconsumed

#### Scenario: Absent trait decodes byte-identically

- **WHEN** any existing module config (no trait declared) is parsed after the
  change
- **THEN** every binding decodes with the trait false and every derivation,
  fetch, and relay behavior is byte-identical to today

### Requirement: Required-option value transport (raw substitution)

A declared required option MAY carry a full origin (a base URL with scheme and
port), and the request-spec substitution law SHALL let such a value survive
into the executed URL: a template placeholder MAY carry a raw marker suffix,
and a raw-marked placeholder SHALL be substituted VERBATIM from its resolved
value — unescaped, so an origin dials instead of arriving percent-encoded. The
default SHALL stay percent-encoding (safe in path and query positions) for
every placeholder without the marker — codes, ids, and keys escape exactly as
before — and an unresolved placeholder SHALL remain a spec error. Existing
templates without the marker SHALL substitute byte-identically to today.

#### Scenario: A raw-marked origin value dials

- **WHEN** a SERVER binding's request template carries the raw marker on the
  base-url placeholder and the declared required option holds an
  http://host:port origin
- **THEN** the executed URL carries the origin verbatim — scheme, host, and
  port unescaped — while the other placeholders on the same template still
  percent-encode

#### Scenario: Templates without the marker substitute byte-identically

- **WHEN** any existing request template (no raw marker) substitutes its
  variables after the change
- **THEN** every value percent-encodes exactly as before — the substitution
  output is byte-identical to the pre-change law
