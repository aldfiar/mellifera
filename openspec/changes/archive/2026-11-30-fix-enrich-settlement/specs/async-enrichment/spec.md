## MODIFIED Requirements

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
