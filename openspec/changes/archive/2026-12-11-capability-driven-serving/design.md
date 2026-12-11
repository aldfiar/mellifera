# Design

## Context

The descriptor's honesty projection (playback-capability-gate), the remux-only pack lane (packaged-playback), and the pack-on-play flow already ship: every item has a zero-work direct floor, packs are remux-only fMP4-HLS, and the pre-mount `isTypeSupported` probe refuses honestly (web/src/components/playback/Player.tsx:217). What cannot be answered is per-client: the TV box proves a whole client class cannot decode HEVC through MSE, and the only encode path (the dormant `transcode-lane` change) is knob-global and client-blind. This change supersedes that parked folder — its D2/D3/D4/D6/D7 content (ffmpeg arg table, knob precedent, observability vocabulary) re-bases onto a capability-driven posture; it is NOT resumed. Design converged 2026-12-10 with all user decisions accepted; grounded against this branch at f9a1f36 (the hourly-churn fix, stacked underneath, touched cmd/mellifera sweep wiring + enrich queues — every claim this design cites was re-verified against that base; seam shifts: newPlayClosure playback.go:159→161, episodeFromDoc :706→713, the churn fix's forced-seam family now owns the enqueue seams).

## Goals / Non-Goals

**Goals:**
- Per-client playback answers driven by an explicit per-request capability declaration; absent declaration = shipped behavior byte-identical.
- Capable screens take the direct floor with zero pack work (today they take pack builds they do not need); incapable screens trigger need-driven encode on their own plays.
- Encode work: need-driven, knob-gated, never on the frontier, one pack per item.
- The descriptor stays a read-side projection: caps and DIRECT verdicts never persist; classification stays facts-only.

**Non-Goals:**
- No server-side capability cache, no User-Agent sniffing, no capability proof (declaration-not-proof; an over-declaring client fails on its own error surface).
- No retained HEVC remux beside the transcode build (one-way ratchet, accepted D1); operator retry/repack seams stay the manual escape.
- No SPA rendering-contract change (the probe gates capability, not rendering); no flow-machine shape change on TV.
- No new refusal tokens, no DDL, no new spec deltas beyond packaged-playback + android-tv-client.

## Decisions

