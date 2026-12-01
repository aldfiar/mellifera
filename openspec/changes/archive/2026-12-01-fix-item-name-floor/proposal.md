# Proposal

## Why

18 of 552 production items serve `display_name: ""` — a nameless card on the
wire. They are frame-grabber-only items (live example `itm_6_30ee52a4de6f1652`,
`vr/japan/urvrsp00412-2.mp4`): no parsed sources, no episode facts, no
`_view.title`, so `Namer.ItemName`'s chain (override → element → title walk →
view title) falls off the end and returns `""`. The series composer already
floors to the path's last segment as its last resort; the item chain lacks the
same leg.

## What Changes

- `Namer.ItemName` (internal/naming/display.go) gains ONE terminal floor:
  after the `_view.title` leg, the file's own last path segment
  (`lastSegment(it.RelativePath)` — the package helper the series chain
  already uses). Precedence otherwise unchanged: override → element → source
  title → view title → file segment → `""`. An item with no relative path
  keeps the `""` floor. The doc comment's floor list gains the leg.
- The floor's test surface is repaired: a red-proven repro case asserts the
  segment on a sources-free, `_view`-less doc (returns `""` on current code,
  the file's name post-fix), a pathless-stays-empty case pins the `""` floor,
  and the assertions the floor flips are amended — three naming-package cases
  and two api wire cases whose fixtures carry real relative paths.
- Spec delta: display-naming's "Item display name composition" requirement is
  MODIFIED — the floor law gains the file-segment leg and its scenarios are
  amended accordingly.

Acceptance: an unparseable item renders its file's own name; override /
element / title precedence is byte-identical to pre-fix for every item that
resolves any stronger leg; the existing ItemName suite stays green.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `display-naming`: the "Item display name composition" requirement's
  terminal floor gains the file's last path segment as the leg between
  `_view.title` and `""`.

## Impact

- Code: internal/naming/display.go (`ItemName` + its doc comment — the only
  production change), internal/naming/display_test.go,
  internal/api/display_wire_test.go (amended assertions).
- Wire: none — `display_name` stays an always-present string; the SPA already
  renders whatever name arrives, so its em-dash placeholder now fires only
  for pathless items.
- No API shape, store, migration, or dependency changes.
