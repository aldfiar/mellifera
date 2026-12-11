# Close-out — fix-hourly-repack-churn (archived 2026-12-10)

## What shipped

The hourly repack churn root cause + two satellite defects, closed in one change on `feature/fix-hourly-repack-churn`:

1. **Churn root cause**: the hourly watch-reconcile scan raced concurrent sqlite writers, its GetItem read failed with SQLITE_BUSY, and `nextScanState` collapsed ANY read error into "first scan" — `persist` document-replaced published items (streams/sources wiped), the sweep saw them unpackaged, and repacked them hourly (~96 wasted ffmpeg builds/day on `itm_2_fa583…` + `itm_2_9915…`). Live-captured on prod 10 Dec (state flips at 07:22:38/07:23:27 UTC).
2. **Lease-absorption gap**: duplicate frontier fronts drained after build #1's lease release and packed published items a second time.
3. **statPending leak (found by the gate, predates the change)**: dispatches dropped on the held-lease early return leaked +1 forever, corrupting Stats.

## Final per-task receipts (7/7 green, 21 receipts, rc 0, cmd-match intact)

| task | law landed | final green receipt |
|---|---|---|
| 1.1 scan | first-scan ONLY on sql.ErrNoRows; other errors → soft warning + upsert skipped | 2026-12-10T08:56:16Z |
| 1.2 store | busy_timeout debt note retired (pragma ships since b880148); TestWithBusyTimeout | 08:56:18Z |
| 1.3 enrich | drain-time absorption + forced seams EnqueuePackRepack/EnqueuePackUrgentRepack; cmd wiring | 08:56:27Z |
| 1.4 itest | harness mirrors the forced-seam mapping (5 joints, incl. reheal_eviction) | 11:00:55Z (487s) |
| 1.5 standards | 4 seam-identity comments; gofmt; TestWorkStreamsForcedRebuild (both force halves) | 10:21:37Z |
| 1.6 counters | statPending balanced at the held-lease drop in both drivers; TestLeaseDropBalancesPending; 6 invariant texts | 10:51:06Z |
| git-check | tree committed, branch pushed | 10:51:28Z |

## Gate history

- GATE 1 approved 10 Dec (proposal + 3 tasks; planner clarifications: stale busy_timeout premise, forced-seam design protecting integrity/legacy-repack flows, nextSeriesState residue P3).
- GATE 2: round 1 PENDING FIXES (full-suite law caught the itest harness divergence — base-green/HEAD-red proven via git-archive export); round 2 PENDING FIXES (reviewer solo-reproduced the statPending leak — a real production bug); round 3 PASS (full suite rc 0, one disclosed delta-unrelated flake: TestQueue_DrainToReady assertion-window race, pre-existing). Details in review.md.

## Carry-outs (P3, for /audit or a future pass)

- TestQueue_DrainToReady + TestPackManifestAudioJoint concurrent-load flake family (assertion-window races; fix shapes in review.md)
- workStreams drop-law phrasing imprecise by the nil-PackItem guard (unreachable in the wired binary)
- orchestrator/doc.go:14 seam-family imprecision; internal/enrich at the 12-export WARN band; repro-test delivery-provenance narration; nextScanState soft-warning not directly asserted
- docs/backlog.md ~:297 "machine page OUT OF CONTRACT" entry now false (regen green) — mark resolved in a future docs pass
- series-row mirror of the scan error collapse (nextSeriesState, P3 residue from GATE 1)

## Operator notes

- **Prod churn stops only after deploy** — the deployed binary (3 Dec) still churns hourly (harmless to data; publish restores wiped groups).
- Corrupt prod doc `itm_4_d15fa45577d091fa` (invalid JSON, since 29 Nov) still needs an operator data-repair decision — OUT of this change.
- MELLIFERA_WATCH_INTERVAL=0 would stop the hourly trigger — knob, not fix.

## Branch state at close

main f67645d → branch 6 commits: 84a9ec0 (scaffold+regen), bc18ee3 (the fix), 2d5efec (fix round 1), 29079df (fix round 2), 8d05882 (docs), + the archive commit. Full suite green at close (29 packages). Deployed dist untouched (Go-only change; byte-match law holds).
