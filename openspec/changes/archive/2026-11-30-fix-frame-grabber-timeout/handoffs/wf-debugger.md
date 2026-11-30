# Diagnosis handoff — fix-frame-grabber-timeout (wf-debugger, 2026-11-30)

Root cause chain (evidence-locked; full report in the dispatching session):
1. frame-grabber's fixed `grabTimeout = 30s` (plugins/frame-grabber/ffmpeg.go:25, wired grabber.go:44) is exceeded by heavy VR HEVC decodes under MELLIFERA_ENRICH_WORKERS=4 default on a 2-core prod box — 230/231 prod failures sit at exactly 28–31s (timeout cliff); solo repro of a failed file: 16s.
2. The soft-fail (grabber.go:126–133) classifies terminal `no_data` at attempt 1 (B5, internal/enrich/retry.go:47–49) with flat `NoDataCool = 30*24h` (queue.go:61, main.go:891, no doubling — worker.go:72–74).
3. Derivation skips in-cooldown pairs (worker.go:41–46, queue.go:505–521) → all 231 grabs locked out since the single 2026-11-28 boot sweep → 173 poster-less items render blank cards.

First fix step (the repro anchors here): a test that fails while the bug is present —
(a) serialization repro: two concurrent Convert calls against a mock ffmpeg whose
invocations overlap today (no process-wide serialization) — fails now, passes once
grabs serialize; (b) deadline-scaling repro: a probe implying a needed deadline >30s
times out under the fixed constant — fails now, passes once the deadline scales by the
probed width/duration (probe data already plumbed: grabber.go:83–85, worker.go:139–143).

Fix shape (per the diagnosis): scale the deadline by probe duration/width AND serialize
the ffmpeg subprocess process-wide (semaphore) regardless of worker count. Do NOT touch
the cooldown/settlement laws (the stuck-29 is a separate change).
