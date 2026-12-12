# skip-detection Specification

## Purpose
Detects skippable OP/ED segments in serial episodes whose files carry no
container chapters, by finding video blocks that repeat across a series'
episodes (cross-episode consensus) and recording them per episode in the
item document's `markers` namespace for the playback descriptor to serve.

## Requirements

### Requirement: Cross-episode consensus detection

The detector SHALL record a segment for an episode only when a repeated
video block reached cross-episode consensus in that pass: the block's
matched seconds agree with at least `min(2, N-1)` sibling episodes of the
pass (N = episodes in the pass), the matched length is at least the
30-second segment floor, and the block is position-classifiable — its end
within the tail margin of that episode's duration (`credits`) or its
start within the head margin of zero (`intro`). Blocks matching none of
the position classes (middle-of-episode repeats) SHALL be discarded —
honest absence, never stored. The recorded segment carries the episode's
own timeline boundaries (per-episode shifts are legitimate; the length is
the invariant) and the count of agreeing siblings as evidence. A series
with fewer than two usable episodes (known duration plus a readable file
path) SHALL never be grouped, never store an envelope, and never block
the pass's series pick.

#### Scenario: Repeated ending reaches consensus and is stored

- **WHEN** a pass compares six episodes of a series whose ending block repeats near-identically in each (aligned by distance from the end, per-second frame distance under the ceiling)
- **THEN** each episode's markers namespace records that episode's ending range with kind `credits` and the agreeing-sibling count as evidence

#### Scenario: Non-repeating content stores nothing

- **WHEN** a pass's episodes carry no block that repeats across them under the matching law
- **THEN** no segment is stored for any episode of the series

#### Scenario: Middle-only repeat is discarded

- **WHEN** a qualifying repeated block sits entirely inside the episodes — its end beyond the tail margin and its start beyond the head margin
- **THEN** the block is discarded and no segment is stored — middle repeats are never served as skippable

#### Scenario: A sub-two-episode series is never grouped

- **WHEN** the sweep groups episodes by series and a series carries fewer than two episodes with a known duration and a readable file path
- **THEN** the series stores no envelope and never becomes the pass's pick

### Requirement: The markers envelope and write-on-attempt

Detection results live in the item document's `markers` namespace as one
envelope: a version stamp naming the detection-rule version that produced
it, plus the detected segments. Every candidate entering a pass SHALL be
stamped with an envelope at the current rule version — detected segments
when consensus found them, an empty segment list otherwise, regardless of
whether its windows decoded successfully or failed (a decode error, short
read, or timed-out window is the failure path and stamps the empty
envelope the same as honest absence). The envelope is bookkeeping and
detection evidence only: it SHALL never project a serving section by
itself, and the version stamp SHALL never appear on any serving surface.
The version stamp is the re-detection lever: an envelope whose version
differs from the current rule version SHALL re-enter detection as a
candidate.

#### Scenario: A candidate without consensus is stamped empty

- **WHEN** a candidate episode passes through a sweep pass and consensus finds no classifiable segment for it
- **THEN** its document carries an envelope at the current rule version with an empty segment list, and the episode stops being a candidate

#### Scenario: A failed window decode stamps the same envelope

- **WHEN** a candidate's window decode fails (non-zero exit, short read, or timeout)
- **THEN** the candidate is still stamped with the empty envelope at the current rule version, the failure is logged, and the episode stops being a candidate

#### Scenario: A version-mismatched envelope re-enters detection

- **WHEN** the detection-rule version changes and the sweep re-runs against a series whose envelopes carry the older version
- **THEN** every episode of the series is a candidate again and re-detection proceeds at the bounded cadence

### Requirement: Bounded sweep

The sweep SHALL run as a janitor task whose passes are synchronous in the
task's own goroutine at a locked cadence — one task's passes can never
overlap — and each pass SHALL process at most ONE series. A pass SHALL
decode at most two windows (head, tail) of at most the 300-second window plus the 15-second keyframe-seek slack
length per episode for at most six picked episodes, with decoding
restricted to a single thread, and each window decode SHALL run under its
own timeout whose expiry is that window's failure path — a hung decode
can never block the task loop. Every pass failure SHALL log and skip; the
pass is never load-bearing for serving. With the knob enabled, the boot
pass SHALL run exactly one series' pass before serving begins — the same
bound as a regular tick.

