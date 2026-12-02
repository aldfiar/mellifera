# Spec Delta

## MODIFIED Requirements

### Requirement: Claim endpoint with exactly one claimant

`POST /api/v1/relay/claim` SHALL be open to any authenticated principal
(admin token, device tokens, user sessions) and SHALL hand out at most one
job per call by an atomic single-statement conditional claim: the oldest
pending job, or a job whose claim lease has expired. The claim pool SHALL be
visibility-scoped by the claimant's resolved Viewer under the restricted
floor: a restricted library's enrich job is claimable ONLY by an
Admin-scope claimant (env admin, admin-role user — every other claimant's
resolved set excludes restricted libraries), and identify-search jobs
(`library_id` = 0) SHALL be Admin-scope-only — for a non-Admin claimant the
`library_id = 0` disjunct DROPS from the conjunct (the descriptor bytes
carry the query text, and device browsers run relay loops: an open 0-job
would leak restricted identify-queries during exactly the search window). A
non-Admin claimant's conjunct is `library_id IN (claimant's visible set)` —
a job from a library invisible to the claimant SHALL NOT be handed out, and
an empty set fails closed (nothing claimable). When nothing is claimable the
answer SHALL be `204`. The claim SHALL carry a lease (default
2 minutes, `MELLIFERA_RELAY_LEASE`): a second claimant finds nothing until
the lease expires, and a client posting a result against an expired or
stolen claim SHALL receive `409` and drop the work.

#### Scenario: Exactly one claimant at a time

- **WHEN** two clients (two tabs, two devices) claim concurrently while one
  pending job exists
- **THEN** exactly one receives the descriptor and the other receives `204`
  — no leader election needed, multi-tab is harmless by construction

#### Scenario: An expired lease is re-claimable

- **WHEN** a claim's lease elapses without a result and a later claim arrives
- **THEN** the expired-claim job is handed out again to the new claimant

#### Scenario: Nothing to claim

- **WHEN** a client claims while every job is claimed-and-live, done, or none
  exist
- **THEN** the answer is `204` with no body

#### Scenario: An invisible library's job is never handed out

- **WHEN** a scoped user claims while the only pending jobs are one enrich job from a library their groups do not carry and one 0-job (search)
- **THEN** the claim answers `204` — the invisible library's enrich job stays parked, leaking neither descriptor nor title, and the search job pends for an Admin-scope claimant only; neither is handed to the non-Admin claimant

#### Scenario: A restricted enrich job answers only an Admin-scope claimant

- **WHEN** a device token claims while a restricted library's enrich job pends, and then the env admin token claims
- **THEN** the device answers `204` (restricted reads as nothing-to-claim) while the admin receives the descriptor — the restricted job stays claimable by Admin-scope principals and never widens

### Requirement: Relay give-up after three rounds

A relay round is one handed-off fetch plus its ledger row. After three relay
rounds for a (row, plugin) pair the ledger SHALL record terminal `exhausted`
with the standard doubling schedule — the pair cools long, and the item
settles `ready` WITHOUT the source's namespace (honest absence). A round
counts a FAILED claim or result ONLY: the round counter reads failed rows,
so exhaustion requires a claimant that claimed and failed the pair three
times — a job that is NEVER claimed never exhausts (the prior "or results
report failure" phrasing overpromised, implying unclaimed jobs counted; the
overpromise is hereby retired). The enqueue side keeps NO round check or
dedup, so a derivation trigger under a never-claiming pool re-arms the flat
cooldown and enqueues another pending row each round — pending accumulation
until an Admin-scope executor arrives is the named residual, and an
enqueue-side round counter/dedup is SEEDED as a relay follow-up (out of
scope here). An explicit
re-enrichment or a cooldown lapse reopens the pair exactly as any other
exhausted source.

#### Scenario: Three failed relay rounds settle the item honestly

- **WHEN** three consecutive relay jobs for a pair are claimed and FAIL (each failed claim or result counted)
- **THEN** the ledger row becomes terminal `exhausted` with the standard
  doubling, the item settles `ready` without the namespace, and no further
  relay jobs are created for the pair until it reopens

#### Scenario: A never-claimed job never exhausts

- **WHEN** a restricted library's enrich job pends while only non-Admin claimants run relay loops, and derivation re-triggers repeatedly
- **THEN** the pair never reaches `exhausted` — each trigger re-arms the cooldown and enqueues another pending row (the bounded-in-practice residual), and an Admin-scope claimant draining the pool is what settles the item
