# Spec Delta

## MODIFIED Requirements

### Requirement: Watch-flow affordances on TV

The player overlay's controls layer SHALL mirror the SPA's shipped
affordances: OK-revealed info blocks (episode title/description, cast,
series About — the served metadata projection only, absent → absent), a
skip chip (intro or credits) that presents from ten seconds before a
served classified range's start through its end — chapter- and
marker-kind alike — that stays fully visible for the whole in-range stay
and unmounts behind a short exit fade when the playhead leaves the range,
and an auto-next card on an episode's ended edge whose countdown seconds
come from the served watch-defaults — no usable served value means no
countdown and never autoplay. The chip's activation — OK inside the
range's presentation window — seeks past the range's end, is re-asserted
once when the post-skip landing puts the playhead back inside the same
range with no user seek in between, and never fights a user seek. No
TV-specific wire shapes. The passive overlays (preparing/polling/dead)
exit on Back — never a trap — and a served voiceovers list is cyclable by
the audio-track key within the plan's pick space.

#### Scenario: Skip chip appears in range

- **WHEN** playback is inside a parsed skip section — chapter or marker — or inside its pre-roll window
- **THEN** the «Пропустить вступление» (or «Пропустить титры») chip renders and OK seeks past the range, whether or not the controls layer is revealed (the routing law is the player-controls requirement's)

#### Scenario: Chip holds for the whole stay

- **WHEN** playback remains inside the served range well past any earlier fade window
- **THEN** the chip remains fully visible — no in-range fade runs on TV

#### Scenario: TV landing re-assert

- **WHEN** OK activates the skip and the next playhead readout still sits inside the same range with no user seek in between
- **THEN** the player re-seeks past the range's end exactly once — a later stuck readout triggers nothing

#### Scenario: Info blocks are field-driven

- **WHEN** the controls layer renders for an episode with no description field
- **THEN** the description block is absent, the other blocks render from their fields

#### Scenario: No served countdown never autoplays

- **WHEN** the auto-next card opens and the watch-defaults shape has not answered or is malformed
- **THEN** the card renders without a countdown and never autoplays — the manual play path stays available

#### Scenario: Back exits the preparing or dead overlay

- **WHEN** the player overlay shows the preparing/polling banner or the dead banner and Back is pressed
- **THEN** the overlay exits to the prior surface — the passive states are never a trap

#### Scenario: Voiceover cycle within the served plan

- **WHEN** the playback plan serves voiceovers and the audio-track key is pressed on the Active overlay
- **THEN** the pick advances and wraps within the plan's pick space (the k+1 track mapping rides); a plan with no voiceover picks never acts

#### Scenario: Cast renders one row per served entry

- **WHEN** the controls layer renders the cast block
- **THEN** each served cast entry renders as its own row (name + role; a 24dp portrait tile only when the entry serves a portrait URL) — the joined single line never renders

### Requirement: Chip idiom law

Filter, genre, and settings chips SHALL render the SPA chip idiom: a fully
rounded pill with a transparent surface and a 1px #1E293B border carrying
muted text; the active chip SHALL invert — solid #F8FAFC surface with
#020617 text. The player's skip chips SHALL render the SPA per-kind pastels
(intro sky, credits violet) as a light pastel surface with its dark kind
text inside a rounded bordered card; the auto-next card SHALL render the
emerald pastel the same way. The skip chip SHALL hold fully opaque for its
whole in-range stay; only its exit SHALL fade — when the playhead leaves
the range its opacity animates progressively down to transparent across a
short exit window, never a one-frame snap — and no fade SHALL run while
the playhead remains inside the range.

#### Scenario: Idle chip renders the pill

- **WHEN** a folder, facet, genre, or settings chip renders unselected
- **THEN** it is a fully rounded transparent pill with a thin slate border and muted text

#### Scenario: Active chip inverts

- **WHEN** a chip is the active selection
- **THEN** it renders the solid #F8FAFC surface with #020617 text

#### Scenario: Skip chip holds fully opaque

- **WHEN** the skip chip has been visible inside a served range past four seconds
- **THEN** it remains fully opaque — no in-range fade runs while the playhead stays inside

#### Scenario: Skip chip fades progressively

- **WHEN** the playhead leaves the served range
- **THEN** the chip's opacity animates progressively down to transparent across the short exit window — never a one-frame snap, and never while the playhead remains inside the range

### Requirement: Player controls chrome

The player overlay's revealed controls SHALL carry the web's chrome: a top
title bar — the served episode identity at HEADING over a top gradient,
read from the same served info blocks the info column reads (absent → no
bar); the identity line is the two-leg join the SPA's info column renders
(eyebrow · episode title, e.g. «S01E02 · Название серии»; a film floors to
its served display name — the served blocks carry no series-name leg, and
inventing one would break the served-names law); a seek bar 6dp thick with
a 14dp knob at the playhead (accent fill
kept); the clock at READOUT, the key-hint legend at SMALL, info headings at
SMALL with body lines at META, and the voiceover line at META. The auto-hide
timing and the key routing (arrows seek; OK toggles/reveals — except with
the playhead inside a served classified range's presentation window, where
OK skips past the range regardless of the controls layer) are unchanged.

#### Scenario: Title header renders from served blocks

- **WHEN** the controls reveal for a playback whose served info blocks carry the episode identity
- **THEN** the title bar renders the two-leg identity line (SxxEyy · episode title; a film: the served display name) at HEADING over the gradient; a playback without served info renders no bar

#### Scenario: The knob marks the playhead

- **WHEN** the controls render with the seek bar
- **THEN** the bar is 6dp thick and a 14dp knob sits at the current playhead position

#### Scenario: Auto-hide unchanged

- **WHEN** the controls are revealed and the hide window elapses without input
- **THEN** the controls hide on the same timing as before this change

#### Scenario: OK in range skips with controls hidden

- **WHEN** the playhead sits inside a served classified range's presentation window with the controls layer hidden and OK is pressed
- **THEN** the player skips past the range's end — no reveal step first; outside the window today's law stands (hidden → reveal, shown → toggle)

#### Scenario: Pause stays on the media key

- **WHEN** the playhead is inside the window with the controls layer hidden and the PlayPause media key is pressed
- **THEN** playback toggles — the OK skip does not take over pause
