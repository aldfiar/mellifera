# Spec Delta

## MODIFIED Requirements

### Requirement: Skip intro/credits chip

While the playhead is inside a served section classified as an intro or
credits range — a served section (`kind` `chapter` or `marker`) carrying
start and end whose served `title` classifies it — the player SHALL render
a soft chip over the video's bottom-right corner: «Пропустить вступление»
for an intro range, «Пропустить титры» for a credits range. The chip SHALL
present across a windowed lookup — from ten seconds before a range's start
through its end — and SHALL stay fully visible and activatable for the
whole in-range stay: no in-range timeout, no in-range fade, and never a
state in which the chip is invisible or non-interactive while the playhead
remains inside the range. When the playhead leaves the range the chip
SHALL unmount behind a short exit fade, and the exiting chip SHALL accept
no activation. A section whose title classifies as neither, a section
without an end, or the absence of sections SHALL render no chip — the SPA
never fabricates a skip range; a marker-kind section qualifies only
because the server projects it with a lexicon title, never because the
client invented a range. Activating the chip — from inside the range or
from the pre-roll window — SHALL seek past the section's end with a
standard media seek, and the activation SHALL be guarded one-shot: when
the seek lands back inside the same range within a short guard window and
no user-initiated seek intervened, the player SHALL re-seek past the end
exactly once — never looping, never fighting a user seek.

#### Scenario: Chip appears inside the intro range

- **WHEN** playback passes into a chapter section whose title classifies as an intro
- **THEN** the chip «Пропустить вступление» renders over the video's bottom-right corner

#### Scenario: Activation seeks past the section end

- **WHEN** the chip is activated
- **THEN** the media seeks to the classified section's end using a standard media seek

#### Scenario: Chip fades and returns on seek

- **WHEN** the playhead leaves the classified range
- **THEN** the chip unmounts behind a short exit fade and the exiting chip accepts no clicks; and when a later seek lands inside the range again, the chip returns immediately — fully visible, nothing to re-arm

#### Scenario: Chip presents in the pre-roll window

- **WHEN** playback sits inside the ten-second window before a classified range's start
- **THEN** the chip renders with that range's copy — and activating it seeks past the range's end exactly as an in-range activation does

#### Scenario: Before the pre-roll window renders no chip

- **WHEN** playback sits earlier than ten seconds before the nearest classified range's start
- **THEN** no chip renders

#### Scenario: Chip holds for the whole in-range stay

- **WHEN** the playhead stays inside a classified range well past four seconds
- **THEN** the chip is still fully visible and a click at that moment still seeks past the range's end — no timeout, no fade, nothing to re-arm

#### Scenario: Seek within the range never hides the chip

- **WHEN** the chip has been visible for over four seconds and a seek lands within the same range
- **THEN** the chip stays visible and clickable — no fade state exists to re-arm

#### Scenario: Unclassified chapter renders no chip

- **WHEN** a chapter section's title classifies as neither intro nor credits
- **THEN** no chip renders while playback is inside that range

#### Scenario: Marker section drives the chip like a chapter

- **WHEN** playback passes into a marker-kind section whose served title classifies as credits
- **THEN** the chip «Пропустить титры» renders, and activating it seeks past the section's end — identical behavior to a chapter-kind credits range

#### Scenario: Landing back inside the range re-seeks once

- **WHEN** activation seeks past the section's end and the player's next playhead readout still sits inside the same range with no user seek in between
- **THEN** the player re-seeks past the end exactly once, and a readout still inside the range after that triggers nothing further

#### Scenario: User seek cancels the landing guard

- **WHEN** the landing guard is armed and a user-initiated seek happens within the guard window
- **THEN** the player performs no re-seek — the guard never fights the user
