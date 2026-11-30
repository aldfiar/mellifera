# Proposal

## Why

A chain whose every source ends terminal-but-unsuccessful never settles: the settle gate (`internal/enrich/queue.go:811-813`) requires `statusEnriched`, which requires `dr.begun && dr.succeeded > 0` (`queue.go:767-768`) — so `allSourcesTerminal` (`worker.go:413-427`) is never consulted for zero-success chains, and rows freeze at `pending`/`parsed` forever. Three red-proven shapes: skip-only → frozen `pending` (no `begun`, no ledger — and the row re-derives every sweep, re-persisting ~200 rows each pass); no_data-only → the status-lie `parsed` (`evParsed` legal, succeeded 0); exhausted-only → frozen `pending`. Prod is carrying this live: lib-6's stuck population drains only when one real success lands (229→214 — the existing law works then), but LIBRARY 4 is the canonical static freeze: 6 `parsed` rows frozen since 2026-11-13, one with 863 stage entries (hourly skips × 17 days). `ready`'s own B1 definition (`state.go:18`) already names this state — "all queueable sources terminal" — only reachability is broken; the vocabulary is right.

## What Changes

- **Two new legal transitions** (`internal/enrich/state.go`): `{pending, evSettled} → ready` and `{parsed, evSettled} → ready`, beside the existing `{enriched, evSettled} → ready`; the transitions-table doc comment's B1 block widens the settled line to the in-flight set (the `evSettled` const comment likewise). `ready`'s definition is untouched. Success-gated semantics untouched: `begun && succeeded > 0 → evEnriched` stays byte-identical.
- **The settle precondition widens** (`internal/enrich/queue.go`): from `status != statusEnriched` to a switch over the in-flight set `{pending, parsed, enriched}` (default-return). `settle` re-fetches a fresh failure index as today, so an all-exhausted chain settles in the same pass.
- **The state table pins** (`internal/enrich/enrich_test.go`): `TestNextState` gains the two legal rows; its derived illegal-transition sweep auto-adjusts.
- **The repro trio** (`internal/enrich/settle_gate_parity_test.go`): a table-driven test with three variants — skip-only / no_data-only / exhausted-only, both queueable sources driven terminal-unsuccessful via `retrySource` knobs — each asserting `statusReady` post-fix. All three were RED-proven on the current law at diagnosis (frozen `pending` / status-lie `parsed` / frozen `pending`).
- **Scope lines (non-goals)**: the skip-churn dispatch quiet-down (P3 follow-up — this fix's settlement shrinks the churn population but adds no quiet-down mechanics); the parsed-with-namespace scan-vs-queue write race (P3, suspected not reproduced); tmdb dormancy (unverified, non-blocking); anything scan-side; `statusNew` settlement (no prod shape — noted residual).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `async-enrichment` — the "Lifecycle states ready and stale" requirement: the settlement law widens from the enriched-only path (`enriched --settled--> ready`) to every in-flight status (`pending|parsed|enriched --settled--> ready`), with the still-progressing guard stated. Delta at `specs/async-enrichment/spec.md`.

## Impact

- **`internal/enrich` only**: `state.go` (two map rows + the B1 doc block), `queue.go` (the settle precondition switch + its doc-comment vocabulary), `enrich_test.go` (two legal rows), `settle_gate_parity_test.go` (the repro trio). Guarded by task 1.3's scoped diff duty — no Go file outside `internal/enrich` changes.
- **No consumer shielding needed** (the blast-radius verdict): listings default-drop only `deleted`; recommendations and `/home` are status-blind; enrich-admin's pending count reads the derivation, not the column; the SPA renders doc fields (slot-notes law); `reengage` (`ready` passes through unchanged) and scan's `nextScanState` are already forward-compatible with `ready`.
- **`statusNew` stays excluded**: a `new`-status row still cannot settle (the switch's default-return); no prod shape exists — noted residual, not authored.
- **Prod effect**: the frozen population (lib-6's 214, lib-4's 6 static rows) converges to `ready` without operator action on the next sweep pass per row.

## AC

1. **The three terminal-unsuccessful variants settle to ready** — `TestSettleTerminalUnsuccessfulSettlesReady` (skip-only, no_data-only, exhausted-only via `retrySource` knobs): each asserts `statusReady` after `workItem`; all three fail on the unfixed law (red-proven at diagnosis: `pending`/`parsed`/`pending`).
2. **A still-progressing chain is untouched (success-gated semantics)** — a queueable source with neither a namespace, a ledger row, nor a recorded attempt keeps the row in-flight; the `begun && succeeded > 0 → evEnriched` block is byte-identical, and the existing `TestSettleGateParity` suite stays green (the enriched-path behavior is unchanged).
3. **The state table stays exhaustively pinned** — `TestNextState` carries the two new legal rows; its derived illegal-transition sweep still rejects every non-listed pair (e.g. `ready --settled-->` stays illegal).
4. **No consumer change** — nothing outside `internal/enrich` (task 1.3's scoped diff guard); reengage and scan forward-compat holds without edits.

## Open Questions

1. **`worker.go:437`'s doc-comment clause** — `attemptedNoWork`'s comment says "settle acts only on enriched", which the widened law makes false. **Recommended default: amend the clause in task 1.2** (one truthful-comment line, zero behavior — the go-clean-code comment law requires it). Authored accordingly; strike it from 1.2 here if the gate prefers leaving the comment stale.
