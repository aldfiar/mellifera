# client-relayed-fetch Specification

## Purpose
Client-relayed fetch: when the server cannot reach an upstream (a network-class fetch failure) but an authenticated client can, the fetch is handed to a durable relay queue that authenticated browser clients claim and execute — a transport change invisible to plugins, so enrichment and identify search work from a blocked server.

## Requirements

### Requirement: Fetch failure classification

Every failure at the enrichment fetch seam SHALL be classified into the closed
set `network | upstream | protocol | spec`: `network` — no HTTP response
arrived (DNS/host-not-found, dial refused or unreachable, TLS handshake,
context deadline); `upstream` — a response arrived (any status, including
4xx/5xx: the server demonstrably reaches the host); `protocol` — body
read/decode failures; `spec` — request validation failures (method,
substitution, unresolvable variables). Only `network` is relay-eligible; the
other classes remain ordinary chain failures. Each `_stages` fetch entry SHALL
carry the machine `class` beside the free-text error, and a fetch-failure
ledger reason SHALL carry the class token — human text stays alongside, never
instead.

#### Scenario: Network-class failure is the relay-eligible one

- **WHEN** a fetch attempt dies with DNS failure, connection refused, a TLS
  handshake error, or a context deadline — and separately when an upstream
  answers 503, when the body read breaks mid-stream, and when the request spec
  names an unsubstitutable placeholder
- **THEN** the classifications are `network`, `upstream`, `protocol`, and
  `spec` respectively, and only the `network` case is eligible for relay
  handoff

#### Scenario: Stages and ledger reasons carry the machine class

- **WHEN** a run's fetch stage fails with a classified error
- **THEN** the run's `_stages` entry records the machine `class` token beside
  the human error text, and the ledger reason written for the failure carries
  the same class token

#### Scenario: A proxy answering for a blocked host reads as upstream

- **WHEN** a transparent proxy answers 503 on behalf of a blocked host
- **THEN** the class is `upstream` and the failure never relays (accepted v1
  tradeoff — the operator sees it in the ledger reason)

### Requirement: Deferred runs hand off to the relay queue

A `network`-class failure on a run's primary spec OR any extra spec SHALL
convert the run to a new deferred outcome — neither failed nor succeeded: the
whole request plan (primary + extras, positional, the shape Convert already
consumes) SHALL be handed to the relay queue as one durable job, and the
in-memory retry loop SHALL short-circuit on a deferred run (no backoff, no
server-side retries). With the relay disabled, a network-class failure SHALL
keep today's behavior exactly (a chain failure into the normal retry and
ledger paths).

#### Scenario: A network-class primary failure defers the whole plan

- **WHEN** a source run's primary fetch fails with a `network`-class error and
  the relay is enabled
- **THEN** the run ends deferred, one relay job carries the primary and the
  extras positionally, and the retry loop runs no further attempts

#### Scenario: A network-class extra failure defers too

- **WHEN** an extra spec of an otherwise-successful plan fails with a
  `network`-class error
- **THEN** the run defers and the job carries the same plan (the extra's slot
  marked unfetched), rather than soft-failing the entry server-side

#### Scenario: Relay disabled keeps today's behavior

- **WHEN** the relay is disabled and a fetch fails with a `network`-class
  error
- **THEN** the run fails exactly as before the change — retries, ledger, and
  lifecycle untouched

### Requirement: Relay jobs are durable and server-authored

Relay jobs SHALL persist in a dedicated control table (results are not
derivable from documents) and survive a restart. A job's descriptor SHALL be
fully server-authored: the request specs after variable substitution and after
server-secret resolution — the client never sees a template or a placeholder
and cannot influence method, URL, or headers. The SSRF invariant SHALL hold by
construction: claim hands out bytes for a job id, the result endpoint accepts
bytes back keyed by the job id only, and no client input ever shapes what the
server fetches.

#### Scenario: The descriptor arrives fully substituted

- **WHEN** an authenticated client claims a job whose plugin spec carried
  variables and a server-resolved secret
