# Spec Delta — packaged-playback (fix-hourly-repack-churn)

## MODIFIED Requirements

### Requirement: Packaged state survives re-scan

A re-scan whose identity-bearing base (parsed + ffprobe) is unchanged SHALL
carry the item's packaged state forward unchanged — the artifact stays
playable and is not re-packaged; a re-scan whose base changed SHALL drop the
packaged state so the changed media repackages under the frontier. A re-scan
whose prior-state read FAILS — any store read error other than a genuine
no-row — SHALL NOT collapse the file into a first-scan re-identification:
the file is skipped with a soft warning and the stored document, packaged
state and every derived namespace included, survives untouched; only a
genuine no-row may start a first scan.

#### Scenario: Unchanged re-scan keeps playback, changed re-scan drops it

- **WHEN** a library is re-scanned once with an item's file untouched and once after the file's media changed
- **THEN** the untouched item keeps its packaged state with its artifact still playable, while the changed item's packaged state is dropped for repackaging

#### Scenario: A store read error skips the file instead of re-identifying

- **WHEN** a re-scan's prior-state read of a published item fails with a real store error — never a genuine no-row
- **THEN** the scan records a soft warning and skips the file, the stored document keeps its packaged state and derived namespaces, and the item is neither re-identified nor swept into a repack

### Requirement: Watch-driven packaging frontier

Packaging work SHALL be decided off the play path by a watch-driven frontier,
swept periodically and at boot per library gated on that library's
streams-enabled state (default enabled): the next episode of a serial packages
once its predecessor is watched (episodes ordered exactly as the episodes
listing orders them); a serial with no watch progress packages its first
episode while the working set below has room for it; a movie packages only
when played, never pre-warmed. Items already packaged, currently packaging,
or inside their packaging failure cooldown SHALL NOT be re-enqueued. An item
whose stored packaging state is complete but whose published build fails
integrity validation — a playlist-referenced file missing at its resolved
path, or a complete playlist omitting published segments — SHALL be treated
as not packaged: the sweep re-enqueues it for repackaging into a fresh build
directory. A background front that drains after the item's publish SHALL be
absorbed at the pack lane itself: a plain background dispatch of an item
whose stored packaging state is already complete or partial runs no second
build — the lane re-reads the published state at drain time and skips the
duplicate. The EXPLICIT repack dispatches — the integrity re-enqueue, the
lazy legacy-layout repack (that requirement), and the play-priority seam —
SHALL dispatch through the lane's repack seams that bypass this absorption,
since each enqueues a complete-state item by design; the absorption governs
the plain background seams only.

The frontier's working set — the frontier-position item of every gated,
not-fully-watched serial — SHALL be BOUNDED, because an unbounded pin set on
a large library pins more bytes than the storage budget holds and turns the
budget sweep into the churn's engine. Serials SHALL be ordered by watch
recency — the most recent playback-progress stamp among the serial's
episodes, a serial with no stamps sorting oldest, the sweep's input order
breaking ties — and the working set SHALL be the PREFIX of frontier
positions whose accumulated on-disk build bytes fit the pin cap: a locked
fraction of the existing storage budget (never a second budget knob, and
never a reason to raise the budget). A serial whose position would overflow
the cap SHALL NOT be fronted: no job is enqueued for it, it is not pinned,
and its path to a pack is play. Watching an episode stamps the recency that
orders this set, so the serial being watched is always at the front of it.

A build removed by a policy sweep SHALL NOT be silently rebuilt: an item
whose document-named build was evicted by the budget sweep or the
completion-driven demotion (that requirement) is EVICTION-SUPPRESSED until
its next real play (POST /play — plain or retry). A suppressed frontier
position SHALL emit no job, SHALL join no working set, and SHALL consume
none of the pin cap; the integrity sweep SHALL NOT re-enqueue a suppressed
item's repack (one INFO line names the suppression — the gate-refusal
pattern); a real play clears the suppression, and the item's pack then
dispatches through the play-priority seam (the async-enrichment
requirement).

#### Scenario: Watching an episode fronts the next one

- **WHEN** the frontier sweeps a serial whose episode K carries watch progress and episode K+1 is not packaged
- **THEN** episode K+1 is enqueued for packaging and no other episode of the serial is

#### Scenario: Fresh serial fronts its pilot and movies wait for play

- **WHEN** the frontier sweeps a serial with no watch progress and a movie library with untouched container-hostile items, and the working-set cap has room for the pilot
- **THEN** the serial's first episode is enqueued while no movie is enqueued until its play is requested

#### Scenario: The working set is a recency-ordered byte-capped prefix

- **WHEN** the frontier sweeps a library whose serials' positions carry on-disk builds whose accumulated bytes exceed the pin cap, the serials ordered by their most recent episode stamp with a stampless serial last
- **THEN** exactly the cap-fitting prefix of positions is pinned and enqueued for proactive packaging, the pin cap is a locked fraction of the storage budget, and the set never exceeds the cap in build bytes

#### Scenario: A serial beyond the cap is not fronted until its recency earns a pin

- **WHEN** an old never-watched serial's position falls outside the cap prefix, and later a watch on that serial stamps a recency newer than a pinned serial's
- **THEN** the position is not fronted and not pinned while it sits beyond the cap, and after the watch re-orders the prefix the serial's frontier position is pinned and its next episode enqueued — recency, never age alone, decides

#### Scenario: A budget-evicted build is not re-fronted until a real play

- **WHEN** the budget sweep evicts a document-named build, and the frontier sweeps on each of the following ticks while the item receives no play
- **THEN** the first post-eviction sweep emits no job for the item, joins it into no working set, and the integrity sweep skips its repack with one INFO line naming the suppression — and a POST /play for the item clears the suppression so the pack enqueues through the play-priority seam

#### Scenario: Streams-disabled library is skipped at the gate

- **WHEN** a library's streams-enabled state is switched off and the frontier sweeps that library
- **THEN** nothing in it is enqueued for packaging while its items keep the direct floor

#### Scenario: Broken build is re-enqueued at the sweep

- **WHEN** the sweep passes an item whose stored packaging state is complete but whose published build fails integrity validation, alongside healthy packaged items, in-flight packaging, and cooldown-gated failures
- **THEN** only the broken item is re-enqueued for packaging, and the repack publishes a fresh build directory whose playlists satisfy the complete-build contract

#### Scenario: Sweep healing repacks a corrupted build end to end

- **WHEN** the joint harness packages an episode through the real pack lane, corrupts its published complete build (a deleted tail segment file and a playlist truncated to its last window), and the integrity snapshot drives the repack judge into the real packaging enqueue
- **THEN** the descriptor answers the direct floor while the build is corrupt, and after the repack lands the fresh build directory satisfies the complete-build contract and the descriptor answers hls again

#### Scenario: A duplicate front of a published item runs no second build

- **WHEN** a background front for an item enqueues while its build is in flight or just after its publish lands, and the task drains after the lease releases with the stored packaging state complete
- **THEN** the pack lane absorbs the duplicate — the item's build dispatches exactly once and no second build directory is produced — while the explicit repack seams (the integrity re-enqueue, the lazy legacy-layout repack, the play-priority seam) still re-package the complete-state items they enqueue
