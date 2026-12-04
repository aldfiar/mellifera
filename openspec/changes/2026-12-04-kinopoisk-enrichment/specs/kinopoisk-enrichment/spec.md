# Spec Delta

## Purpose

Adds Kinopoisk (kinopoisk.dev) as a SERVER-authenticated metadata source for the tv
chain: a `kinopoisk` plugin implements the MetadataSource chain over the
core-executed fetch with a store-backed api key (secrets resolved core-side, never
shipped to the plugin), the RU-first display law's first-priority source starts
contributing titles, ratings, cast, and per-episode names, and the plugin rides the
shipped external-plugin lane (operator declaration, derived SERVER posture,
unconfigured dormancy) with zero core changes.

## ADDED Requirements

### Requirement: Document-shape match dispatch

The `kinopoisk` plugin SHALL decide applicability from the parsed document shape
alone (no media-type literal inside the plugin's decision): a document whose
identifiers carry `kinopoisk_id` SHALL re-match anchored on that id with
confidence 1.0; a film-parsed document (a title with no season and no episode
keys) SHALL apply via a title search carrying the parsed year, with movie-kind
agreement preferred at candidate selection; a series document (a title with a
season and no episode key) SHALL apply via a title search carrying the season for
disambiguation, with tv-series-kind agreement preferred at candidate selection;
an episode document (season + episode keys) SHALL NOT apply. A non-applying
document SHALL be a skipped stage, never an error.

#### Scenario: A film document applies via the title search

- **WHEN** Match receives a film-parsed document carrying a title and year, with no season or episode keys and no stored kinopoisk identifier
- **THEN** the result applies with a title-search query built from the title and year, and candidate selection prefers movie-kind agreement

#### Scenario: A series document applies via the season-carried search

- **WHEN** Match receives a series document carrying a title and a season, with no episode key and no stored kinopoisk identifier
- **THEN** the result applies with a title-search query built from the title, carrying the season for disambiguation, and candidate selection prefers tv-series-kind agreement

#### Scenario: Episode documents never match

- **WHEN** Match receives a document carrying both season and episode keys
- **THEN** the result does not apply and no query is built

#### Scenario: A stored kinopoisk id anchors the re-match

- **WHEN** Match receives a document whose identifiers carry `kinopoisk_id: 470`
- **THEN** the plugin applies anchored on that id with confidence 1.0, and the result reason records the anchor

### Requirement: SERVER API request contract

The `kinopoisk` plugin SHALL declare `required_secrets: ["api_key"]` in its
handshake capability declaration, and every request spec it builds SHALL carry
the api key only as a `redacted_ref` variable scoped `server:api_key` — the core
resolves it from the store-backed binding config before execution, and the
secret value never enters the plugin process. Every spec SHALL carry a light
`min_interval_ms` (250); the upstream is RU-native, so no language parameter is
sent. A search SHALL build
`GET {upstream}/v1.4/movie/search?query={title}&page=1&limit=10`; an anchored
match SHALL build `GET {upstream}/v1.4/movie/{kinopoisk_id}` with the season
fetch `GET {upstream}/v1.4/season?movieId={kinopoisk_id}&number={n}` as an extra
request when the query carries a season (no extra for film matches — cast rides
the detail payload). Templates SHALL use `{placeholder}` substitution only, and
the upstream base SHALL resolve from the `MELLIFERA_KINOPOISK_UPSTREAM` env seam
(default `https://api.kinopoisk.dev/v1.4`, trailing slashes trimmed). The
interactive search (SearchSpecs) SHALL build the same search request as a
single-fetch plan declaring no extras.

#### Scenario: Every spec carries the server-scoped secret ref and pacing

- **WHEN** BuildRequest (or SearchSpecs) produces any kinopoisk request spec
- **THEN** the spec's api key rides solely as a `redacted_ref` variable scoped `server:api_key` (never a literal value), `min_interval_ms` is 250, and no language parameter is present

#### Scenario: An anchored series plan carries the season extra

- **WHEN** BuildRequest runs for an id-anchored match whose query carries season n and, separately, for a title search
- **THEN** the anchored plan carries the detail primary plus the season fetch for season n as an extra spec while the search plan carries the primary only

#### Scenario: Search specs stay single-fetch

- **WHEN** SearchSpecs shapes the interactive search
- **THEN** the result carries one spec targeting the search endpoint with no extra specs

### Requirement: RU-first namespace conversion

The `kinopoisk` plugin SHALL convert the raw payload into a `sources.kinopoisk`
namespace carrying RU-first titles (`title.russian` from the RU name, `title.romaji`
from the alternate/original name), the description, the genres array, `score`
(the Kinopoisk rating), `imdb` (the IMDb rating where the payload carries it),
kind, year, episode count, poster (composed to an absolute URL where the payload
carries a relative path), and the site url; it SHALL report `resolved_ids:
{kinopoisk_id}` on the selected candidate (Merge strips it — never a namespace
field) and provenance hints (`plugin_version`, `source_url`) the core stamps
authoritatively. Candidate selection SHALL prefer year and kind agreement and
SHALL degrade deterministically without those signals. Honest absence everywhere:
a missing upstream field is absent, never empty, zero, or a placeholder.

#### Scenario: Namespace fields map RU-first

- **WHEN** Convert receives a payload carrying a RU name, an alternate name, ratings, genres, and a poster path
- **THEN** the namespace carries `title.russian` from the RU name, `title.romaji` from the alternate name, the score and imdb ratings, the genres array, and an absolute poster URL

#### Scenario: Candidate selection prefers year and kind agreement

- **WHEN** Convert picks among search candidates where one matches the query's year and tv-series kind and others do not
- **THEN** the agreeing candidate is selected deterministically, and without any agreement signal the first served candidate wins

#### Scenario: Honest absence

- **WHEN** Convert receives a payload missing a field (no imdb rating, no description, no poster)
- **THEN** that field is absent from the namespace, never an empty string, zero, or a placeholder

### Requirement: Cast from the detail payload

The `kinopoisk` plugin SHALL convert the detail payload's person entries into the
convention `cast` array of `{name, role?, photo_url?}` entries — acting-profession
entries only, the name RU-first with the EN name as fallback — and SHALL leave
`cast` absent when the payload carries no usable entries or never arrived; search
(unanchored) runs SHALL stay single-fetch namespaces without cast.

#### Scenario: Person entries convert to convention cast

- **WHEN** Convert receives a detail payload carrying acting-profession person entries with names and roles
- **THEN** the namespace carries a cast array of `{name, role}` entries with the RU-first name mapping, photo URLs only where the payload carries them

#### Scenario: Cast is absent without person entries

- **WHEN** Convert receives a payload with no person entries, or a search-run namespace
- **THEN** cast is absent, never an empty array

### Requirement: Episode titles from the season fetch

The `kinopoisk` plugin SHALL convert the season extra payload into
`ConvertResult.EpisodeTitle` entries keyed by the source's episode number, each
entry's metadata carrying BOTH convention episode fields — title (the episode
name) and description (the episode summary); an unfetched extra, an unparsable
payload, or an entry with no usable name SHALL contribute nothing; search runs
SHALL carry no contributions.

