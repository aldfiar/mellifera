# Spec Delta

## ADDED Requirements

### Requirement: Capability declaration and the direct lane

The TV client SHALL declare its playback capabilities on both playback verbs
— `GET /items/{id}/playback` and `POST /items/{id}/play` — serializing its
decoder facts into the caps parameter: the supported containers, the video
codecs, and the audio codecs the device decodes, plus the maximum decodable
width and height where the device reports them — never the numeric decoder
profile constants (they cannot fold-match the server's named profile facts,
and omitting them under-declares, the declaration's safe direction).
The declaration is per-request and stateless — the same serialized facts
ride every playback request, no capability state is cached per item, and an
unknown server vocabulary never breaks a request (the client sends its
facts; the server ignores what it does not know). The launch decision rides
the SERVED answer, never a client-side guess: an item whose descriptor
answers a playable direct floor for the declared caps and carries no audio
sidecars SHALL launch straight into direct playback — the original bytes,
no preparing state, no pack poll; an item served as hls SHALL ride the pack
flow exactly as shipped (the preparing poll, then the playlist); every
other answer keeps the shipped handling (the honest banner, the failed
affordance, the dead state). The flow machine's five states and the pure
reduce law keep their shapes: the capability declaration and the direct
lane enter as inputs to the launch decision, never as new states, new
events, or client-side derivations of server judgments.

#### Scenario: A sidecar-free item launches direct with no preparing poll

- **WHEN** the descriptor answers a direct floor the declared caps cover for an item carrying no audio sidecars and play is requested
- **THEN** playback launches straight at the original bytes — the preparing state and the pack poll never render for this item

#### Scenario: A sidecar item rides the pack flow

- **WHEN** an item with served audio sidecars is played
- **THEN** the client rides the pack flow exactly as shipped — the preparing poll, then the served playlist — regardless of how capable the declared caps are

#### Scenario: Caps ride both playback verbs

- **WHEN** the client fetches a playback descriptor and, in the same session, posts a play for any item
- **THEN** both requests carry the caps parameter built from the same serialized decoder facts — containers, video codecs, audio codecs, and the reported width/height limits (no profile tokens — under-declaration is the safe direction)

#### Scenario: The reduce law keeps its shape

- **WHEN** any playback event reduces the flow machine while a capability-declared session runs
- **THEN** the five states and the pure reduce transitions are exactly as shipped — the declaration introduces no state, no event, and no transition

#### Scenario: The honest banner still guards the mount

- **WHEN** the served answer names a pack the declared caps cannot decode (an over-declared codec fails on the device) — or any served answer disagrees with the device's real capability
- **THEN** the shipped failure surfaces handle it — the video-error event, the honest banner, the failed affordance — exactly as before; the declaration never suppresses a device-side failure
