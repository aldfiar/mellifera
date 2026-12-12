# Proposal

## Why

Serial episodes with baked-in OP/ED/ad blocks never get the SPA skip chip
(watch-flow-polish 3.1): the chip classifies only `chapter`-kind sections,
and the target releases (AniDub WEBRip mp4s) carry zero ffprobe chapters.
Probes prove the ending block repeats near-identically across a series'
episodes, so a cross-episode video-consensus detector can recover skippable
ranges where the container offers none — turning the reserved but
never-produced `marker` section kind into a real serving surface.

## What Changes

- New pure detector core `internal/segments`: seed-and-extend over
  1 fps 64x36 gray frame windows, gap-tolerant runs, cross-episode
  consensus floor `min(2, N-1)`, position-only classification into the
  closed vocabulary `intro | credits`; unclassifiable repeats are never
  stored (honest absence).
- New janitor sweep `cmd/mellifera/segments_sweep.go` behind the knob
  `MELLIFERA_SKIP_DETECT` (default OFF): candidates-first pick of ONE
  series per 15-minute pass, bounded keyframe-only ffmpeg window decodes
  (`-skip_frame nokey`, `-threads 1`, per-window `exec.CommandContext`
  timeout), results written to the item document's `markers` namespace —
  segments or empty envelope — on every attempt (write-on-attempt).
- Serving projection: marker-kind sections project from `doc["markers"]`
  beside chapter sections with the classification as the title; the
  projector's kind vocabulary is closed, envelope fields never reach the
  wire; INV6 amended to name the one permitted producer.
- Re-scan: a parsed-unchanged re-scan carries `markers` forward verbatim;
  an ffprobe drift drops it (one line in `derivedCarry`'s drop set) and
  the sweep re-detects; a version-mismatched envelope re-enters detection.
- SPA: the skip classifier accepts `marker`-kind sections whose served
  title matches the existing lexicons — one classifier line plus
  fixture/comment amendments; the never-fabricate law is untouched.
- Watched floor (severable): `episodeWatched` also reads detected credits
  from the markers namespace when no chapter-kind credits section
  classifies — chapter facts keep explicit priority.

## Capabilities

### New Capabilities

- `skip-detection`: the cross-episode repeated-segment detector — the
  bounded sweep, the candidates-first pick and candidate gate, the
  `markers` envelope storage law (write-on-attempt, version stamp), the
  consensus and honest-absence laws, and the OFF-by-default knob.

### Modified Capabilities

- `packaged-playback`: "Sections from container chapters" — the marker
  reservation sentence is rewritten (produced only from the stored markers
  namespace, never from container chapters or client input); new
  requirement "Sections from detected markers" — the closed projector and
  its serving law; "Completion-aware watched semantics" — a distinct WHEN
  clause feeding detected credits into the watched predicate with chapter
  priority.
- `web-ui`: "Skip intro/credits chip" — the classifier also accepts
  `marker`-kind sections classified by served lexicon title; the
  never-fabricate law itself is unchanged.

## Impact

- New package `internal/segments` (pure core, ≤ 5 exported symbols: the
  Clip/Episode/Segment/Detect surface plus the exported `CurrentVersion`
  the sweep shell reads across the package boundary).
- `internal/stream`: `describe.go` gains `projectMarkers` merged beside
  `projectChapters`; `doc.go` INV6 amended; golden fixture
  `internal/stream/testdata/golden/sections_chapters.json` gains one
  marker vector; both golden tests (Go + SPA) consume it.
- `internal/scan/run.go`: `derivedCarry` drop set gains `"markers"`.
- `cmd/mellifera`: new `segments_sweep.go`; `main.go` knob + janitor
  registration; `watched.go` marker reader.
- `web/src/lib`: `skipSections.ts` (classifier line + module comment),
  `api.ts` (kind comment), `skipSections.test.ts` (golden length).
- No new Go or npm dependencies; ffmpeg keeps the existing os/exec
  arg-slice invocation; DB schema untouched (JSON document column gains a
  namespace); the descriptor wire shape `{kind, start, end?, title?}`
  gains no fields.
