# Spec Delta

## MODIFIED Requirements

### Requirement: Playback classification

The system SHALL classify each item for playback from the ffprobe facts
already stored in its document — never from client input — into exactly one
of: `direct` (browser-decodable codec in a browser-acceptable container —
serve the original), `pack` (browser-decodable codec in a hostile container —
packaging permitted), `opt_in` (codec many targets cannot decode — packable
only while the opt-in codec knob is enabled, default disabled), and
`direct_only` (no browser can decode the stream and remuxing cannot change
that — never packaged). While the opt-in knob is disabled an `opt_in` item
SHALL behave as `direct_only`: direct floor only, never packaged. The stored
classification never reads the `caps` parameter — client input never enters
the stored class. The capability-triggered ratchet (the Remux-only pack lane
requirement's serve-and-ratchet arm) is the one packaging path the opt-in
knob does not govern: while the transcode knob is enabled, a playback request
whose declared caps lack HEVC for an item whose pack codecs contain HEVC
SHALL enqueue the transcode build even though the item classifies `opt_in`
and the opt-in codec knob is disabled; with the transcode knob disabled the
item behaves exactly as shipped.

#### Scenario: Codec-fine container-hostile item classifies for packaging

- **WHEN** an item's stored ffprobe facts carry an h264 video stream and AAC audio inside an MKV container
- **THEN** the item classifies `pack` and packaging is permitted for it

<!-- wf:probe id=6c39c5af9b9e07fb -->
```bash
set -e
go test ./internal/stream -run TestClassification
```
<!-- /wf:probe -->

#### Scenario: Opt-in codecs stay unpackaged while the knob is off

- **WHEN** an item carries an HEVC video stream with the opt-in codec knob at its default (off), and separately an item carries a >8-bit h264 video stream regardless of the knob
- **THEN** neither item is ever packaged — the HEVC item behaves as direct_only while the knob is off and the high-10 item is direct_only unconditionally — and both keep the direct floor

<!-- wf:probe id=5bc2a17243374141 -->
```bash
set -e
go test ./internal/stream -run TestClassification
```
<!-- /wf:probe -->

#### Scenario: The ratchet packages an opt-in item the opt-in knob refuses

- **WHEN** an HEVC-video MKV item is played by a client whose declared caps lack HEVC while the transcode knob is enabled and the opt-in codec knob is off — and again with the transcode knob disabled
- **THEN** the enabled knob enqueues the item's transcode build (the ratchet arm) while the stored classification stays `opt_in`, and the disabled knob enqueues nothing — exactly the shipped behavior

### Requirement: Remux-only pack lane

Packaged output SHALL be produced by remuxing only — stream copy, no decode
and no encode, ever — except for the serve-and-ratchet arm's transcode build:
while `MELLIFERA_STREAM_TRANSCODE` is enabled, a packaging job whose payload
law selects transcode (the triggering playback request declared caps, the
item's pack codecs contain HEVC judged from the recorded codecs or the
stored facts' composition, and the declared caps lack HEVC) SHALL re-encode
the video stream to H.264 (8-bit 4:2:0, constant quality, fast preset) and
stream-copy each audio track that is AAC or MP3, encoding every other audio
track to AAC. Every other job — every caps-absent request's enqueue, every
frontier enqueue, every integrity-sweep repack, and the whole lane while the
transcode knob is disabled — SHALL stream-copy every stream with no encode
anywhere: the frontier and the sweep never encode. The payload decision is
made from the triggering request's caps and carried to the lane with the job;
the stored classification never reads the caps. The ratchet is one-way: the
H.264 build replaces the item's pack (one pack per item stands) and the
superseded remux is not retained for capable screens — the ordinary retention
law governs it, and the operator retry/repack seams stay the manual escape.
Both build modes land in the same fMP4-HLS layout carrying one video stream
and the audio tracks; subtitle and data streams SHALL be dropped. Artifacts
SHALL be published atomically into the server's own data space (written
aside, then moved into place), and each packaging run SHALL publish under a
fresh build directory so a repack never collides with a build still in
flight. Publishing a fresh build for an item SHALL NOT delete any of the
item's previous build directories at publish time: the document write that
names the new build makes it the item's one CURRENT build, and every
superseded build directory SHALL remain in place at its own path and keep
serving through the media surface for a retention grace window (10 minutes,
locked — repo precedent: locked defaults, no env knob by design), so a live
session holding the superseded build's playlist and segment URLs keeps
playing through a re-heal. Reclamation is the periodic sweep's decision,
never a publish side effect: the sweep SHALL reclaim a build directory
exactly when it is neither the document-named build nor `.tmp-*` staging,
and its age is past the grace measured on the directory itself AND — when
the item's row exists — on the document's last write, so an in-flight pack
(a fresh, growing directory under a document that does not yet name it) and
a just-superseded build (a fresh document write over an old directory) are
both safe for the full window; an item whose row is gone has no document
anchor and is judged on the directory age alone. Reclamation SHALL reuse
the budget sweep's move-aside-then-delete vocabulary and is best-effort (a
failed reclaim logs a warning and is retried by a later tick — it never
fails anything). The move-aside step exists for the client mid-fetch (an
atomic rename hides the deletion from a live session holding the tree's
segment URLs) and applies to a directory NOT already carrying the
`.trash` suffix: a directory that already carries the suffix — stranded
trash, whether crash hygiene or an earlier pass's removal-failure leftover —
SHALL be deleted on sight, never renamed again, so a failed reclaim retries
the SAME directory under the SAME name on a later tick and a `.trash`
suffix never grows beyond the stranded one; a stranded stale trash
directory is reclaimed like any other stale directory the moment its
removal can succeed, whatever its suffix depth. The retention SHALL never
touch `.tmp-*` staging whose directory is still fresh (a live pack's
staging grows and is never reclaimed; stalled staging past the grace is),
another item's artifacts, or the document-named build itself — for any
packaging state, including `failed` and after a budget unpublish. Budget
pressure may reclaim retained superseded builds before their grace passes
(Budget-capped artifacts owns that precedence). A client holding a
superseded build's playlist URL keeps serving through the grace window and
recovers by refetching the playback descriptor, which answers the new
build. Playlists SHALL be byte-identical for a given published build.

