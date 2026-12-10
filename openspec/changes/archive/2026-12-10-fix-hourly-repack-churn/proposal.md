# Proposal — fix-hourly-repack-churn

## Why

Two confirmed defects churn prod (alatoic) hourly: (1) the hourly watch-reconcile
scan races the other sqlite writers, its `GetItem` read loses with SQLITE_BUSY,
and `nextScanState` (internal/scan/run.go:499-501) collapses ANY read error into
"first scan" — `persist` then document-REPLACES a published, ready item with a
base-only doc, wiping `streams`/`sources`/`_provenance`/`_stages`/`_view`; the 60s
sweep reads the wiped doc, the frontier fronts, and a full remux repack runs —
live-captured 96 wasted builds/day on the two churn items. (2) Duplicate frontier
fronts are never absorbed: `EnqueuePack`/`EnqueuePackUrgent` are plain channel
sends and `workStreams` checks the lease only at drain time — a duplicate buffered
behind build #1 drains post-release and packs a published item a second time.

## What Changes

- `internal/scan/run.go` — `nextScanState` takes the first-scan path (pending +
  nil carry) ONLY on `sql.ErrNoRows`; any other `GetItem` error appends a soft
  warning (the AC-6 pattern) and `persist` skips that file's upsert. Genuine
  first scans and the whole tier A/B carry machinery stay byte-identical.
- `internal/enrich/streams.go` — `workStreams` re-checks the published state at
  drain time after the lease acquire: a plain background front of an item whose
  stored streams state is already complete/partial is absorbed (no second build).
  Explicit repack seams (integrity sweep re-enqueue, lazy legacy-layout repack,
  play-priority seam) dispatch through new `EnqueuePackRepack` /
  `EnqueuePackUrgentRepack` methods whose tasks bypass the absorption — they
  enqueue complete-state items BY DESIGN (packaged-playback's frontier and
  legacy-repack requirements order exactly that) and must not be absorbed.
- `cmd/mellifera` wiring — `newSweep` carries both seams (absorbing for the
  frontier, repack for the integrity sweep); the descriptor's and the play
  closure's legacy-repack seams swap to the repack variants. Signatures of the
  pinned playback decisions stay `func(string) error`.
- `internal/enrich/queue.go` — retire the stale busy_timeout debt note
  (:860-865): the pragma already ships (internal/store/open.go:373
  `withBusyTimeout`, 5s, pinned pool-wide by `TestOpen/busy_timeout_set` since
  b880148). Comment-only; a small unit test pins `withBusyTimeout`'s DSN append.
- Out of scope: the corrupt prod doc itm_4_d15fa45577d091fa (operator data-repair
  decision), `MELLIFERA_WATCH_INTERVAL` guidance (docs note at most), the
  `nextSeriesState` mirror collapse for series rows (P3 residue — series docs
  carry no streams; not the churn driver).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `packaged-playback` — two requirements gain the defect laws:
  - **Packaged state survives re-scan**: a re-scan whose prior-state read FAILS
    with a store error (anything but a genuine no-row) SHALL NOT re-identify the
    file — it skips with a soft warning and the stored document, packaged state
    included, survives untouched.
  - **Watch-driven packaging frontier**: a background front of an already
    packaged item (complete/partial state) SHALL be absorbed at the pack lane —
    a duplicate front never produces a second build; the explicit repack seams
    bypass the absorption so integrity re-fronts and lazy legacy-layout repacks
    still run.
  - scan-library and async-enrichment were checked and stay untouched: their
    requirements (per-file soft fails, idempotent re-scan, lease mutual
    exclusion) remain true — the read-error skip follows scan-library's existing
    soft-fail pattern without changing any of its requirement texts, and the
    absorption is packaging-domain law enforced inside the enrich lane.

## Impact

- Code: internal/scan/run.go, internal/enrich/streams.go, internal/enrich/queue.go
  (comment), cmd/mellifera/main.go, cmd/mellifera/playback.go (`newSweep`
  signature), tests in internal/store, internal/scan, internal/enrich,
  cmd/mellifera. No new modules, no schema/migration, no API surface beyond the
  two new queue methods.
- Deployed binary: the fix lands only on redeploy (operator cadence); until then
  the hourly churn continues and is harmless to data (publish restores streams).
- Behavior change beyond the defect: none — the repack seams keep their exact
  today behavior (integrity re-fronts and legacy re-heals still run); only the
  duplicate background front gains absorption.
