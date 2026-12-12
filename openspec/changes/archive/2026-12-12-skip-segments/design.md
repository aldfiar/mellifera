# Design

Settled design — transcribed from the converged draft
(`.tmp/skip-segments-design.md`, main tree, 11 Dec 2026; evidence annex
`.tmp/skip-segments-bench-report.md`). Every decision below was ruled in
the design loop (branch findings F1–F7, hybrid adoptions A-H1–H3,
reviewer findings Q1–Q10, spike amendments S1–S3); this document does not
reopen them.

## Context

The SPA skip chip classifies only `chapter`-kind sections
(`web/src/lib/skipSections.ts:37`) and the target releases carry zero
ffprobe chapters, so the chip never fires. `internal/stream` reserves
`SectionKindMarker` (`describe.go:66`) and INV6 forbids producing it
(`doc.go:58`); `projectChapters` (`describe.go:386`) is the only section
producer, from `doc["ffprobe"]` — `Describe` (`describe.go:100`) is pure
over the stored document, called with the full doc at the one call site
(`cmd/mellifera/decision_log.go:95`), so a new namespace rides into the
descriptor without wiring changes. The detector's facts are item-document
namespaces like every other derived fact: doc namespaces in use today
(sources, streams, parsed, ffprobe, _stages, _view, identifiers,
_provenance, _error) leave `markers` free. Janitor registry
(`cmd/mellifera/janitor.go`): interval <= 0 is the off position, fn runs
synchronously in its own loop goroutine, boot pass runs before serving
(`main.go:767`). Knobs ship OFF (`envBool(..., false)`, `main.go:1550`
precedent family). Item-doc writes from cmd follow the eviction-unpublish
decode→set→marshal→`PutItem` shape (`playback.go:715-723`). Re-scan carry
drops only what drift invalidates (`derivedCarry`, `internal/scan/run.go:563`,
drop set at :570). ffmpeg is binary-from-PATH (`defaultFFmpeg`,
`internal/stream/service.go:27`). All anchors verified in the worktree at
48fc869.

## Goals / Non-Goals

