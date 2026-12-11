# Proposal

## Why

Playback answers are client-blind today: every client receives the same descriptor regardless of what it can decode. The field evidence is one-sided — the Android TV box cannot decode HEVC through MSE at all (proven at mount time by the shipped pre-mount probe; the beacon vocabulary logs the failures) — so no remux can ever make HEVC titles play there, while a desktop Chrome plays the same items at their original bytes. The parked transcode-lane design's global knob would re-encode client-blind: the frontier would ratchet TV items for desktop's benefit, and capable screens would keep taking pack builds they never needed. The fix is capability-driven serving: clients declare what they can decode per request, capable screens take the zero-work direct floor, and encode work fires only on the plays that need it.

## What Changes

- **`caps` declaration on both playback verbs (additive wire change)**: clients MAY declare playback capabilities per request — a `caps` query parameter on `GET /api/v1/items/{id}/playback` AND `POST /api/v1/items/{id}/play` (closed vocabulary: containers `mp4`/`matroska`/`webm`; video `h264`/`hevc`/`vp8`/`vp9`/`av1`; audio `aac`/`mp3`/`ac3`/`eac3`/`flac`/`opus`/`vorbis`/`dts`/`truehd`; TV-only resolution/profile limits). Unknown tokens are ignored; ABSENT caps answers are byte-identical to today's. Stateless — the server never persists caps and never sniffs User-Agent. Declaration-not-proof: an over-declaring client fails on its own error surface, never by silent server endorsement.
- **Monotone client-relative floor (pure rule beside PackGate)**: caps can only UPGRADE a computed answer — direct→DIRECT refinement, honest-unsupported→playable — never downgrade. Hard stored facts veto: ten-bit video never serves direct regardless of tokens; TV decoder width/height/profile limits are judged against the item's stored dimensions; zero audio sidecars for the direct upgrade; the check reads the item's first video + all audio streams only.
- **Serve-and-ratchet arm (the transcode lane, re-based)**: `MELLIFERA_STREAM_TRANSCODE` (default off) gates ONLY the capability-triggered ratchet — the opt-in codec knob keeps governing remux packability exactly as shipped. Build mode follows the payload law: transcode iff the triggering request declared caps ∧ the pack's codecs contain HEVC ∧ the caps lack HEVC; caps-absent requests always remux; frontier and sweep jobs never encode. The H.264 build (video re-encoded, audio copied-or-encoded) replaces the item's pack — one pack per item stands, the ratchet is one-way (accepted trade-off D1). Supersedes the dormant design's client-blind healing arm.
- **Descriptor honesty goes client-relative**: `preparing`/`unsupported` are judged against the requesting client's declared caps — an HEVC MKV answers DIRECT to a hevc-capable client, `preparing` to a hevc-lacking client while the opt-in codec knob is on, `unsupported` to it while off — the transcode knob never enters the descriptor state (the ratchet is enqueue behavior at the descriptor GET, not a state value). Caps and DIRECT verdicts are never persisted (read-side projection only; classification stays facts-only).
- **Clients declare**: the SPA hoists its shipped mount-time MSE probe into a once-per-session memo feeding the caps param (the probe stays the mount-time authority — defense in depth); the TV client serializes its decoder facts (containers, codecs, max width/height — no profile tokens: numeric MediaCodec constants cannot fold-match server facts) into both verbs; sidecar-free items launch direct with no preparing-poll, sidecar items ride the pack flow unchanged.
- **Observability**: the publish line names the build mode (`remux` | `transcode`); transcode builds log bounded chunk progress lines; the job-start gate line stays knob-free.
- **Supersession**: `openspec/changes/transcode-lane/` is SUPERSEDED by this change — parked, NOT resumed. This change re-bases its ffmpeg argument table, knob precedent, and observability vocabulary onto the capability-driven posture; its no-wire-change claim is dead by design (the caps parameter IS the wire change). No breaking changes: caps is additive, absent-caps behavior is byte-identical.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `packaged-playback`: floor eligibility becomes client-relative (the caps upgrade rule with fact vetoes, pinning the unconditional original play_url floor); the descriptor's honesty projection is judged against declared caps; the pack lane gains the payload law + serve-and-ratchet transcode build under the transcode knob (the opt-in gate decoupled: remux packability unchanged, the ratchet arm carved out); the frontier never encodes; the lazy repack gains the capability-triggered ratchet arm (replacing the dormant codec-superseded arm); the publish line carries the build mode with bounded transcode progress lines.
- `android-tv-client`: capability declaration on both playback verbs (decoder facts → caps tokens) and the direct-lane law — sidecar-free items whose declared caps cover the served floor launch direct with no preparing-poll, sidecar items ride the pack flow, and the flow machine's five states plus pure reduce law keep their shapes.

## Impact

- `internal/stream` — the Caps vocabulary + ParseCaps beside PackGate (the codec→token table derived from Classify's own constants, sync-pinned by test); the monotone rule; the lane's transcode branch at its one exec site (video `-c:v libx264` constant-quality fast preset 8-bit 4:2:0; audio stream-copied when AAC/MP3, encoded to AAC otherwise); `Service.Pack` gains the build mode. Package-level exports 7 → 9 (the checker's WARN band, under its >12 fail; the rest rides methods).
- `internal/api` — caps parsing on `itemPlayback` + `itemPlay` (raw comma-split tokens; the api layer stays stream-ignorant, ParseCaps owns the vocabulary); `Deps.Playback`/`Deps.Play` widen; openapi regen.
- `internal/enrich` — the payload flag rides the lane: the `PackItem` closure and the `EnqueuePack*` family gain the trailing build-mode bit.
- `cmd/mellifera` — the transcode knob beside the opt-in knob; the payload law at the play closure and the descriptor GET's ratchet decision; the seven PackGate seams thread the payload context; the job-start line stays knob-free.
- `web/` — probe hoist → caps param on both calls; embedded dist regen (byte-law `make web-build`; swag needs GOPATH/bin on PATH).
- `android/` — CapabilitySnapshot → token serialization; Api.kt caps parameter; the direct-lane launch decision (the flow machine untouched).
- `internal/itest` — harness mirrors update wherever they mirror the widened seams (the churn-fix lesson: harness mirrors production wiring); the ratchet lifecycle joint.
- Untouched: `internal/scan`, `internal/orchestrator` (policy unchanged — the frontier only ever passes payload=remux), `internal/store` (no DDL — caps never persist), `internal/refusal` (no new tokens).