**D1 — caps as an explicit stateless parameter on both verbs (the design's Ruling 1).** The `caps` query parameter rides `GET /items/{id}/playback` and `POST /items/{id}/play`; closed vocabulary; unknown tokens ignored; absent = legacy. Alternative rejected: a server-side capability cache (state to invalidate, stale verdicts) and UA sniffing (lies, breaks on every update). TV-only resolution/profile limits ride the same parameter from the decoder facts the diag surface already holds. Admitted families are DERIVED from the same constants Classify reads (one-fact-two-readers) and pinned by a sync test: every family Classify admits must be expressible in the vocabulary — vocabulary widening is a four-place edit (server rule, TV map, SPA probe, spec).

**D2 — the monotone rule beside PackGate (Ruling 2).** Step 0 computes today's answer exactly as shipped (containerNative + PackGate closure rules untouched); step 1 lets caps only upgrade: flip direct→DIRECT or refine preparing/unsupported→playable — never downgrade. DIRECT iff (containerNative ∨ caps declare the container) ∧ caps cover the EXACT output of videoAudioStreams (first video + all audio; subtitle/data streams never enter) ∧ zero audio sidecars ∧ no fact veto. Hard vetoes (facts beat tokens): ten-bit video never direct regardless of tokens; TV leg judges stored width/height facts against declared max-width/height + profiles (4K HEVC against a 1080p-max decoder stays non-DIRECT — accepted mechanism D2). Pack codecs come from describeCodecs' existing source (recorded wins → legacy composition from stored facts → nil fail-open; zero new composition code). Every non-hls answer keeps the original play_url — unconditional, pinned in the honesty suite including the UNSUPPORTED shape. Monotonicity is a pinned property: no caps input downgrades any answer.

**D3 — the seam is descriptor + play verb, threading build intent through the PackItem closure (Ruling 3).** PackGate is touched at seven seams: playback.go:100 (legacyRepackOnPlay), :139 (retryFailedPack), :184 (packGateRefusal — build time), :688 (the sweep's gate map), :718 (episodeFromDoc's Packable), describe.go:208 (the honesty projection judge), and main.go:424 (the job-start log line, which stays knob-free per the D6 precedent). The payload decision is made where the caps are (the request) and travels with the job through the enqueue seam family to the PackItem closure — the queue task carries the flag; the lane branches on it. The churn fix's forced-seam family (EnqueuePack / EnqueuePackRepack / EnqueuePackUrgent / EnqueuePackUrgentRepack) composes unchanged; the payload bit is one more task flag beside force.

**D4 — two-knob decoupling + the payload law (Ruling 4).** The opt-in codec knob keeps governing PackGate REMUX packability unchanged; `MELLIFERA_STREAM_TRANSCODE` gates ONLY the serve-and-ratchet arm. Build mode = transcode iff the triggering request's caps are PRESENT ∧ the pack codecs contain HEVC (describeCodecs source) ∧ the caps lack HEVC; caps-ABSENT requests always remux (knob on or off); frontier and sweep jobs ALWAYS remux — the dormant client-blind healing arm (its frontier opening + knob-superseded repack) is REPLACED by the capability-triggered ratchet, because a client-blind arm would ratchet TV items for desktop's benefit. The ratchet fires on both verbs' shared predicate: the descriptor GET (the verb every playback actually hits) enqueues the transcode repack of a complete remux build behind its honest answer (the lease absorbs concurrency — the dormant design's own accepted in-flight edge: the first TV play answers the remux + honest banner + one beacon while the H.264 repack lands); POST /play applies the same law to pack-on-play and retry. One-way ratchet accepted (D1).

**D5 — lifecycle invariants (Ruling 5).** The direct floor is unconditional and the original play_url rides every non-hls answer. Progress/watched/retention are unchanged on DIRECT plays (the /media reads feed the served-index and playing-window exactly as today). The descriptor never persists caps or DIRECT verdicts — classification stays facts-only and the never-from-client-input law holds. The SPA probe stays the mount-time authority (AC defense in depth) and hoists to a once-per-session memo feeding the caps parameter.

## Interfaces

Cross-group contracts (single source of truth for the apply tasks):

