# Close-out — capability-driven-serving (archived 2026-12-11)

## What shipped

Playback answers became client-relative: a `caps` query param on both playback verbs (closed vocabulary; TV adds decoder-limit tokens; absent caps = byte-identical legacy), a monotone upgrade-only direct floor beside PackGate (facts beat tokens — ten-bit h264 veto, TV width/height limits, named-profile leg, sidecar veto keeps dubs on packs), and a one-pack remux→transcode ratchet on demonstrated HEVC-blindness (knob `MELLIFERA_STREAM_TRANSCODE`, default off; frontier/sweep never encode; caps-absent always remux). The dormant transcode-lane change is superseded (parked, not resumed). Clients: SPA probe hoisted to a session memo (17 tokens, dist regen); TV serializes its decoder table + launches direct with no preparing-poll (reduce law untouched); the collector now records audio decoder rows (the direct upgrade is functional on real hardware).

## Final per-task receipts (18/18 green, rc 0, cmd-match intact)

| task | delivered | notes |
|---|---|---|
| 1.1 | Caps/ParseCaps + vocabulary derived from Classify's constants | TestCapsVocabularyMatchesClassify sync pin |
| 1.2 | capsFloor (package-private, monotone) + Describe composition | HEVC Main10 NOT ten-bit-vetoed (profile leg judges it) — design-corrected |
| 2.1 | Honesty suite caps axis (19 subtests) | byte-identity + upgrades + vetoes + unconditional play_url |
| 3.1 | api caps param + Deps widening + openapi regen | raw pass-through (api stays stream-ignorant) |
| 3.2 | payload flag through the enrich lane | absorbing/forced orthogonal to payload |
| 3.3 | SPA probe memo + caps param + dist regen | 734/734 sanity; byte-identical when no probe |
| 4.1 | TV serializer + Api.kt caps | binding-minimum limits; under-declare law |
| 4.2 | TV direct lane | the shipped reduce law ALREADY implemented it — pinned, not rewritten |
| 4.3 | collector audio decoder rows | apply-phase discovery (4.1's flag) — without it the cover law never fires on-device |
| 5.1 | the lane's transcode branch | real-ffmpeg proven (mpeg4→H.264 yuv420p, ac3→aac); INV1 amended |
| 5.2 | payload law + seven-seam threading (@audit) | ratchet arms descriptor-side + play-side; packGateVerdict single judge |
| 6.1 | payload-law decision tests | 120-probe monotone matrix, stored docs byte-untouched |
| 6.2 | itest mirror heal | full itest suite zero reds (484s) |
| 6.3 | ratchet lifecycle joint | five legs end to end over the real lane + real encode |
| 7.1-7.3 | GATE 2 fix round | TV drops profiles tokens (false-veto dead, Main-10 leg proves the upgrade); job-start governing verdict; 62-line comment-id sweep |

## Gate history

- GATE 1 approved 10 Dec (13 tasks; surveyor Q1-Q5 resolved: capsFloor private, Describe composition folded into 1.2, three mirror files named, Service.PackCodecs method carrier, anchors corrected).
- GATE 2 round 1 PENDING FIXES: F1 delta-overreach (human decision: amend delta text — the projection judges by the opt-in knob, the ratchet is enqueue behavior); F2 on-device false-veto (human decision: TV drops profiles tokens); F3 job-start contradiction; F4 comment-id sweep (61→62 lines).
- GATE 2 round 2 PASS (full suite rc 0, 29 packages; all four findings closed with proof; kept cites verified against archived designs). Details in review.md.

## Carry-outs (P3, for /audit or a future pass)

- reasonTranscodeOff = "transcode_disabled": a new policy-reason string (accepted judgment call — the build-time re-judge needs it; consistent by construction with the log verdict, one judge one string).
- The double-enqueue descriptor GET (legacy stale arm + ratchet arm in one request) — lease-absorbed, harmless; pinned by 6.3.
- mkvTenBit anchor drift (prose cites :26, fixture at :36) — cosmetic.
- stack-check inert in this worktree (no .tmp/.project_context.json — /analyze never ran here; legs ran manually).
- web/node_modules symlinked to the parent tree (gitignored, non-committed) — a fresh worktree needs it recreated or npm install.
- The churn-fix lineage's P3 flags (flakes family, enrich 12-export WARN band) live in the archived fix change's close-out/review — untouched by this change.

## Operator notes

- The knob ships OFF: deploy is byte-identical until `MELLIFERA_STREAM_TRANSCODE=1`. Rollback = unset (in-flight jobs finish or fail into the ordinary contract; transcoded builds keep playing everywhere).
- Transcode economics: minutes per episode (veryfast crf22), output ≈0.7–1.5× source — mind the 60GB artifact budget before flipping the knob on a large HEVC library.
- The TV needs an APK update (this change) to declare caps; until then it rides the legacy caps-absent path (packs, honest banners).
- PR stacking: this branch carries the churn fix (PR #48) — merge #48 first; this PR merges cleanly on top.

## Branch state at close

f9a1f36 (churn fix) → 0e548f6 (delta amendments) → c98e61f (the feature) → fcdf1d6 (fix round) → 7447f14 (docs) → the archive commit. Full suite green at close. Deployed dist regenerated (web/ changed — the byte law holds).
