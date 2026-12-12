# Spec Delta

## MODIFIED Requirements

### Requirement: Skip intro/credits chip

While the playhead is inside a descriptor section classified as an intro
or credits range — a served section (`kind` `chapter` or `marker`)
carrying start and end whose served `title` classifies it — the player
SHALL render a soft chip over the video's bottom-right corner:
«Пропустить вступление» for an intro range, «Пропустить титры» for a
credits range. The chip SHALL render only inside the range, SHALL fade
away after 4 seconds inside it, SHALL return when a seek lands inside the
range again, and activating it SHALL seek past the section's end with a
standard media seek. A section whose title classifies as neither, a
section without an end, or the absence of sections SHALL render no chip —
the SPA never fabricates a skip range; a marker-kind section qualifies
only because the server projects it with a lexicon title, never because
the client invented a range.

#### Scenario: Chip appears inside the intro range

- **WHEN** playback passes into a chapter section whose title classifies as an intro
- **THEN** the chip «Пропустить вступление» renders over the video's bottom-right corner

#### Scenario: Activation seeks past the section end

- **WHEN** the chip is activated
- **THEN** the media seeks to the classified section's end using a standard media seek

#### Scenario: Chip fades and returns on seek

- **WHEN** the playhead stays inside a classified range for 4 seconds
- **THEN** the chip fades; and when a later seek lands inside the range again, the chip returns

#### Scenario: Unclassified chapter renders no chip

- **WHEN** a chapter section's title classifies as neither intro nor credits
- **THEN** no chip renders while playback is inside that range

#### Scenario: Marker section drives the chip like a chapter

- **WHEN** playback passes into a marker-kind section whose served title classifies as credits
- **THEN** the chip «Пропустить титры» renders, and activating it seeks past the section's end — identical behavior to a chapter-kind credits range
