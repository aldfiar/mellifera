# Diagnosis handoff — fix-item-name-floor (session, 2026-11-30)

Root cause (read-verified, live-evidenced): ItemName (internal/naming/display.go:319-333)
floors override → ElementName → SourceTitle → viewTitle — and viewTitle reads ONLY
doc._view.title. An item document with no parsed sources and no _view (prod lib-6 class:
18/552 items, all frame-grabber-only — e.g. itm_6_30ee52a4de6f1652,
vr/japan/urvrsp00412-2.mp4) composes display_name = "" — a NAMELESS card on the wire.

The series composer floors to path segments (seriesAlternates: "parser-title, dir-name,
and path-segment floors") — items lack the same last-resort leg. The composer never
fabricates; the file's own name is real data, not fabrication.

Repro requirement: a test asserting ItemName over a sources-free, _view-less item doc
returns the path's last segment (RED today — returns ""; GREEN post-fix). Plus: override
still wins; parsed-title items unchanged (the existing ItemName suite stays green).

Fix shape: append the floor in ItemName — lastPathSegment(it.RelativePath) (the existing
helper the series alternates use) as the terminal leg. Precedence unchanged otherwise.
