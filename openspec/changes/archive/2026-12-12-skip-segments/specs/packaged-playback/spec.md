# Spec Delta

## MODIFIED Requirements

### Requirement: Sections from container chapters

Container chapters read by the scanner SHALL surface on the playback
descriptor as sections of the shape `{kind, start, end?, title?}` with
`kind: "chapter"`, so a viewer can jump straight to a section. The
`marker` kind SHALL be produced only from the item's stored markers
namespace (the skip detector's consensus records), never from container
chapters and never from client input.

#### Scenario: Chapters ride the stored ffprobe facts

- **WHEN** a movie or episode file carrying container chapters is scanned
- **THEN** the stored ffprobe facts include the chapters with their start, end, and title, so sections project from stored facts without re-probing at play time

#### Scenario: Chapters become sections on the descriptor

- **WHEN** the playback descriptor is fetched for an item whose stored ffprobe facts carry three chapters
- **THEN** the descriptor lists three sections of kind chapter with start, end, and title carried through

### Requirement: Completion-aware watched semantics

The packaging frontier's watched signal SHALL be completion-aware — bare
any-positive-position SHALL never count as watched. An item counts as
watched exactly when its stored position has reached the main content's
end, judged as: the stored duration is known AND the position is at least
90% of that duration, OR the item's stored sections classify a
credits/ending section AND the position has reached that section's start.
The credits classification is the SPA skip-range classifier's rule applied
to stored facts: a chapter-kind section whose trimmed, lowercased title is
in the credits lexicon (credits / титры / ending / outro / ed) with start
and end present and end after start; its start is the credits threshold.
When no chapter-kind section classifies as credits, the credits threshold
SHALL instead be the earliest start among the item's stored markers
namespace's credits-classified segments (end after start) — container-
authored chapter facts keep priority in every combination, and the
detector supplies the threshold only where the container is silent.
Watching up to the ending-credits start — or near it — counts as watched;
100% completion is NEVER required. A position below the credits start AND
below the 90% floor SHALL NOT count as watched; likewise an item whose
stored facts carry neither a usable duration nor a classifiable
credits/ending section (chapter-kind or detected) SHALL NOT count as
watched — both conservative: the serial stays fronted and its unwatched
tail is proactively built.
Proactive (frontier) packaging stays UNWATCHED-ONLY: a serial whose every
episode counts as watched under this predicate stays skipped by the
frontier even when nothing is published, and nothing of it joins the
working set — watched content's packaging path is pack-on-play when its
item is opened for play (POST /play with retry false), never a sweep
enqueue and never a budget-eviction pin. Budget-eviction recency is a
separate signal and stays any-progress-based.

#### Scenario: Reaching the credits start counts watched below the 90% floor

- **WHEN** an episode with a known duration and a classified credits section starting before the 90% point carries a position at or past that section's start but below 90% of the duration
- **THEN** the episode counts as watched and the serial's frontier position advances past it

#### Scenario: Ninety percent of a known duration counts watched without credits

- **WHEN** an episode with a known duration and no classified credits section carries a position at or past 90% of that duration
- **THEN** the episode counts as watched — a near-complete watch never waits for 100%

#### Scenario: Mid-episode below both does NOT count — the tail stays fronted

- **WHEN** a serial's episode carries a position below both its credits start (or it classifies none) and the 90% floor, or its stored facts carry neither a usable duration nor a classifiable credits section
- **THEN** the episode does not count as watched and the serial's unwatched tail stays fronted for proactive packaging — any-positive-position no longer excludes a serial from packaging

#### Scenario: Fully watched zero-build serial stays skipped; pack-on-play is its path

- **WHEN** the frontier sweeps a serial whose every episode counts as watched under the predicate and which has zero published builds
- **THEN** nothing is enqueued and nothing of the serial joins the working set — its packaging path is pack-on-play when its item is opened for play, never a sweep enqueue

#### Scenario: Mixed serial fronts its unwatched tail

- **WHEN** a serial's episodes through K count as watched under the predicate and episode K+1 does not
- **THEN** the frontier position is episode K+1 and it is proactively packaged when eligible (packable, not already packaged, outside its failure cooldown)

#### Scenario: Detected credits floor the watched predicate when no chapter classifies

- **WHEN** an episode carries a stored markers namespace with a credits segment starting before the 90% point, no chapter-kind credits section classifies, and the episode's position is at or past that segment's start but below 90% of the duration
- **THEN** the episode counts as watched and the serial's frontier position advances past it

#### Scenario: Chapter facts outrank detected credits in every combination

- **WHEN** an episode's stored facts carry both a chapter-kind credits section and a detected credits segment with different starts
- **THEN** the chapter section's start is the credits threshold — the detected segment is consulted only when no chapter-kind section classifies

## ADDED Requirements

### Requirement: Sections from detected markers

The playback descriptor SHALL project sections from the item's stored
markers namespace exactly as it projects chapters from the stored ffprobe
facts: pure over the document, never a re-probe, never a detection run,
never a write at serve time. Each stored segment whose kind is in the
closed vocabulary (`intro`, `credits`) and whose boundaries are usable
(both present, end after start) SHALL surface as one section of the shape
`{kind, start, end, title}` with `kind: "marker"` and the classification
as the `title`, merged into the section list ordered by start beside the
chapter sections. A stored segment whose kind is outside the closed
vocabulary SHALL project nothing — no machine vocabulary ever reaches a
screen. An absent or unreadable markers namespace SHALL project no marker
sections (fail-open). Envelope bookkeeping fields (the version stamp)
SHALL never appear on the wire. Re-scan drift of the ffprobe base drops
the namespace with the streams namespace (the skip-detection capability's
re-scan law), after which the sweep re-detects.

#### Scenario: A stored segment projects as a marker section

- **WHEN** the descriptor is fetched for an item whose stored markers namespace carries a credits segment
- **THEN** the section list carries one `marker`-kind section with the segment's start and end and the classification as its title, ordered beside the chapter sections by start

#### Scenario: Absent namespace projects nothing

- **WHEN** the descriptor is fetched for an item whose document carries no markers namespace
- **THEN** no marker sections project and the descriptor is exactly as the chapter sections alone compose it

#### Scenario: Out-of-vocabulary kind projects nothing

- **WHEN** a stored segment's kind is a string outside `intro` and `credits`
- **THEN** that segment projects no section — an unknown classification never renders on a screen

#### Scenario: Envelope version never reaches the wire

- **WHEN** a descriptor projects marker sections for an item with a stamped envelope
- **THEN** no projected section or descriptor field carries the envelope's version stamp

#### Scenario: The serve path never probes or detects

- **WHEN** descriptors are fetched repeatedly for an item whose markers namespace carries segments
- **THEN** every answer projects from the stored document alone — no ffprobe re-probe, no detection run, and no document write occurs at serve time
