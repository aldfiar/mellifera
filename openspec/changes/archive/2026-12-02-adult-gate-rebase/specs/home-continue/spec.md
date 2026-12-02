# Spec Delta

## MODIFIED Requirements

### Requirement: Home continue endpoint

The API SHALL expose `GET /api/v1/home` (browse group, admin+client) returning
`{"continue":[ContinueRow…]}` — at most 50 rows, one per served continue
entity (a card: a touched series or a per-item film entity), bounded
server-side from the progress rows at entity grain. Each ContinueRow SHALL
carry `series_id`, `series_display_name`, `library_id`, `library_name`,
optional `artwork`, optional `current` (`item_id`, `display_name`, optional
`season`/`episode`/`episode_title`, `position_seconds`, optional
`duration_seconds`) — present exactly when the entity's resume pick resolves,
which is the series' highest-started IN-PROGRESS episode's resume facts (an
anchor card omits `current` on the wire entirely) — and optional `next`
(`item_id`, `label`). Rows SHALL be ordered by the recommendation score
descending with `updated_at` descending as the tiebreak (the
recommendation-sorting contract, inherited). `duration_seconds` SHALL be
omitted when the item's document stores no duration — the honest absence a
client renders as a bar-less row. Names and artwork SHALL be composed at
request time over the bounded card set (never from a cache of display bytes).
Rows SHALL be the calling viewer's ledger consumption — viewer-scoped AND
visibility-conjunct: progress rows for libraries outside the caller's visible
set SHALL NOT leak existence through the rail (the recommendation-sorting
visibility mandate, carried onto this route), and names SHALL mute through
the caller's `ChainMutes` exactly as every other browse-group route mutes
them. The visible set excludes restricted libraries for every non-admin
principal (the floor) — the rail omits their rows by the same serve-time
filter. The index behind the route stays shared/full (`access.System()` at
rebuild) — the scoping is serve-side only.

#### Scenario: One request replaces the fan-out

- **WHEN** the home surface loads with several started series
- **THEN** exactly one `GET /api/v1/home` request is made and its response
  alone suffices to render every continue row — no per-series episode fetches

#### Scenario: Ordering follows the inherited contract

- **WHEN** one row's series is partially watched with weighted tags and
  another was started more recently but scores lower
- **THEN** the higher-scored row is served first, ties falling to the more
  recently updated row

#### Scenario: Honest duration

- **WHEN** a continue row's current item carries no stored duration fact
- **THEN** the row omits `duration_seconds` rather than guessing a value

#### Scenario: Invisible libraries never leak through the rail

- **WHEN** a viewer's visible set excludes a library that holds started
  progress rows, and that viewer calls `GET /api/v1/home`
- **THEN** the served rail carries no rows from it — no ids, no names, no
  counts — while the same request from a viewer holding the grant serves
  them

#### Scenario: A restricted library's rows never leak through the rail

- **WHEN** a viewer holds started progress inside a library that flips restricted and calls `GET /api/v1/home`
- **THEN** the served rail carries no rows from it — no ids, no names, no counts — while the same request from the admin token serves them; the index behind the route stays shared and full