Goals: the chip fires on chapter-less series; facts are stored once per
attempt and served forever after; the fleet converges at a bounded,
interruptible cadence; OFF on a never-enabled server means byte-identical
to pre-change (a projector serves envelopes stored earlier by its own
law, regardless of the knob's later position).

Non-Goals (de-scopes, stand unchanged): audio fingerprinting (parked with
evidence, S4 — pre-pass at most, never the judge), manual per-series
range UI, TV-app changes, admin segment management UI, rotating-ad
detection, detector registry/interface (F1: one hardwired detector;
later extraction is mechanical), `class` wire field (F2: title carries
the classification), admin refresh endpoint (R3: v-bump + knob cover it).

## Interfaces

### Pure core — `internal/segments` (new package, doc.go + ≤ 5 exported symbols)

```go
// Clip is one decoded signature window: 1 fps frames of 64x36 gray bytes,
// starting at Offset seconds of the episode timeline.
type Clip struct { Offset float64; Frames [][]byte }

// Episode is one episode's detection input: known duration plus the head and
// tail windows the shell decoded (nil clip = window unavailable).
type Episode struct { Duration float64; Head, Tail Clip }

// Segment is one confirmed, position-classified range in one episode's
// timeline.
type Segment struct { Start, End float64; Kind string; Matches int }

// Detect runs the consensus over the picked episodes and returns, per input
// index, the segments detected for THAT episode ([] when none — honest
// absence). Pure: bytes in, facts out.
func Detect(eps []Episode) [][]Segment
```

Frozen constants (unexported, one block beside Detect; thresholds are
probe-confirmed — no tuning during build):

```go
const (
    l1Max          = 6.0  // per-second L1 distance ceiling (probe-validated)
    minSegSec      = 30   // eyecatch/short-block floor (matched seconds)
    gapTolSec      = 3    // bridged non-consensus seconds inside a run [S1]
    runMinFrac     = 0.75 // matched fraction of a bridged run's span [S1]
    shiftSearchSec = 10   // alignment drift search, +/- seconds
    headMarginSec  = 45   // intro classification: start within N of 0
    tailMarginSec  = 45   // credits classification: end within N of duration
    windowSec      = 300  // decoded head/tail window length
    seekSlackSec   = 15   // keyframe-seek slop allowance [S2]
    maxEpisodes    = 6    // episodes picked per pass (candidates + context)
    windowExecTTL  = 10 * time.Minute // per-window exec timeout (2x window)
)
```

`CurrentVersion` (exported const beside Detect — the sweep shell must read
it across the package boundary, hence exported) lives with the rules it
versions; the shell reads it for the candidate gate and stamps it on every
write (Q4).

Algorithm (per the user's sketch): (1) align — reference is the FIRST
candidate with a usable window (never silently a converged context
episode, A-Q1), frames compared by distance-from-end (tail) /
distance-from-start (head), delta searched ±`shiftSearchSec` at 1 s
steps, per-second L1 ceiling `l1Max`; (2) seed-and-extend, gap-tolerant
[S1] — a run carries >= `minSegSec` matched seconds, bridging up to
`gapTolSec` non-consensus seconds, matched >= `runMinFrac` of span;
disjoint runs survive; (3) consensus floor `min(2, N-1)`, `matches`
records the actual count (F7 confirmed frozen); (4) classify by position
per episode's own timeline — tail-aligned end within `tailMarginSec` of
duration → `credits`, head-aligned start within `headMarginSec` of 0 →
`intro`, else discarded; no merging (F4 accepted).

### Storage — `doc["markers"]` envelope

```json
"markers": {
  "v": 1,
  "segments": [
    {"start": 1416.0, "end": 1490.5, "kind": "credits", "matches": 3}
  ]
}
```

- `v` — the detection-rule version (int) the envelope was produced under.
- `start`/`end` — THIS episode's seconds (floats; round3 on the wire).
- `kind` — closed vocabulary `intro | credits`; only classified segments
  stored.
- `matches` — consensus evidence; audit/debug, never read by serving.
- Rejected fields (R4): `detector`, `detected_at` — no consumer; `v` is
  the only decision input.
- Write-on-attempt law (A-Q2): every candidate ENTERING a pass is stamped
  at current `v` — segments or empty, window success OR failure. The
  envelope never projects, so a mis-converged series cannot lie to
  serving; the `v` bump is the recovery lever.

### Projector contract — `internal/stream/describe.go`

One new unexported `projectMarkers(any) []map[string]any` beside
`projectChapters`, mirroring its exact shape (Q7): usable start required,
`end > start` required, `kind` must be in `{intro, credits}` else the
segment is DROPPED (open vocabulary rejected — an unknown kind would
render a chip-less "Section N" button in the Sections row), `title =
kind`, round3 precision, merged with the chapter list ordered by start,
absent/unreadable namespace → nil (fail-open). Envelope fields never
project. Each stored segment becomes
`{"kind": "marker", "start": 1416.0, "end": 1490.5, "title": "credits"}`.
The classification rides the EXISTING `title` field — the SPA classifier
accepts it with a one-line change and the wire shape gains nothing. INV6
(`doc.go`) is amended to name the one permitted producer.

### Sweep shell — `cmd/mellifera/segments_sweep.go`

Janitor task `segments`, interval = knob off → 0 (off position), on →
locked `15 * time.Minute` (`recsInterval` precedent, `recs_janitor.go:23`).
No wake channel (ticker-only). One pass: group ready items by
`parsed.series_relative_path` (`QueryItems` + doc decode, viewer
`access.System()` — the cmd-side idiom; groups need >= 2 episodes with
known duration + absolute_path); candidate gate per episode = envelope
`absent || v != segments.CurrentVersion`; pick first group with >= 1 candidate
(stored order); fill up to `maxEpisodes` = candidates first, converged
siblings (current-v envelope) as CONSENSUS CONTEXT (A-Q1 starvation fix);
decode 2 windows per picked episode (`ffmpeg -ss <offset> -i <abs_path>
-t 315 -vf fps=1,scale=64:36,format=gray -f rawvideo -` with
`-skip_frame nokey` [S3: keyframe-only, 12x CPU at identical detection],
`-threads 1`, arg-slice, stdout ~2304 B/s, under
`exec.CommandContext` + `windowExecTTL`); `Detect` over ALL picked
episodes; write `doc["markers"]` for CANDIDATES ONLY (decode → set →
marshal → `PutItem`); return after ONE series. Input `-ss` keyframe seek
carries up to ~one GOP of slop (observed +14 s, S2) — `seekSlackSec`
overshoots the window, delta search + 45 s margins absorb the residual;
boundary precision is ±~15 s, quantized to the source's keyframe interval
under keyframe-only decode (fine GOPs improve it; the chip is unaffected;
boundary refinement is a possible follow-up, not v1).

Required sweep tests (A-Q1, A-Q10): (a) new-episode-in-converged-series
converges; (b) single-candidate-with-context consensus; (c)
window-failure convergence stamps the empty envelope and the fleet
advances.

### SPA scope — four touched files (A-Q6)

1. `web/src/lib/api.ts:327` — kind comment amendment (task 2.2, when
   markers land).
2. `internal/stream/testdata/golden/sections_chapters.json` — one marker
   vector (optional `markers` input field; `expected_skip: [null]`,
   green under the OLD classifier; task 2.2).
3. `web/src/lib/skipSections.ts:37` — the classifier line flips (task 5):
   `if (section.kind !== "chapter")` → `if (section.kind !== "chapter" &&
   section.kind !== "marker")`.
4. `web/src/lib/skipSections.ts:5-10` — module comment amendment + the
   marker vector's `expected_skip` update (task 5).

Fixture-count consequence (verified in source): BOTH golden halves
hard-code the vector count — `sections_golden_test.go` ("want 7") and
`skipSections.test.ts` (`toHaveLength(7)`); task 2.2 bumps both to 8 and
amends the Go golden loop to consume the optional `markers` input when a
vector carries it. The fixture's `web_defensive` block carries a marker
section titled "Intro" expected null BY KIND — after the flip that title
would classify, so task 5 retitles it to a non-lexicon title (e.g. "Cold
Open"; `expected_skip` stays null) and amends the defensive it()/comment
wording on both halves (the Go-side wording lands in task 2.2).
Everything downstream (SkipKind, chip copy, tone map,
Player wiring, credits-completion write) is unchanged — the marker's
title lands in the existing lexicons. Accepted side effect (F3): marker
sections also render in the Player's Sections row as click-to-seek
buttons titled "intro"/"credits" — zero code, arguably useful; not
patched.

### Watched floor — `cmd/mellifera/watched.go` (AC-9, severable)

One new unexported reader beside `creditsStartSeconds` (:84): earliest
`start` among `doc["markers"]["segments"]` with `kind == "credits"`,
mirroring the chapter reader's guards (usable start, `end > start`,
earliest start), folded into `episodeWatched` (:49) AFTER the chapter
attempt — chapter facts keep explicit priority. ~15 LOC + test.

## Spec-delta mapping

1. `packaged-playback` "Sections from container chapters" — reservation
   sentence rewritten (marker produced only from the stored markers
   namespace, never from container chapters or client input).
2. `packaged-playback` "Sections from detected markers" (new) — closed
   projector, fail-open, envelope `v` never on the wire, serve path
   never probes/detects/writes, ffprobe-drift drop named.
3. `packaged-playback` "Completion-aware watched semantics" — distinct
   WHEN clause for detected credits; chapter priority in every
   combination.
4. `web-ui` "Skip intro/credits chip" — classifier accepts marker-kind
   sections with lexicon titles; never-fabricate law untouched.
5. Code-side law: `internal/stream/doc.go` INV6 amended.
6. `skip-detection` (new capability) — sweep, envelope, candidate gate,
   knob, re-scan law.

## Risks / Trade-offs

- [Per-episode margin can drop a true ED (F5)] → accepted: honest absence
  per episode; pooling offsets across the series is rejected branch-2
  flexibility.
- [Same-v residual after partial re-detect (F6)] → accepted + lever:
  converged siblings stand; a `v` bump rewrites the fleet wholesale at
  the bounded cadence (~4 series/hour; ~12.5 h at 50 series, ~2 days at
  200+; prod is dozens of series; knob is the off-switch).
- [Weak N=2 consensus (F7)] → confirmed frozen `min(2, N-1)`: a fixed
  floor of 2 would silently disable 2-episode series.
- [Boundary precision ±~15 s, GOP-quantized (S2/S3)] → accepted v1:
  skip-chip behavior is unaffected; refinement is a possible follow-up.
- [PATH-stubbed ffmpeg joint test may prove flaky (Q10)] → ruled
  fallback: task 4's verify names the joint pass prod-only with the
  doc-only tests as the gate duty.
- [Marker sections render in the Sections row (F3)] → accepted: zero
  code, arguably useful; closed vocabulary guarantees the buttons read
  "intro"/"credits", never machine strings.

## Migration Plan

No DB migration — the namespace rides the JSON document column. The knob
ships OFF: an upgraded server is behaviorally byte-identical (AC-5).
Enabling: set the env knob; boot pass runs one series before serving;
fleet converges at ~4 series/hour. Rollback: unset the knob (stored
envelopes are inert — the projector serves them, so a full rollback also
removes serving; envelopes in documents are harmless residue). A
threshold retune ships as a `CurrentVersion` bump: stamped series re-enter
detection automatically at the bounded cadence.

## Open Questions

None — the design loop closed with every finding folded (F1–F7, A-H1–H3,
Q1–Q10, S1–S3). The one judgment call surfaced for GATE 1: the
window-exec joint test's PATH stub is the only novel test machinery in
the plan; task 4's verify carries the ruled fallback.