#### Scenario: Remux drops subtitles without decoding

- **WHEN** an MKV carrying h264 video, AAC audio, and PGS subtitles is packaged
- **THEN** the produced playlist and segments are fMP4-HLS carrying video and audio only — no subtitle or data tracks — and the packaging invocation copies streams without decoding or encoding

<!-- wf:probe id=f9e6ec5d9a440008 -->
```bash
set -e
command -v ffmpeg >/dev/null || { echo "ffmpeg is required to verify the pack lane"; exit 1; }
go test ./internal/stream -run TestPackLane
```
<!-- /wf:probe -->

#### Scenario: Repack never collides with a cached playlist

- **WHEN** an already-packaged item is packaged again while a client still holds the previously served playlist URL
- **THEN** the new build publishes at a different location (never into the previous build's directory) and, once the item's document names it, the previous build directory remains on disk and its playlist URL keeps answering through the retention grace while a descriptor refetch answers the new build

#### Scenario: A live session survives the re-heal that supersedes its build

- **WHEN** a play arms the lazy re-heal on an item with a complete pack and the session's next loader requests under the superseded nonce land after the fresh build publishes
- **THEN** the superseded nonce directory still exists and its playlist still answers 200 through the media surface with the session's token — publish never deletes a build a session may be reading

#### Scenario: Publish eviction spares staging and other items

- **WHEN** a publish lands while an in-flight build's `.tmp-*` staging directory and another item's build directory exist on disk
- **THEN** nothing is deleted at publish — the staging directory, the other item's artifacts, the freshly published build, and the superseded build all remain, and only the sweep past the grace may reclaim the superseded one

#### Scenario: The sweep reclaims superseded builds after the grace

- **WHEN** a build directory is neither the document-named build nor in-use staging and its age is past the grace on the directory and on the document's last write
- **THEN** the periodic sweep moves it aside and deletes it with the existing eviction vocabulary, the document-named build and fresh staging remain, and a failed reclaim only logs and waits for a later tick

#### Scenario: Stranded trash never gains a suffix across passes

- **WHEN** a stale directory already carrying the `.trash` suffix sits under an item's artifact directory and its removal fails (a subtree the sweep cannot unlink), and the sweep passes it again and again
- **THEN** every pass logs the removal warning and leaves the directory under its existing name — no pass renames it aside, no `.trash.trash` name ever appears, and a later pass whose removal succeeds reclaims it outright

#### Scenario: Deeper stranded suffixes are reclaimed on sight

- **WHEN** the sweep passes a stale directory whose name already carries grown `.trash` suffixes (any depth) and its removal can succeed
- **THEN** the directory is deleted outright that pass — no rename-aside, no deeper name, and no trash-bearing residue remains under the item's artifact directory

#### Scenario: The transcode build re-encodes video and copies MSE-safe audio

- **WHEN** an HEVC-video MKV carrying AAC audio is packaged by a ratchet-triggered job (a hevc-lacking client's request under the enabled transcode knob)
- **THEN** the published build's video stream is H.264 (8-bit 4:2:0) and its AAC track is stream-copied, the build lands in the same fMP4-HLS layout with a composed master carrying the build's CODECS, and the item's one pack is now the H.264 build — the superseded remux follows the ordinary retention law

#### Scenario: Non-universal audio encodes to AAC in a transcode build

- **WHEN** a source whose audio track is AC-3 is packaged by a transcode-mode job
- **THEN** the published build's audio track is AAC — encoded, not copied

#### Scenario: Caps-absent requests, the frontier, and the sweep never encode

- **WHEN** any item is packaged from a caps-absent request's enqueue, from a frontier enqueue, or from an integrity-sweep repack — whatever the transcode knob's position — and the whole lane runs with the transcode knob disabled
- **THEN** every such packaging invocation stream-copies every stream and encodes nothing, byte-identical to the lane's behavior before this capability existed

### Requirement: Opt-in gate on the pack lane

The opt-in codec knob SHALL be honored on EVERY pack seam as the judge of
REMUX packability, judged by one source of truth — the same judge the
descriptor's honesty projection uses — so the descriptor's
`codec_not_opted_in` promise and the packer's refusal always carry the same
token. The serve-and-ratchet arm is gated by the transcode knob and the
payload law instead of the opt-in codec knob: a ratchet-triggered enqueue
(the triggering request declared caps lacking HEVC for an item whose pack
codecs contain HEVC) SHALL proceed without the opt-in codec knob, and the
build executor SHALL re-judge a transcode-mode job against the transcode
knob (a knob flipped between enqueue and build refuses exactly as before —
the persisted `failed` state with the policy reason, no ledger row). A
`POST /items/{id}/play` `retry` request for a failed run whose item the gate
refuses SHALL answer 400 with the gate's token (`codec_not_opted_in`, or
`codec_unsupported` for codecs no remux can serve) instead of re-enqueueing;
a capable or knob-enabled item retries exactly as before. The integrity
repack sweep SHALL skip a gate-refused item with one INFO refusal log line
and SHALL NOT enqueue it and SHALL NOT write a packaging-failure ledger row.
The build executor SHALL refuse a gate-closed remux job (the knob flipped
between enqueue and build) by recording the persisted packaging state
`failed` with the policy reason — WITHOUT a `pack_failed` ledger row, so a
knob setting never charges the flat 30-day cooldown — and enabling the knob
SHALL heal the item through the ordinary frontier with no manual step. The
refusal vocabulary is unchanged; every knob-off, caps-absent answer is
byte-identical to shipped.

#### Scenario: Retry refused by the gate answers the descriptor's own token

- **WHEN** the play verb's retry is requested for an item with a failed packaging run whose codecs the gate refuses while the opt-in knob is off, and again after the knob is enabled
- **THEN** the first retry answers 400 carrying `codec_not_opted_in` and enqueues nothing, and the second retry re-enqueues the failed run and answers 202

#### Scenario: Repack sweep refuses without enqueue or ledger row

- **WHEN** the integrity sweep passes a gate-refused item whose stored packaging state is complete but whose published build fails validation
- **THEN** the sweep logs one INFO refusal line naming the gate token, enqueues nothing, and writes no packaging-failure ledger row

#### Scenario: Build-time refusal fails without poisoning the ledger

- **WHEN** a remux packaging job enqueued while the opt-in codec knob was enabled reaches the build executor after the knob was disabled
- **THEN** the run records the persisted state `failed` with the policy reason, writes no `pack_failed` ledger row, and — the knob enabled again — the frontier re-enqueues the item with no manual step

#### Scenario: Descriptor and packer refuse with the same token

- **WHEN** an opt-in item is judged while the knob is off — by the descriptor's honesty projection, by the play verb's retry, and by the repack sweep
- **THEN** all three carry the same refusal token `codec_not_opted_in`, judged from one shared predicate over the item's stored ffprobe facts

#### Scenario: The ratchet enqueue rides the transcode knob, not the opt-in gate

- **WHEN** a hevc-lacking client's request ratchets an opt_in HEVC item while the opt-in codec knob is off and the transcode knob is on — and the transcode knob is flipped off between the enqueue and the build
- **THEN** the enqueue proceeds with the transcode payload despite the closed opt-in gate, and the build executor re-judging against the transcode knob records the persisted `failed` state with the policy reason, no ledger row — the knob re-enabled, the next ratchet-triggering request re-enqueues with no manual step

#### Scenario: Knob-off ratchet refuses exactly as shipped

- **WHEN** the transcode knob is disabled and a hevc-lacking client plays an opt_in HEVC item the opt-in gate refuses
- **THEN** every seam refuses with the shipped vocabulary and enqueues nothing — byte-identical to the behavior before this capability existed

### Requirement: Playback descriptor and verb split

`GET /api/v1/items/{id}/playback` in the browse role group SHALL be the
read-only playback descriptor — current mode (`direct` or `hls`), packaging
state, sections, and the play URL — and SHALL answer 404 for an unknown item;
it SHALL never mutate packaging state. `POST /api/v1/items/{id}/play` in the
browse role group SHALL be the only playback mutation: a `retry` request
SHALL re-enqueue a failed packaging run unless the pack gate refuses the
item (answering 400 with the gate's token — the "Opt-in gate on the pack
lane" requirement), and `from_seconds` SHALL be accepted and reserved (no-op)
in v1; `retry` on an item with no failed packaging run SHALL answer 400, and
an unknown item SHALL answer 404. Both verbs SHALL accept the additive
`caps` query parameter — a comma-separated list of capability tokens from
the closed vocabulary (containers, video codecs, audio codecs, and the
TV-only resolution/profile limits); unknown tokens SHALL be ignored, and the
parameter's absence SHALL mean no declaration. The server SHALL treat the
declaration as stateless per-request fact: no capability state is stored,
no User-Agent is consulted, and a declaration endorses the client's tokens
verbatim (declaration-not-proof — an over-declaring client fails on its own
error surface). The descriptor SHALL trust a stored complete build only as
far as it verifies: when the item's published build fails integrity
validation — a playlist-referenced file missing at its resolved path, or a
complete playlist omitting published segments — the descriptor SHALL answer
the direct floor (mode `direct`, the original's play URL) rather than hand
the player an unplayable playlist URL; the check is read-only and never
writes packaging state.

The descriptor SHALL be honest about a direct floor the requesting client
cannot decode, judged from stored facts only (the ffprobe container fact —
never a re-probe, never client input) against the request's declared caps.
With no declaration the judgment is exactly as shipped, byte-identical:
when the floor's source container is not `<video>`-native (mp4/webm;
everything else, Matroska included, is not), the state SHALL carry one of
two descriptor-only values instead of the bare packaging state — `preparing`
when a pack can land for the item (its classification permits packaging now:
`pack`, or `opt_in` while the opt-in codec knob is enabled) and nothing is
published yet, `unsupported` when packaging cannot help (`direct_only`, or
`opt_in` with the knob off). Both values SHALL ride an additive
`state_reason` field naming why the floor is not `<video>`-playable —
`non_native_container`, `codec_not_opted_in`, or `codec_unsupported` — while
the descriptor keeps answering the direct floor's play URL: every item keeps
the direct floor and its address, and the state disclaims its playability
(the byte-serving gate is unchanged). A `failed` state keeps its value and
its retry affordance, and MAY carry `state_reason` when the floor itself is
not `<video>`-native. A `<video>`-native floor keeps today's descriptor
exactly: state as persisted (`none`/`failed`), no `state_reason`. With a
declaration the same judgment goes client-relative and can only UPGRADE the
answer, never downgrade it: a floor the declared caps fully cover (the
container is native or declared, every video and audio codec the item's
first video and audio streams carry is declared, the item carries no audio
sidecars, and no stored fact vetoes it — ten-bit video never upgrades, and a
floor whose stored dimensions exceed the declared decoder limits never
upgrades) SHALL answer mode `direct` with the state as persisted and no
`state_reason` — for THIS client the floor is playable, whatever the
item's class; a floor the declared caps do not cover keeps the
client-relative projection (`preparing`/`unsupported` judged against the
declared caps and the opt-in codec knob exactly as shipped — an HEVC item
answers `preparing` to a hevc-lacking client only while the opt-in codec
knob is enabled, and `unsupported` with it off, whatever the transcode
knob's position). The transcode knob never enters the descriptor state: a
pack landing for this client through the ratchet is ENQUEUE behavior at the
descriptor GET — the serve-and-ratchet arm (the Lazy repack of
legacy-layout builds requirement) — never a `preparing` value. The declared caps and any client-relative
verdict SHALL never persist: the descriptor is a read-side projection, the
stored document and the packaging namespace are byte-untouched by a
declared request, and the persisted packaging namespace never carries the
`preparing`/`unsupported` values.

The descriptor SHALL also be honest about a direct floor whose original file
is absent at descriptor time: when the direct answer's resolved original does
not exist on disk — one stat over the same resolved path the floor serves
through, taken where the descriptor is composed, never a re-probe and never a
stored flag — the state SHALL read `missing` with `state_reason`
`file_missing`, and the answer SHALL carry NO playable address (the play URL
field empty or omitted — never a URL that 404s behind a mounted player). The
check SHALL gate direct answers only: an hls answer's playable truth is its
published build (whose integrity validation already guards it) and SHALL NOT
stat the source file — a verified pack stays playable over a stale source.
`missing` is a read-side projection exactly like `preparing`/`unsupported` —
never stored state, never written to the packaging namespace — and it carries
no retry affordance: nothing failed that a retry could fix. The composition
logs the answer through the same decision-log fields (state and reason
verbatim). A stale document's absent codec facts (`codecs_src=none`) are NOT
addressed by this state — the file-missing answer replaces the failed-direct
chain before any codec judgment matters.

An hls answer SHALL carry the additive `codecs` field — the RFC 6381 codec
strings of the published pack, video first, then audio in the pack lane's
rendition order — so a client can ask the device before mounting. The
strings SHALL be recorded at publish by probing each variant playlist of
the published build with ffprobe (the D2 amendment: a bare `EXT-X-MAP`
init segment cannot resolve profile/level — SPS/PPS live in the codec
description box and need media present) and persisted in the packaging
namespace; a build predating the
record SHALL compose the same strings read-side from the item's stored
source ffprobe facts (a remux carries the source's streams — a transcode
build's recorded probe of its own artifact always wins, and names the
transcoded streams), the recorded value winning whenever present. The
read-side composition SHALL judge the HEVC sample-entry tag as a
source-container artifact: a source stream whose `codec_tag_string` already
names a sample entry (`hvc1` or `hev1` — an MP4 source whose entry the
stream-copy remux preserves) SHALL compose verbatim, and any other value (a
Matroska source's `[0][0][0][0]` — the container's tagging convention, not a
sample entry) SHALL compose as `hvc1`, the de-facto widely-accepted entry —
an honest approximation, since which sample entry the muxer writes is
unknowable from stored source facts. The publish-time composition SHALL
keep reading the tag from the probed artifact verbatim, degrading on a
foreign tag there (fail-open). A build whose codecs cannot be composed
either way SHALL answer no `codecs` field — the client mounts as before
(fail-open). Direct answers SHALL never carry `codecs`; the field describes
the pack, and every other field of every answer keeps its current shape.

An hls answer SHALL additionally carry the additive `layout` field —
`single-variant` or `rendition`, the build's audio layout the pack lane
decided at publish (the Audio layout rule) and persisted in the packaging
namespace — so a client without a usable MSE media-source stack can refuse
a rendition-layout master instead of silently mounting it video-only (its
native parse renders the video variant alone and never fetches the
EXT-X-MEDIA audio renditions). The field rides hls answers only — direct
answers never carry it — and a build predating the layout record SHALL
answer no `layout` field (fail-open: the client mounts as before; the lazy
rule-version wave backfills the record on the build's next repack).

#### Scenario: Retry is the only playback mutation and GET never mutates

- **WHEN** a failed packaging run is re-requested via POST with retry, a GET descriptor is fetched for the same item, and a retry POST is sent for an item whose packaging never failed
- **THEN** the retry POST re-enqueues the failed run, the GET returns the descriptor without changing packaging state, and the second POST answers 400

#### Scenario: Broken build answers the direct floor

- **WHEN** the playback descriptor is fetched for an item whose stored packaging state is complete but whose published build fails integrity validation
- **THEN** the descriptor answers mode direct with the original's token-carrying play URL instead of the broken playlist URL, and the stored packaging state is unchanged

#### Scenario: Non-native container answers preparing with a reason

- **WHEN** the playback descriptor is fetched with no caps declaration for an unpackaged Matroska (MKV) item whose classification permits packaging
- **THEN** the descriptor answers mode `direct`, state `preparing`, `state_reason` `non_native_container`, with the direct floor's play URL still present — and the fetch changed no packaging state

#### Scenario: A vanished file answers missing, never a codec claim

- **WHEN** the playback descriptor is fetched for an unpackaged item whose resolved original file no longer exists on disk
- **THEN** the answer carries mode `direct`, state `missing`, `state_reason` `file_missing`, and no playable address — not a codec `unsupported`/`failed` claim and not a play URL that would 404 — while an item whose file exists keeps today's answer byte-identical and an hls item with a verified published build answers hls without any source stat

#### Scenario: Packaging-hopeless codec answers unsupported until the knob flips

- **WHEN** the descriptor is fetched with no caps declaration for a `direct_only` item, for an `opt_in` item while the opt-in codec knob is off, and again for that same `opt_in` item after the knob is enabled
- **THEN** the first answer carries state `unsupported` with `state_reason` `codec_unsupported`, the second carries `unsupported` with `codec_not_opted_in`, and after the knob flips the same item answers state `preparing` — packaging has become possible

#### Scenario: Native container keeps the classic descriptor

- **WHEN** the playback descriptor is fetched with no caps declaration for an unpackaged mp4 item whose codecs are browser-decodable
- **THEN** the descriptor answers mode `direct`, state `none`, with no `state_reason` and a playable play URL — byte-compatible with the pre-honesty descriptor shape

#### Scenario: Packaged descriptor carries the pack's codecs

- **WHEN** the playback descriptor is fetched for an item whose pack has just published
- **THEN** the answer carries mode `hls` with a `codecs` array naming the pack's video codec first, then each audio rendition's codec in rendition order — matching the published init segment's sample entries — while a direct answer for another item in the same session carries no `codecs` field

#### Scenario: Legacy build answers codecs composed from stored facts

- **WHEN** the playback descriptor is fetched for an item whose hls build was published before codec recording existed and whose document carries the source's ffprobe facts
- **THEN** the answer carries `codecs` composed from those stored facts through the same table the publish path uses — no re-probe, no repack — while a build whose facts compose nothing answers no `codecs` field and keeps its playable play_url

#### Scenario: Matroska-sourced HEVC answers the composed sample entry

- **WHEN** the playback descriptor is fetched for an item whose hls build predates codec recording and whose stored source facts are the real prod shape — hevc with `codec_tag_string` `[0][0][0][0]`, profile `Main 10`, level 120, two aac LC audio streams
- **THEN** the answer carries `codecs` composed read-side as `hvc1.2.4.L120.B0` followed by the deduped `mp4a.40.2` — the sample entry composed, the SPA's device probe runs, and an incapable device meets the honest banner instead of a skipped probe

#### Scenario: Packaged descriptor names the build's layout

- **WHEN** the playback descriptor is fetched for an item whose published build carries the layout record, and for an item whose build predates it
- **THEN** the first hls answer carries `layout` naming the build's audio layout (`single-variant` or `rendition`) beside its `codecs`, and the second answers hls with no `layout` field and its playable play_url unchanged — the client mounts as before until the repack backfills the record

#### Scenario: Absent caps keep every answer byte-identical

- **WHEN** the same playback descriptors are fetched with and without the caps parameter for an HEVC MKV item (unpacked and remux-packed) under every knob position, a `direct_only` item, and a native mp4 item
- **THEN** each absent-caps answer is byte-identical to the shipped answer for the same item and knobs — the parameter's absence is the legacy path, not a new default

#### Scenario: A caps-covering client upgrades an HEVC MKV to direct

- **WHEN** a client declaring hevc and matroska (plus the item's audio codecs) fetches the descriptor for an unpackaged HEVC MKV item while both knobs are off, and for a remux-packed HEVC MKV item
- **THEN** both answers carry mode `direct` with the state as persisted, no `state_reason`, and the original's play URL — the floor is playable for this client with zero pack work — and the stored document and packaging namespace are byte-untouched by both fetches

#### Scenario: A hevc-lacking client sees the client-relative projection

- **WHEN** a client declaring the item's audio codecs but NOT hevc fetches the descriptor for an unpackaged HEVC MKV item while the opt-in codec knob is enabled, and again while it is disabled — under either transcode knob position
- **THEN** the enabled-opt-in answer carries the client-relative `preparing` projection (packaging can land — judged by the opt-in codec knob exactly as shipped) with the direct floor's play URL still present, and the disabled-opt-in answer carries `unsupported` exactly as shipped; the transcode knob never enters the state — a pack landing for this client through the ratchet is enqueue behavior at the descriptor GET (the serve-and-ratchet arm, the Lazy repack of legacy-layout builds requirement), never a `preparing` value — and neither fetch persists anything

#### Scenario: Facts beat tokens on the upgrade

- **WHEN** a client declaring hevc, matroska, and every audio codec fetches the descriptor for a ten-bit h264 MKV item, and for a 4K HEVC item whose stored dimensions exceed the client's declared decoder width limit
- **THEN** neither answer upgrades to direct — the ten-bit item keeps its honest non-direct answer and the oversized item keeps the client-relative projection for a hevc-lacking judgment — stored facts veto tokens on the upgrade path exactly as they do on the classification path

### Requirement: Pack flow observability

The pack flow SHALL be traceable from the server log alone, riding the
decision-log pattern — compact INFO lines with stable prefixes at the
moments that matter, never per segment, never a new log-level system (the
binary serves the default slog INFO level): a packaging job SHALL log ONE
job-start line at the build executor carrying the item id, the playback
classification outcome (`direct` | `pack` | `opt_in` | `direct_only`), the
gate verdict (`open` or the refusal token), and one compact rendering of
the stored codec facts (the video codec and profile, the audio codecs with
multiplicity) — the line is judged from stored facts and stays knob-free (a
ratchet the transcode arm opened never logs a class-and-gate contradiction);
the pack lane SHALL log ONE publish line per successful pack carrying the
item id, the build nonce, the build mode (`remux` | `transcode`), the
layout decision (`single-variant` | `rendition`), the variant count, the
audio (EXT-X-MEDIA member) count, whether the codec record was `recorded` or
`degraded`, and the ffprobe probe count (the per-variant cost); a transcode
build SHALL additionally log ONE progress line per published chunk — the
item id, the build nonce, the chunk index, and the percent of the item's
stored duration — bounded by the segment count, and a remux build SHALL log
no progress lines; a failed pack SHALL log ONE warning line naming the
failing stage; a gate-refused job SHALL log the refusal token on its
job-start line and no publish line. Publishing SHALL NOT log an eviction
line — deletion is never a publish act; the eviction line keeps its
existing vocabulary and shape and rides the sweep that owns the decision
(publish-time retention and budget reclamation alike). No new line SHALL
carry a media token value or a play URL (INV4 — item ids and build nonces
are artifact identifiers, not credentials), and the flow SHALL cost a
bounded number of lines: one per job plus one on failure plus, for a
transcode build, one per published chunk, regardless of segment count or
build size.

#### Scenario: A pack job logs the flow line sequence

- **WHEN** a packaging job runs from enqueue through publish with the server log captured
- **THEN** the captured log carries the job-start line (classification outcome, gate `open`, the codec-facts rendering) followed by the publish line (the build mode, layout `single-variant` or `rendition` with variant and audio member counts, the nonce, `codecs` `recorded` or `degraded`, the probe count) and no eviction line — the eviction line, when a sweep later reclaims a superseded build, names the reclaimed path from the sweep, not from a pack job

#### Scenario: A gate-refused pack names the token and stops

- **WHEN** a packaging job reaches the build executor after the opt-in codec knob was disabled and the gate refuses the item
- **THEN** the job-start line carries the refusal token as the gate verdict and the flow ends there — no publish line exists for the job, and no packaging-failure ledger row is charged

#### Scenario: A failed pack logs its stage

- **WHEN** a packaging job's remux fails partway (the build never publishes)
- **THEN** exactly one warning line names the failing stage, the flow shows the job-start line followed by the warning, and the persisted state records the failure as before

#### Scenario: A transcode build logs bounded progress

- **WHEN** a ratchet-triggered transcode build publishes its chunks one by one
- **THEN** each published chunk logs exactly one progress line carrying the item id, the nonce, the chunk index, and the percent of the stored duration, the publish line names the build mode `transcode`, no further line exists per segment, and a remux build in the same session logs no progress lines at all

#### Scenario: The job-start line stays knob-free under the ratchet

- **WHEN** a transcode job for an `opt_in` item reaches the build executor while the opt-in codec knob is off and the transcode knob opened the arm
- **THEN** the job-start line carries the facts-only classification and the open verdict from the governing knob — never a class read closed against an arm the transcode knob opened — and the publish line follows with the `transcode` build mode

### Requirement: Lazy repack of legacy-layout builds

A published build predating the composed master SHALL heal by repack, and
the playback descriptor GET SHALL be its trigger: when the playback
descriptor is served for an item (`GET /items/{id}/playback` — the verb
every playback actually hits, since the SPA mounts the player from the
descriptor's play_url and `POST /play` is only the failed-state retry
affordance) whose packaging state is `complete` with a build nonce but
whose namespace carries a STALE build-rule version — the `master` value
the lane's success persist writes as the pack-lane RULE VERSION number (a
build predating versioning answers no value and reads as version 0; the
legacy boolean `true` reads as version 1; the value is honest by
construction — every build this lane publishes carries the composed
master — and the playlist is never re-read to decide), and a build is
stale exactly when its recorded version is older than the lane's current
rule version, so each rule bump re-heals every previously-packed build
lazily — the descriptor closure SHALL enqueue exactly ONE
repack through the ordinary enqueue path and its per-item lease, judging
the same stale-build condition the play verb runs, and SHALL still answer
the descriptor for the current old build unchanged — the GET never mutates
packaging state and never blocks on the decision. Repeated GETs while the
repack runs SHALL be lease-absorbed, not re-enqueued per request; the play
verb SHALL keep its own lazy-repack wiring unchanged. The enqueue SHALL
ride the pack gate unchanged: an item the gate refuses SHALL NOT enqueue,
SHALL keep answering its existing build, and SHALL log one INFO refusal
line — no packaging-state change, no ledger row. A build whose recorded
rule version equals the current rule version SHALL NOT re-enqueue, and a
failed lazy repack SHALL inherit the lane's ordinary failure contract —
the persisted `failed` state and its retry affordance — never a retry
loop. No library-wide sweep SHALL requeue legacy builds, and no serving
path SHALL rewrite published bytes.

A complete current-layout build whose pack codecs name HEVC SHALL ALSO heal
by the capability-triggered ratchet when the requesting client cannot decode
it: when a playback request (the descriptor GET or the play verb alike)
declares caps lacking HEVC for an item whose stored packaging state is
`complete` and whose pack codecs contain HEVC (the recorded record, else the
stored facts' composition — the describeCodecs source), the request closure
SHALL enqueue exactly ONE transcode repack through the lane's explicit
repack seam and its per-item lease while the transcode knob is enabled, and
SHALL answer the existing remux build unchanged — the requesting client
sees the honest answer for the old build while the H.264 replacement lands
behind it. Concurrent ratchet-triggering requests SHALL be lease-absorbed,
not re-enqueued per request; after the transcode build publishes (its
recorded codecs name the transcoded streams), further requests enqueue
nothing on this arm — the H.264 build is no longer HEVC. Caps-absent
requests SHALL enqueue nothing on this arm (the arm does not exist for
them), and a transcode knob disabled SHALL keep every request enqueue-free
exactly as shipped. A failed ratchet repack SHALL inherit the lane's
ordinary failure contract — the persisted `failed` state and its retry
affordance — never a retry loop.

#### Scenario: A complete legacy-layout build repacks on play

- **WHEN** the playback descriptor GET is served for an item whose packaging state is complete with a build nonce whose namespace predates the build-generation marker, and the pack gate is open
- **THEN** the descriptor closure enqueues exactly one repack through the ordinary enqueue path while still answering the descriptor for the current old build, a repeated GET while the repack runs enqueues nothing (the lane's per-item lease absorbs it), and the repacked build publishes a fresh nonce carrying the composed master and the current rule version

#### Scenario: A current-layout build does not re-enqueue

- **WHEN** the playback descriptor GET is served for an item whose namespace records the current rule version — and repeatedly while any repack it triggered is still running
- **THEN** the descriptor closure enqueues nothing: the recorded version closes the decision window once the build publishes, and the descriptor answers per the ordinary flow

#### Scenario: A gate-closed legacy build keeps playing and skips the repack

- **WHEN** the playback descriptor GET is served for a legacy-layout item the pack gate refuses (the opt-in codec knob disabled on an HEVC item)
- **THEN** the descriptor closure logs one INFO refusal line naming the item and the gate token, enqueues nothing, changes no packaging state, charges no ledger row, and the item keeps answering its existing build

#### Scenario: A version-1 build joins the re-heal wave exactly once

- **WHEN** the playback descriptor GET is served for an item whose complete build's namespace carries the legacy boolean `true` (version 1) under the current rule version 2, and again after the repack it triggered lands
- **THEN** the first GET enqueues exactly one repack while answering the old build, and the repacked build publishes with the rule-version record set to the current version — every later GET enqueues nothing, so the wave re-heals each previously-packed build once

#### Scenario: The first hevc-lacking play ratchets a remux build behind its answer

- **WHEN** a client whose declared caps lack HEVC plays an item whose complete current-layout build's codecs name HEVC while the transcode knob is enabled
- **THEN** the request answers the existing remux build unchanged and enqueues exactly one transcode repack through the explicit repack seam; the repacked build's recorded codecs name H.264, and the further hevc-lacking requests enqueue nothing on this arm — the item's one pack is now the H.264 build

#### Scenario: Caps-absent requests never ratchet

- **WHEN** the same item is played with no caps declaration — whatever the transcode knob's position — and repeatedly while any ratchet another client triggered is still running
- **THEN** every caps-absent request enqueues nothing on the ratchet arm and answers per the ordinary flow, and the lane's per-item lease absorbs the concurrency