#### Scenario: Season episodes contribute titles and descriptions

- **WHEN** Convert receives the season extra payload carrying numbered episodes with names and summaries
- **THEN** each usable episode yields an EpisodeTitle entry keyed by its episode number carrying title and description

#### Scenario: Honest absence on unusable episode data

- **WHEN** the season extra is unfetched, unparsable, or carries an episode with no usable name
- **THEN** no contribution is emitted for it, and search runs carry no episode titles at all

### Requirement: Namespace-only merge and the search pair

Merge SHALL write ONLY `document.sources["kinopoisk"]` (the core validates and
stamps `_provenance`/`_view`) and SHALL strip `resolved_ids`. SearchSpecs SHALL
return the single-fetch search spec; SearchResults SHALL convert the fetched
payload into candidates in served order — `external_id` the kinopoisk id,
RU-first titles, year/kind/episodes/poster passing through only where the payload
carries them (proto3 field presence) — a valid empty list SHALL convert to zero
candidates, and a failed fetch SHALL error with the canonical upstream answer.

#### Scenario: Merge is namespace-only and strips resolved ids

- **WHEN** Merge integrates a converted kinopoisk contribution into the document
- **THEN** only `document.sources["kinopoisk"]` changes, and the reported resolved id is stripped from the stored namespace

#### Scenario: Search results map in served order

- **WHEN** SearchResults receives a fetched payload of candidates (or an empty list)
- **THEN** candidates map in served order with external_id and RU-first titles, and an empty payload converts to zero candidates without error