- **Caps token type** — `internal/stream` (beside PackGate):
  - `type Caps struct` — the parsed declaration: container set, video codec set, audio codec set (each over the closed vocabulary), plus the TV-only limits (max width, max height, profile list; zero-valued = no limit).
  - `func ParseCaps(tokens []string) Caps` — unknown tokens ignored; zero tokens = zero Caps = the legacy path. The codec→token table derives from Classify's own constants (one-fact-two-readers, sync-pinned by test).
  - Cover/veto checks ride Caps METHODS (methods do not count against the exported-symbol budget; package-level exports move 7 → 9, inside the checker's WARN band).
- **The lane-rule function shape** — pure, beside PackGate:
  - `capsFloor(ans <descriptor-answer>, ff map[string]any, caps Caps) <descriptor-answer>` — the floor rule stays PACKAGE-PRIVATE (an exported CapsFloor would breach the 7 → 9 budget): step 0 returns the shipped answer verbatim for zero caps; step 1 upgrades only. Consumed only within the package by the descriptor composition — Service.Describe (describe.go:94) gains the trailing `caps Caps` parameter and applies the rule at its honesty projection; the play-side judgment rides Caps methods and the Service method below. Inputs never mutate; the monotone property test pins "no caps input downgrades any answer" over the honesty fixtures.
- **The cmd-side HEVC judge** — one Service method (methods are budget-exempt; package-level exports stay 9):
  - `func (s *Service) PackCodecs(doc map[string]any) []string` — exposes the unexported describeCodecs answer (describe.go:152) to cmd/mellifera's play closures; the payload law's pack-codec HEVC judgment reads it. Recorded wins → legacy composition from stored facts → nil fail-open, exactly the describeCodecs contract.
- **The payload mode through the PackItem closure** — `internal/enrich`:
  - `PackItem func(ctx context.Context, itemID, absPath string, ffprobe map[string]any, voiceovers []string, transcode bool) (pack.PackOutcome, error)` — the trailing bool is the build mode, decided at request time by the payload law, carried on the queue task, delivered by workStreams.
  - The four `EnqueuePack*` seams gain the same trailing parameter; frontier and sweep pass `false` unconditionally (frontier never encodes — pinned by test); the descriptor GET and the play closure pass the payload law's bit.
- **The wire closures** — `internal/api`:
  - `Playback func(ctx context.Context, itemID string, caps []string) (Playback, error)` and `Play func(ctx context.Context, itemID string, caps []string, retry bool, fromSeconds *float64) (queued bool, err error)` — raw comma-split tokens only; the api layer stays stream-ignorant (ParseCaps owns the vocabulary). Handlers parse at the pure-delegation seam; absent param = nil.
- **The client-side maps**:
  - TV: CapabilitySnapshot (android/src/main/java/tv/mellifera/diag/) serializes its decoder facts (containers, video/audio codecs, max width/height from the DecoderRow table — profile tokens are NOT emitted: numeric MediaCodec constants cannot fold-match the server's named profile facts, and under-declaration is the safe direction; fixed at the GATE 2 round) into the caps token string; Api.kt's `playback(...)` (:97) and `play(...)` (:107) carry it on both verbs. Response models gain nothing (client-relative answers reuse the shipped fields; only values go client-relative).
  - SPA: Player.tsx's mount probe (:217) hoists into a once-per-session memo; the memo's caps string rides both verbs' calls. Dist regen by the byte law (`make web-build`).
- **Two knobs at the composition root** — cmd/mellifera (the :859 envBool precedent): `MELLIFERA_STREAM_OPT_IN_CODECS` unchanged, `MELLIFERA_STREAM_TRANSCODE` new (default false), threaded to the ratchet arm and the build-time gate posture only.

## Risks / Trade-offs

- [One-way ratchet quality tax] → accepted (D1): the HEVC remux is not retained for capable screens; the H.264 build replaces the item's pack; operator retry/repack seams stay the manual escape. Budget accounting is unchanged (originals never count; one pack per item caps standing disk).
- [Over-declaring clients get unplayable answers] → declaration-not-proof: the server endorses tokens verbatim; a lying client fails on its own error surface (TV PlayerEvent.VideoError, SPA probe), never silently.
- [Encode latency on the play path] → the ratchet enqueues behind the answer (the floor/banners serve immediately; lease absorbs concurrent triggers); encode cost matches the dormant design's posture (minutes per episode at veryfast 1080p).
- [internal/stream budget 7 → 9 exports] → WARN band, under the >12 fail; method-carried checks keep further growth off the package level; recorded here as accepted.
- [Harness drift after the seam widening] → the churn-fix lesson: internal/itest mirrors production wiring, so the mirror task rides the same group as the widening; a dedicated mirror task verifies the suite compiles and the round-trip joint stays green.

## Migration Plan

No DDL, no persisted state, additive wire only. Deploy order is trivially safe: the knob ships off (byte-identical behavior), clients ship caps incrementally (absent caps = legacy), the knob flips on per operator decision. Rollback = env off; the H.264 builds already published stay valid packs (the lane's machinery is layout-identical) and heal only by repack, never by read-side rewrite.

## Open Questions

None — the design converged with zero open questions; all user decisions (D1 one-way ratchet, D2 TV limits vs stored facts, D3 caps = explicit stateless param) are ACCEPTED and recorded in Decisions.
