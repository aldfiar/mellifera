# Close-out — fix-frame-grabber-timeout

Archived 2026-11-30. Satellite `dynamic-metadata-filters+fix-frame-grabber-timeout`,
merged into `feature/dynamic-metadata-filters`.

Root cause (wf-debugger, evidence-locked): the fixed 30s grab deadline lost to heavy VR
HEVC decodes under Workers=4 on 2 cores (230/231 failures at exactly 28–31s); soft-fail →
terminal no_data at attempt 1 → flat 30-day cooldown locked 231 grabs out of every sweep.

Fix: process-wide grab serialization (capacity-1 semaphore, ctx-aware slot around ffmpeg)
+ probe-scaled deadline (base 30s + 10s per whole probe minute, 5m clamp; absent/invalid
probe → base). Both repro tests red-proven pre-fix. internal/enrich untouched (AC-4).

GATE 2 APPROVED clean (reviewer re-ran 3/3 duties; 9/9 spec scenarios landed).
Operator recovery track ran in parallel: MELLIFERA_ENRICH_WORKERS=1 + the frame-grabber
refresh sweep re-derived all 321 (stripped-then-regrabbed). Residuals routed: the
settlement-law gap (stuck-29) = its own change; width-dimension deadline scaling = small
follow-up (needs an enrich plumb); pre-existing delivery vocab in frame-grabber = /audit.