- **THEN** the descriptor's method, URL, and headers are final resolved values
  with no template syntax and no placeholder, and the client cannot alter them

#### Scenario: Jobs survive a restart

- **WHEN** the core restarts with relay jobs pending
- **THEN** the jobs are still claimable and their stored results intact — no
  in-memory-only relay state exists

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

### Requirement: Result endpoint with capped, claim-guarded ingestion

`POST /api/v1/relay/{id}/result` SHALL accept a claimed job's outcome
(`done` with the response, or `failed` with an error) only when the SAME
principal's claim is still live, transitioning the job atomically. At
ingestion the server SHALL RE-CHECK the job's library against the CLAIMANT's
CURRENT Viewer — a claim minted under a principal whose visibility has since
NARROWED (a revoked grant: the claimant's viewer no longer sees the job's
library) SHALL NOT ingest: the answer is `409` and the job re-enters the
claim pool, so titles riding the plan blob never leak through a stale
see-all claim. A revoked SESSION cannot reach this endpoint at all — the
auth chain answers `401` and the job re-enters by lazy lease expiry; a
logged-in-as-restricted principal narrows the same way (409 + release).
UNBINDING a device is a WIDENING, never a narrowing — the device returns to
the legacy see-all device viewer (the accounts "Legacy principals keep
see-all" law), so a claim minted while bound still ingests after unbind. The request body SHALL be
size-capped (default 2 MiB, `MELLIFERA_RELAY_MAX_BODY`); an over-cap body is
rejected. A completed response SHALL be treated exactly like a
server-fetched body — it goes to the trusted plugin's Convert as the raw
response, and the namespace validator still constrains what lands in the
document. The consuming run's `_stages` fetch entry SHALL record
`executor: "client"` so audit shows where the fetch ran.

#### Scenario: A live claimant posts a successful result

- **WHEN** the claimant posts `{http_status, headers, body, error}` for its
  live claim
- **THEN** the job completes with the stored response, the answer is
  acknowledged, and the body flows to Convert exactly as a server-fetched
  body would — with the namespace validator still governing the document

#### Scenario: A stale or foreign result is refused

- **WHEN** a client posts a result for a job whose claim expired, or whose
  claim a different principal holds
- **THEN** the answer is `409`, nothing is ingested, and the job remains
  claimable (expired) or stays with its holder

#### Scenario: An over-cap result body is rejected

- **WHEN** a result body exceeds the configured cap
- **THEN** the request is rejected before ingestion and the job is untouched

#### Scenario: A narrowed viewer cannot ingest a stale claim

- **WHEN** a claimant whose sessions were revoked (or whose visible set no longer carries the job's library) posts a result for its still-live claim
- **THEN** the ingestion re-check refuses with `409`, the plan blob never reaches the former claimant, and the job returns to the pool for a principal that can still see it

### Requirement: Relay completion re-derives the pair

When an enrichment (`purpose: "enrich"`) job completes successfully, the
pair's ledger row SHALL clear and the library SHALL be notified so derivation
re-runs it. The re-derived run SHALL consult the relay cache first: a `done`,
unconsumed job for the same (row, plugin) whose request plan matches SHALL
feed its stored response into Convert exactly as a server fetch and be marked
consumed; a plan mismatch (the document changed mid-flight) SHALL miss the
cache and fall through to a normal server fetch — safe degradation.

#### Scenario: The stored response lands as the namespace

- **WHEN** the client's result completes the job and the notified derivation
  re-runs the pair with an unchanged plan
- **THEN** the run consumes the stored response, Convert/Merge proceed
  normally, the namespace lands, and the job is consumed — no second fetch of
  the same URL happens

#### Scenario: A plan mismatch degrades to a normal fetch

- **WHEN** the re-derived pair's rebuilt request plan differs from the done
  job's plan
- **THEN** the cache misses, the run fetches server-side as usual, and the
  stale job is not consumed into the document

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

### Requirement: Credential redaction on relayed fetches

A relayed descriptor necessarily carries the resolved server secret in its URL
(accepted, narrowed exposure: descriptors go only to authenticated
principals). Everywhere else the key-bearing URL SHALL be redacted: logs,
`_stages` error text, and ledger reasons SHALL carry no fetch URL verbatim
when it embeds a credential.

#### Scenario: The ledger reason never carries the keyed URL

- **WHEN** a relayed pair's handoff and its later exhaustion write ledger rows
- **THEN** the reasons carry the class token and redacted URL forms — the
  resolved secret is not readable from the ledger, the stages, or the logs

### Requirement: Search rides the relay

An identify-search fetch that fails with a `network`-class error SHALL enqueue
a relay job with `purpose: "search"` (no ledger row — a search has no
(row, plugin) pair). The admin search endpoint SHALL hold the request and poll
the job (≤60 s budget) before answering: a completed job feeds its stored
response to the source's result conversion; a failed, expired, or
budget-exceeded job answers the upstream error the endpoint answers today. The
identify picker thereby works from a blocked server while the SPA's relay loop
executes the job concurrently.

#### Scenario: Identify search completes over the relay

- **WHEN** the server's search fetch fails with a `network`-class error, the
  search job is enqueued, and a client executes it within the budget
- **THEN** the held search request answers with the candidates converted from
  the stored response

#### Scenario: An unclaimed search job times out to the upstream error

- **WHEN** no client claims or completes the search job within the 60 s
  budget
- **THEN** the held request answers the same upstream error as a failed
  server-side search does today, with retry disabled

### Requirement: Relay configuration with safe fallback

The relay knobs — the claim lease (`MELLIFERA_RELAY_LEASE`, default 2
minutes) and the result body cap (`MELLIFERA_RELAY_MAX_BODY`, default 2 MiB)
— SHALL be env-overridable. A missing, empty, or malformed value SHALL fall
back to the default and log a warning; startup SHALL NOT abort on a relay
knob.

#### Scenario: Malformed relay knob falls back

- **WHEN** a `MELLIFERA_RELAY_*` env var is set to a malformed value at
  startup
- **THEN** the default is used, a warning is logged, and the relay starts
  normally

### Requirement: No-relay bindings never enqueue relay jobs

All three relay enqueue seams SHALL honor the no-relay source trait
(async-enrichment's declaration). The enrichment handoff seam SHALL refuse a
trait-carrying source's plan outright — the run falls through to the plain
fetch-failure path with no relay row and no deferral state. The
consult-before-fetch seam SHALL exclude trait-carrying sources — a
trait-carrying run always fetches server-side and never consumes a stored
job. The search seam SHALL NOT enqueue a search job for a trait-carrying
plugin — a network-class search failure on such a plugin answers the upstream
error immediately, with no held request and no search job. Together: no
fully-substituted descriptor of a trait-carrying binding ever reaches
`relay_jobs` or any claimant. Sources without the trait SHALL behave
byte-identically to today at every seam.

#### Scenario: Handoff refuses a trait-carrying plan

- **WHEN** a trait-carrying source's request plan reaches the enrichment
  handoff seam after a network-class failure
- **THEN** the seam refuses the handoff, the run takes the plain fetch-failure
  path, and `relay_jobs` gains no row for the pair

#### Scenario: Consult excludes trait-carrying sources

- **WHEN** a trait-carrying source's run reaches the consult-before-fetch
  point
- **THEN** no consult is attempted for the pair, the run fetches server-side,
  and any stored job for the pair stays unconsumed

#### Scenario: Search never enqueues for a trait-carrying plugin

- **WHEN** an identify-search fetch against a trait-carrying plugin fails with
  a network-class error
- **THEN** no search job is enqueued, no request is held, and the search
  endpoint answers the upstream error exactly as a non-relayed failure does
  today

#### Scenario: Sources without the trait are byte-identical

- **WHEN** any source whose binding does not carry the trait enriches,
  consults, or searches under relay-enabled conditions
- **THEN** all three seams behave exactly as before the change
