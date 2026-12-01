# Spec Delta

## MODIFIED Requirements

### Requirement: Item display name composition

Every API response serving items SHALL carry an always-present `display_name`
string on each item DTO, composed at read time per request — never persisted,
with no invalidation step. The precedence SHALL be exactly: the item's stored
`title_override`; else the composed element name — the item's episode facts
joined to the series its `parsed.series_relative_path` resolves in the same
library, rendered through the active element template (the module default, or
the library's naming option when set); else the first non-empty title fact
walking the module's `display.title_source_priority` over the item's OWN
document namespaces under the same effective-enabled, string/object, and
language-preference rules as the series composition (a film whose document
carries a movie-kind source namespace is named by this leg); else the item
document's `_view.title.value` verbatim; else the last segment of the item's
relative path — the file's own name, the same last-resort leg the series
chain floors to (real data, never a fabricated name); else `""` (the SPA
renders its existing em-dash placeholder for the empty string — reachable
now only by an item with no relative path). A series row whose status is
`deleted` SHALL be skipped; a missing match SHALL fall through the chain —
the composition MUST NOT fabricate a name. Cyrillic and any non-ASCII text
SHALL pass through the whole chain verbatim — no normalization, no
transliteration, anywhere.

#### Scenario: Item display names follow the precedence chain

- **WHEN** one episode carries a stored title_override, a sibling episode of the same series carries season 2 and episode 6 facts with the series titled "Секретные материалы" under the default template, and a third item carries neither facts nor any `_view.title`, its relative path ending in `album.mp4`
- **THEN** the three served display_names are the override, the composed `Секретные материалы · S02E06` (Cyrillic verbatim, two-digit zero-padding), and `album.mp4` respectively

#### Scenario: Unresolved or deleted series floor instead of fabricating

- **WHEN** an episode carries season and episode facts but its `parsed.series_relative_path` matches no series row of its library, and a second episode's path matches only a series row whose status is `deleted`
- **THEN** both served display_names fall through to the plugin-title walk and then `_view.title.value` when present, else the file's own name when the relative path carries one, else `""` — no series title is invented and no deleted row is joined

#### Scenario: Every served item and series carries display_name

- **WHEN** the item list, item detail, series list, and series detail endpoints answer for a library whose items carry no overrides, no facts, and no `_view.title`
- **THEN** every item and series DTO still carries `display_name` on the wire (the item's own file name when its relative path carries one, `""` only for a pathless item — never an absent field), progress and home-flow DTOs stay untouched, and the library DTO always carries both naming fields (empty string = module default)

#### Scenario: A film floors to its plugin title

- **WHEN** a film-parsed item carries a `sources.shikimori.title` object from a movie-kind match, no episode facts, and no override
- **THEN** the served display_name is the language-picked shikimori title — the walk leg, ahead of the `_view.title` floor

#### Scenario: A number-typed view title still passes through

- **WHEN** an item with no override, no composition, and no enabled-source namespace carries `_view.title.value` as a JSON number
- **THEN** the served display_name is the number's literal bytes — the floor leg is unchanged by the new walk

#### Scenario: An unparseable item floors to its file's own name

- **WHEN** an item document parses to no episode facts, no enabled-source title, and no `_view.title`, and its relative path is `vr/japan/urvrsp00412-2.mp4`, and a second item carries the identical document with an empty relative path
- **THEN** the first item's served display_name is `urvrsp00412-2.mp4` verbatim (Cyrillic and any non-ASCII pass through; the same name on every read) and the second still floors to `""`