#### Scenario: A pass caps at one series

- **WHEN** the fleet carries many candidate series and a sweep pass runs
- **THEN** the pass processes exactly one series and returns — the fleet advances across passes at the locked cadence

#### Scenario: A hung window decode cannot block the loop

- **WHEN** a window decode exceeds its timeout
- **THEN** the window fails as the attempt-failure path, the candidate still receives its attempt stamp, and the task loop continues on schedule

#### Scenario: An enabled boot pass stays bounded

- **WHEN** the server boots with the knob enabled
- **THEN** exactly one series' pass runs before serving begins — bounded startup, the same one-series bound as a tick

### Requirement: Candidates-first pick

The sweep's series pick SHALL be candidates-first: a series is a
candidate while any of its episodes' envelope is absent or
version-mismatched, and the pass SHALL pick the first group (in stored
order) carrying at least one candidate. Within the picked series the
pass SHALL fill its episode cap with candidates first (stored order) and
SHALL fill remaining slots with already-stamped siblings of the current
version as consensus context — so a new episode added to a converged
series is picked, sits alongside its converged siblings, and can reach
the consensus floor against them. A series with more candidates than the
cap SHALL progress across passes until every candidate is stamped.

#### Scenario: A new episode in a converged series converges

- **WHEN** a new episode is added to a fully stamped series and a pass runs
- **THEN** the new episode is picked first, its converged siblings fill the remaining slots as context, the new episode reaches the consensus floor against them, and its envelope is written

#### Scenario: A single-candidate series reaches consensus against context

- **WHEN** a series carries exactly one candidate whose siblings all carry current-version envelopes
- **THEN** the pass decodes the candidate plus context siblings and the candidate can reach the consensus floor against them

#### Scenario: Stamped series are skipped

- **WHEN** every episode of a series carries a current-version envelope
- **THEN** the series is not a candidate and the pass picks the next candidate-bearing series

### Requirement: Detection knob ships off

The `MELLIFERA_SKIP_DETECT` knob SHALL default to disabled. Disabled, the
sweep task SHALL NOT be registered: no boot pass, no ticks, zero ffmpeg
invocations, and nothing further is written — on a server where the knob
was never enabled no envelope exists to project, so descriptors are
byte-identical to the pre-change server (a projector serves any envelope
stored earlier by the marker-projection requirement's own law, not the
knob's). Enabled, the task is registered at the locked cadence
with the boot pass of the bounded-sweep requirement.

#### Scenario: Default-off invocations and descriptors

- **WHEN** the server runs with `MELLIFERA_SKIP_DETECT` unset and no markers envelope exists in its store (the knob was never enabled)
- **THEN** no sweep task is registered, no ffmpeg detection invocation ever runs, and descriptors for all items are byte-identical to a server without the change — nothing exists to project

#### Scenario: Enabling the knob turns the sweep on

- **WHEN** the server boots with `MELLIFERA_SKIP_DETECT` enabled
- **THEN** the sweep task is registered, the boot pass runs one series before serving, and passes continue at the locked cadence

### Requirement: Markers survive re-scan by their base

A re-scan SHALL carry an episode's markers namespace forward verbatim
while the episode's parse facts are unchanged. When the episode's ffprobe
base drifts (the file's bytes changed), the markers namespace SHALL drop
together with the other content-derived namespaces — content-level drift
invalidates content-level derived facts — and the candidate gate then
re-detects the episode automatically at the bounded cadence.

#### Scenario: Parsed-unchanged re-scan carries markers forward

- **WHEN** an episode is re-scanned and its parse facts are unchanged
- **THEN** its markers namespace is carried forward verbatim — no re-detection work is spent on it

#### Scenario: ffprobe drift drops markers and re-detection follows

- **WHEN** an episode is re-scanned and its ffprobe facts drift (the file changed)
- **THEN** the markers namespace is dropped alongside the streams namespace, and with the knob enabled the episode becomes a candidate that the sweep re-detects
