# Proposal

## Why

frame-grabber's fixed 30s grab deadline (plugins/frame-grabber/ffmpeg.go:25, wired at grabber.go:44) loses to heavy VR HEVC software decodes under enrich-worker concurrency: 230/231 prod failures sit at exactly 28–31s — a timeout cliff — while the same files grab in 5–16s solo (2-core prod box, MELLIFERA_ENRICH_WORKERS=4). The soft-fail classifies terminal no_data at attempt 1 with a flat 30-day cooldown, so all 231 grabs are locked out of every sweep and 173 adult-library cards render blank.

## What Changes

- **Process-wide grab serialization** inside frame-grabber: a package-level semaphore caps concurrent ffmpeg subprocess runs at ONE regardless of the enrich worker count. The decode-cost × concurrency cliff disappears; sweeps converge at any worker setting.
- **Probe-scaled grab deadline**: the flat 30s becomes a pure derivation over the probe facts the enrich query already carries — exactly the 30s base for a file without a probe duration; otherwise base + 10s per elapsed probe minute, clamped at a 5-minute maximum. Named constants (`grabTimeoutPerMinute`, `grabTimeoutMax`; `grabTimeout` stays the base), unit-testable like `resolveSeek`.
- **Scope lines**: the deadline's WIDTH dimension is out of scope (see Open Questions); the cooldown/settlement laws (no_data terminality, NoDataCool, the stuck-29 settlement gap) are separate changes; no enrich-side worker changes; no operator sweep mechanics.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `serial-library` — the "Frame-grab default images" requirement: the grab deadline law (probe-scaled over the query's probe facts, clamped) and a new process-wide serialization law. Delta at `specs/serial-library/spec.md`.

## Impact

- **plugins/frame-grabber only**: ffmpeg.go (constants + `grabSlots` semaphore + ctx-aware acquire in `grabFrame`), grabber.go (`resolveGrabTimeout` + the Convert call site wiring + the field doc), grabber_test.go (three new pins: TestConcurrentConvertsSerialize, TestResolveGrabTimeout, TestGrabDeadlineScales). internal/enrich is untouched — guarded by task 1.3's scoped diff duty.
- **Prod effect**: sweeps converge instead of dying at the cliff; concurrent grabs now queue, so wall-clock per sweep is the serialized decode total — the price of removing the concurrency multiplier on a 2-core box. The 231 already-locked no_data rows stay locked until the separate settlement change un-locks them; this fix only stops the cliff that creates such lockouts.

## AC

1. **Concurrent Converts never run ffmpeg concurrently** (serialization repro) — TestConcurrentConvertsSerialize: a mock ffmpeg holds an exclusive create-lock for its run and records an overlap when a second run finds it held; the test fails on the unfixed code and passes once grabs serialize.
2. **The deadline scales with the probed duration; a heavy file no longer cliffs at 30s** (scaling repro) — TestGrabDeadlineScales (behavioral: a mock outlasting a shrunken instance base succeeds under a heavy probe; times out on the unfixed code) + TestResolveGrabTimeout (pure table: heavy probe → above base; extreme probe → the 5m clamp).
3. **Light files' behavior unchanged** — a no-probe (or sub-minute) query derives exactly the base (TestResolveGrabTimeout), and the existing grabber_test.go suite stays green (task 1.3's full package duty).
4. **No enrich-side behavior change** — internal/enrich untouched (task 1.3's scoped diff guard); no enrich worker, cooldown, or sweep code is modified.

## Open Questions

1. **Width dimension of the deadline scaling** — the ruled fix shape says "duration/width", but the enrich query carries ONLY `probe_duration_seconds` (Match, grabber.go:83–85; worker.go:139–143 surfaces the same single fact); no width fact exists anywhere in the parsed/enrich path (only in internal/stream playback). Plumbing width requires an enrich-side change, which this change's AC 4 forbids. **Recommended default: duration-only scaling in this change** (already authored); a width fact plumb (internal/enrich reconstructBase → parsed `probe_width`, then Match forwards it and the derivation gains a per-megapixel term) is a small follow-up change.
2. **Scaling constants** — `grabTimeoutPerMinute = 10s`, `grabTimeoutMax = 5m` are recommended defaults (prod solo tail evidence: 5–16s; serialized sweeps make the per-minute term a generous headroom, the clamp bounds the worst case). Authored as named package constants — one-line retunes if the gate prefers other values.
