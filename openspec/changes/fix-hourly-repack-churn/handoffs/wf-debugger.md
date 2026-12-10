# Handoff: wf-debugger → wf-planner (fix-hourly-repack-churn)

Role: wf-debugger. Date: 2026-12-10. Full diagnosis: `.tmp/diagnosis-hourly-repack-churn.md` (worktree root). Belief only — the change folder, the repro tests, and the code win.

## Defect 1 — hourly repack churn (root cause CONFIRMED, live-captured 07:22–07:26 UTC)

Chain: watch-service reconcile ticker (1h, cmd/mellifera/main.go:922-925, phase-locked to boot ~:22:15) → per-library scans in goroutines (internal/watch/watch.go:168-175) → concurrent writes on modernc sqlite WAL with NO busy_timeout (debt named internal/enrich/queue.go:860-865; 44 SQLITE_BUSY WARNs in 72h prod logs) → internal/scan/run.go:499-500 `if err != nil { return scanStatusPending, nil }` collapses ANY GetItem error into "first scan" → persist (run.go:339-347) document-REPLACES the item with a base-only doc (streams/sources/_provenance/_stages/_view erased) → 60s sweep reads Packaged=false → frontier fronts → full remux repack; publish restores streams; re-enrich by :29-:30; repeat hourly. Live capture: fa583 flipped complete→None 07:22:38, 9915 07:23:27; post-flip doc = [ffprobe,file_id,module_type,parsed,schema_version] only, status=pending (unique to the GetItem-error branch). FIRST FIX STEP: nextScanState takes the first-scan path ONLY on sql.ErrNoRows; real errors skip the file with a soft warning.

## Defect 2 — lease absorption gap (root cause CONFIRMED)

internal/enrich/streams.go:40-76 EnqueuePack/EnqueuePackUrgent = plain channel sends (no eligibility check); workStreams (:96-106) checks the lease only at drain time and releases at run end — a duplicate buffered behind build #1 drains post-release, acquires, packs again with NO published-state re-read before PackItem. Amplifiers: "pack published" log (internal/stream/pack.go:103) fires before workStreams' persistStreams write; the minute-sweep fronts off a per-pass snapshot that can predate the publish. FIRST FIX STEP: drain-time published-state re-check in workStreams after lease acquire — skip when streams.state is complete/partial.

## Repro tests (landed, BOTH FAIL against current tree — verified by the session on disk)

- cmd/mellifera/playback_churn_repro_test.go — TestDuplicateFrontAfterPublishRunsNoSecondBuild (anchors the drain-absorption task's verify)
- internal/scan/churn_flip_repro_test.go — TestScanStoreReadErrorMustNotReidentifyPublishedItem (in-package; anchors the scan-branch task's verify)

## Residue (NOT in fix scope; operator-facing)

- ONE corrupt item doc in prod: itm_4_d15fa45577d091fa, invalid JSON truncated ~char 1929, updated 2026-11-29 — any whole-store decode throws on it. Needs an operator data repair decision.
- 9915's ffprobe sha churn across the flip: whole-doc re-marshal int→float artifacts overwritten by the scan's verbatim blob — cosmetic, canonicalJSON-stable.
- MELLIFERA_WATCH_INTERVAL=0 would stop the hourly trigger — operator knob, not the fix.

## Coverage gaps

No prior test covered nextScanState's GetItem-error branch or duplicate-front absorption for a published item (urgent_lane_test covers lane preference only).
