# Close-out — fix-item-name-floor

Archived 2026-12-01. Satellite `dynamic-metadata-filters+fix-item-name-floor`
(base fc119e6 — carries the frame-grabber + settlement fixes), merged into
`feature/dynamic-metadata-filters`.

Root cause (session-diagnosed, live-evidenced): ItemName's floor chain ended at the
_view title — an unparseable item (no parsed sources, no _view) composed display_name=""
(nameless cards; prod lib-6 class 18/552, e.g. vr/japan/urvrsp00412-2.mp4). The series
composer already floored to path segments; items lacked the leg.

Fix: one terminal floor — lastSegment(RelativePath) after the _view leg, pathless items
keep "". Precedence above byte-identical. Six flip sites landed (3 naming + 2
display_wire + 1 source_admin_preview — the sixth surfaced as a HALT and was authorized
same-concern). GATE 2 APPROVED clean (reviewer re-ran 2/2; precedence axis verified
no-stronger-leg-shadowed).

Real titles for the 18 remain the Identify flow's job (management ⋯ menu) or richer
parser label coverage in the ext-plugins lane — the core renders what the data carries.
Residuals: the living spec's scenario probes reference an api test name that exists only
in internal/naming (pre-existing furniture — docs-pass seed); the em-dash placeholder is
now effectively pathless-only on the wire.
