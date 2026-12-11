# media-data-convention Specification

## Purpose
The unified media-data field convention: every metadata_source plugin writes
the same human-readable field names into its own `sources.<plugin_id>`
namespace, convention groups merge whole by the module's gate-resolved chain
priority (never stitched across sources), and an absent field means an absent
UI block — never fabricated data. This is the contract every current and
future source (shikimori, TMDB, Kinopoisk, TVDB…) obeys so the UI reads
fields, never sources, and any new source connects with zero UI edits.

## Requirements

### Requirement: Unified media-data field convention
Every metadata_source plugin SHALL write its human-readable media data into
its own `sources.<plugin_id>` namespace using the convention field names,
identical across sources. Series/film documents SHALL use: `title` (object
carrying optional `romaji` and `russian`), `description`, `genres` (array),
`score`, `kind`, `status`, `episodes`, `aired_on`, `poster`, `url`, and
`studio` (a string naming the producing studio, label, or publisher — a fact
key like the others, present only when the upstream provides it). Episode
documents SHALL use `title` (the episode's own name) and `description` (the
episode's own summary) — the episode's own data only; show-level metadata
stays on the series document (the serial-library rule is unchanged). Every
source that provides people data SHALL use `cast` — an array of entries each
carrying `name` (string, required), optional `role` (free text), and optional
`photo_url` — one entry per displayed person-or-character row: a
character-led source puts the character in `name` and its voice actor in
`role`; an actor-led source puts the actor in `name` and the character in
`role`. A field the upstream does not provide SHALL be absent from the
namespace — never an empty string, zero, or placeholder.

#### Scenario: A conforming namespace carries the convention fields

- **WHEN** the shikimori plugin converts an anime payload into its namespace
- **THEN** the namespace carries title (romaji and russian), description,
genres, score, kind, status, episodes, aired_on, poster, and url under
sources.shikimori, and an upstream value that is missing leaves its field
absent rather than empty

#### Scenario: cast entries carry name with optional role and portrait

- **WHEN** the roles payload pairs characters with their voice actors
- **THEN** the namespace cast array carries one entry per character — name
the character, role the free-text voice actor credit, photo_url the character
portrait — and a character with no voice actor carries name alone

#### Scenario: An episode document's own fields surface as the episode block

- **WHEN** an episode document carries sources.<plugin_id> title or
description and the element is served
- **THEN** the served element exposes them as the episode block taken whole
from that namespace, and an episode document carrying neither serves no
episode block

### Requirement: Group-integrity merge by chain priority
Convention groups — the synopsis group (a `description` with its `genres`,
`score`, `kind`, `status`, `episodes`, `aired_on`, and `studio` facts), the
cast group (`cast`), the episode group (`title` with `description` on an
episode document), and the facts group — SHALL resolve WHOLE from the FIRST
effectively-enabled source in the module's gate-resolved chain whose
namespace carries the group; consumers SHALL never combine members of one
group from different sources. The facts group's carrier test is ANY fact key
(`genres`, `score`, `kind`, `status`, `episodes`, `aired_on`, `studio`): it
resolves WHOLE from the first effectively-enabled namespace carrying at
least one fact key, independent of `description` — a namespace carrying
facts but no description wins the facts group, its members are exactly that
namespace's fact keys (an honest partial), and `description` plays no role
in the facts carrier test. The facts group serves as the additive `facts`
member of the served metadata block, naming its winning namespace; a
document whose facts winner is also the synopsis winner serves the same
fact values under both members. The library surfaces SHALL carry the
gate-resolved chain as an additive `source_chain` list (`{id, enabled}`
pairs in chain order, the same priority machine as title_sources) so
resolution order is served data, never document key order. A group its
winning namespace carries only partially SHALL serve with just the members
that namespace has.

#### Scenario: The first chain source carrying the group wins whole

- **WHEN** two effectively-enabled namespaces both carry a description and
the chain orders the first before the second
- **THEN** the served synopsis group is the first namespace's description
with ITS facts riding along, and no member of the second namespace appears
in the served group

#### Scenario: The served chain is the gate-resolved order

- **WHEN** the library surfaces answer for a library whose module binds its
sources in a known order with one source gate-muted
- **THEN** the presentation's source_chain lists every bound source in chain
order and the muted one carries enabled false

#### Scenario: A gate-disabled source never wins a group

- **WHEN** the chain's first source is gate-disabled and a later
effectively-enabled namespace carries the group
- **THEN** the later enabled namespace wins the group

#### Scenario: A group serves with only the members its winner carries

- **WHEN** the winning synopsis namespace carries a description but no
genres while a later namespace in the chain carries genres
- **THEN** the served synopsis group carries no genres rather than the later
namespace's

#### Scenario: A facts-only namespace resolves the facts group

- **WHEN** an element's document carries no description in any
effectively-enabled namespace, and its first effectively-enabled namespace
carries studio and aired_on
- **THEN** the served metadata block carries a facts member holding exactly
that namespace's studio and aired_on and naming it as the winner — and no
about block (facts alone never claim the synopsis group)

#### Scenario: The first fact-carrying namespace wins the facts group whole

- **WHEN** two effectively-enabled namespaces both carry fact keys — the
first carrying only studio, a later one carrying genres and aired_on — and
the chain orders the first before the second
- **THEN** the served facts member carries only the first namespace's
studio, never the later namespace's genres or aired_on

#### Scenario: The serial facts winner coincides with the synopsis winner

- **WHEN** a serial document's earlier namespaces carry identity fields
without any fact key and a later namespace carries both a description and
the fact keys
- **THEN** the served facts member's values equal the about block's fact
values byte-for-byte, and the serial's served surfaces change only by the
additive facts member

### Requirement: Honest absence
When no effectively-enabled source namespace carries a convention group, the
served element SHALL omit that group entirely — the served metadata block
carries no empty about object, no empty cast array, no empty episode object,
and no empty facts object. A namespace carrying no fact key claims nothing:
it is skipped for the facts group, never materializes an empty facts member.
Provenance for served convention fields SHALL stay readable from the stored
document's existing per-field `_provenance` (no new provenance machine); the
served block names the winning namespace so the footer's who-wrote-what stays
traceable.

#### Scenario: No carrier means no block

- **WHEN** an element's document carries no description, cast, or episode
fields in any effectively-enabled namespace
- **THEN** the served element carries none of the about, cast, or episode
blocks

#### Scenario: No fact carrier means no facts member

- **WHEN** an element's document carries no fact key in any
effectively-enabled namespace (identity fields only)
- **THEN** the served metadata block carries no facts member

### Requirement: Consumers resolve convention groups through the served projection
The SPA's convention-group consumers SHALL read the served metadata blocks
instead of walking `sources` namespaces client-side: the About panel renders
the served about block — an episode renders its series', any other element
its own — and the client-side group-walk derivation retires from those
surfaces.

#### Scenario: The About panel consumes the served projection

- **WHEN** the element page and the collection page render their About
panels
- **THEN** both consume the served about block and the client-side
description-walking derivation no longer exists in the component

<!-- wf:probe id=aa0a7a63c5580d45 -->
```bash
set -e
grep -q "about" web/src/components/metadata/Synopsis.tsx
if grep -qE "sourcesOf|synopsisOf" web/src/components/metadata/Synopsis.tsx; then exit 1; fi
```
<!-- /wf:probe -->

### Requirement: The convention holds across the pipeline
End to end — a source run through the core onto a stored document, served
back through the element surfaces — the served blocks SHALL match the stored
namespaces: a conforming run's synopsis and cast surface as about and cast
naming the winning source, an episode fixture's fields surface as the
episode block, and an element with no carriers serves none.

#### Scenario: The joint enrich-to-serve path carries the convention

- **WHEN** a series enriches through the conforming source against a stub
upstream and the stored document, plus an episode fixture document, are
served through the element surfaces
- **THEN** the series serves its about and cast blocks naming the source,
the episode serves its episode block, and an element document with no
convention carriers serves none of them

<!-- wf:probe id=fb9511dbf7bcf5e2 -->
```bash
set -e
go test ./internal/itest -run TestQAMediaDataJoint
```
<!-- /wf:probe -->

### Requirement: Cast entries usable to facet consumers
Facet-side consumers extracting cast names for counts and filters SHALL
count only cast entries that are objects carrying a non-empty string `name` —
an entry that is not an object, or carries no usable `name`, floors to
absent for that entry alone: the count never errors, never fabricates a
value, and the remaining conforming entries count untouched. The served cast
block itself stays verbatim (the usable-value test is the consumer's, never a
rewrite of the served data).

#### Scenario: Non-conforming cast entries floor to absent

- **WHEN** a namespace's cast array carries an object entry naming a person,
a bare-string entry, and an object entry without a name
- **THEN** facet counting serves one value — the named person — and floors
the other two entries without erroring the count or fabricating values, and
the served cast block still carries all three entries verbatim
