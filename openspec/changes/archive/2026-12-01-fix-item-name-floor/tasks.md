# Tasks

## 1 - item-name file-segment floor

- [ ] 1.1 ItemName gains the terminal file-segment floor — in internal/naming/display.go after the _view.title leg return lastSegment(it.RelativePath) when non-empty (precedence override → element → source title → view title → file segment → ""; pathless items keep the "" floor), amend ItemName's doc-comment floor list with the new leg, and repair the floor's test surface: add the red-proven repro (a sources-free, _view-less doc over a pathed item returns the segment — "" on current code) plus a pathless-stays-empty case, and amend the five assertions the floor flips: naming TestItemNameChains terminal case and TestItemDisplayNamePrecedence empty_when_nothing_resolves + no_template_no_composition to E01.mkv, api TestDisplayNameWire film list + detail assertions to Обложка альбома.flac
  verify: go test ./internal/naming -run 'TestItemNameChains|TestItemDisplayNamePrecedence' -count=1 && go test ./internal/api -run TestDisplayNameWire -count=1
- [ ] 1.2 Closure — the full internal/naming and internal/api suites green (no new reds, every floor-flipped assertion green), the delta's scenarios provably carried by the naming and wire suites, precedence byte-identical to pre-fix for every item that resolves a stronger leg
  verify: go test ./internal/naming ./internal/api -count=1
