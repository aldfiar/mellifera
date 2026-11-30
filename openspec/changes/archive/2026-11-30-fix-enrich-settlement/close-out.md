# Close-out — fix-enrich-settlement

Archived 2026-11-30. Satellite `dynamic-metadata-filters+fix-enrich-settlement`
(base cc70a46 — carries the frame-grabber timeout fix), merged into
`feature/dynamic-metadata-filters`.

Root cause (wf-debugger, red trio proven): settle gated behind `enriched` which gated
behind >=1 success — terminal-but-zero-success chains froze forever (skip-only →
pending; no_data-only → a lying parsed; exhausted-only → pending). ready's B1
definition already named the state; only reachability was broken.

Fix: two state rows (pending/parsed --settled--> ready) + settle's precondition widened
to the in-flight set {pending, parsed, enriched}. Success-gated semantics byte-identical;
still-progressing chains rest at enriched. The trio repro red-proven pre-fix.
GATE 2 APPROVED clean (reviewer re-ran 3/3; the 1.3 reconciliation — two legacy pins
re-based on statusNew rows — audited clean on all four duties).

Residuals seeded: the skip-churn quiet-down (P3 — ~200 rows re-persisted every sweep);
the parsed-with-ns scan-vs-queue write race (P3, suspected not reproduced); statusNew
exclusion (no prod shape). Prod effect once deployed: the frozen rows (lib-4's 6 anime
rows frozen since Nov 13, lib-6's remainder) settle to ready on the next sweep pass —
no operator action needed.
