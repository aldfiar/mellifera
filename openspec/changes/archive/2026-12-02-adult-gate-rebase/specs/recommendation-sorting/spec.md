# Spec Delta

## MODIFIED Requirements

### Requirement: Served ordering on collections and continue surfaces

`GET /api/v1/series?library=N` and the library item listing SHALL default to
recommendation order — score descending, ties by served display name then
id — with `sort=path` restoring today's path order; every watched entry
SHALL sort after every unwatched entry (each partition keeps the score-desc
→ name → id order), so a completed element never outranks an unstarted one
through tag affinity. `GET /api/v1/progress` SHALL withdraw rows whose item
is ledgered watched BY THE CALLING VIEWER by default and restore them under
`?include=watched` (unknown values are a 400, the strict-parse precedent);
served rows SHALL carry an additive `rec_score` per row and order score
descending then `updated_at` descending, with `sort=recent` restoring pure
recency. Series, item, and progress DTOs SHALL carry `rec_score,omitempty`
so the ordering is observable, and item/series/progress DTOs SHALL carry
`watched,omitempty` (true-only) derived read-time from the CALLER's ledger —
the served element state the UI renders, never a client derivation. All
ledger consumption on serving paths SHALL be viewer-scoped AND
visibility-conjunct — rows for libraries outside the caller's visible set
SHALL NOT leak existence through badges, watched flags, or the continue
rail. The caller's visible set excludes restricted libraries for every
non-admin principal (the floor), so the scored surfaces compose it by
construction; rec-score TAG WEIGHTS stay learned GLOBALLY (System scope),
so a restricted library's viewing may nudge the ORDER of visible items
while never surfacing restricted content. The per-series episode table SHALL keep its narrative order, and image
libraries SHALL keep path order regardless of any computed score — a
library served by a photo-scanner module SHALL always serve path order,
whatever the score model computes (the carve-out holds by mechanism, not by
tie-break accident), and recommendation ordering applies to collection
grids, the continue rail, and next up only.

#### Scenario: A started serial with a new episode tops the grid

- **WHEN** a serial library holds an unstarted back-catalog and one series
  the operator watches gained an episode this week
- **THEN** the served series order places the started series above every
  unstarted one and `sort=path` restores the alphabetical order

#### Scenario: The continue rail withdraws watched rows

- **WHEN** an item ledgered watched still holds its positive progress row
  and the continue rail fetches the default listing
- **THEN** the row is absent from the served rail, `?include=watched`
  restores it (carrying `watched: true`), and an in-progress row never
  moves

#### Scenario: Watched entries sink below unstarted ones on the grid

- **WHEN** a watched episode carries heavy accumulated tag affinity and an
  unstarted sibling carries none
- **THEN** the served grid order places the unstarted entry above the
  watched one, and the watched entries keep their scored order among
  themselves

#### Scenario: The continue rail serves scored order

- **WHEN** the continue rail fetches progress rows for a mid-episode series
  with weighted tags and a barely-started film with none
- **THEN** the served order places the series' row first by rec_score and
  the tie case falls back to recency

#### Scenario: Photo libraries keep path order regardless of score

- **WHEN** a photo-scanner-module library is listed under the scored
  default, whatever scores its items carry
- **THEN** the served order is path order — no computed score, tie-break,
  or default sort ever reorders a photo library's grid

#### Scenario: Revoked grants never leak through the rail

- **WHEN** a user's ledger holds rows in a library their groups no longer carry and they fetch the continue rail
- **THEN** those rows are absent — visibility-conjunct reads keep the revoked library's rows out of the served page, the watched stamps, and the next-up derivation alike

#### Scenario: A restricted library's rows never surface through scored surfaces

- **WHEN** a non-admin viewer's ledger holds rows inside a restricted library and fetches the continue rail, the library grids, and next up
- **THEN** no restricted row, badge, or watched stamp surfaces — the visible-set filter precedes scoring and paging — while the GLOBAL tag weights may still nudge the order of the visible items (the order-only residual, never content)
