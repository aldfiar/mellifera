# Proposal

## Why

Android TV episode cards render blank thumbnails: the server composes episode and item thumb artwork as `/items/<id>/media?variant=thumb` — missing the `/api/v1` prefix every other composed artwork URL carries (contrast `artObjectPath = "/api/v1/art/object/"`) — so on the TV client the unrouted path falls into the SPA index fallback (200 text/html, the Content-Type lesson) and the image decoder cannot render it. Root cause confirmed by wf-debugger 29 Dec through code reads and live prod probes on alatoic v0.5.3 (unprefixed probe answers 200 text/html 448 bytes; the prefixed probe with bearer answers 200 image/jpeg). Scope is operator-approved and frozen: the one-line server fix, the joint wire assertion, and no client changes.

## What Changes

- One-line server fix: `itemThumbPath` (internal/api/art.go:192-194) returns the `/api/v1`-prefixed media route URL — this fixes all three composition legs at once (the thumb override pin at art.go:214, the own-thumbnail floor at art.go:309, and the posters thumb candidate at art.go:594).
- Literal-pin sweep completed: the handoff named art_test.go:585; the sweep found TWO MORE unprefixed pins — internal/itest/qa_two_viewers_joint_test.go:597 and :729 — all three flip to the prefixed form. TestArtworkThumbFloor asserts via `itemThumbPath()` calls (art_test.go:1243) and self-adapts — no edit there.
- The coverage gap the diagnosis flagged closes: the artwork joint itest's parked advisory observation ("QA OBSERVATION (handoff flag) ... deliberately not fixed here", internal/itest/qa_artwork_joint_test.go:555-578) flips into a contractual leg — the composed artwork URL, resolved against the same server with the caller's bearer, answers an image/* Content-Type (RED today: the SPA fallback's text/html).
- NO android changes: its fixtures already expect the prefixed form (ItemCardsTest.kt:65/145/192) and the TV wiring (ItemDto.artwork, resolveArtworkUrl, token/base plumbing) is complete — the fix makes the server match what the clients already assume.
- NO web changes: the SPA composes its own prefixed ENDPOINTS.itemMedia for episode thumbs and every consumer reading `artwork` gates via isServedArtPath (api.ts:2707) — that gate's behavior is intentionally preserved, pinned by artwork.test.ts:61.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `artwork`: ADDED requirement — same-server fetchability of every composed artwork URL (the prefixed-route invariant): series art-object legs and item/episode thumb-variant legs alike resolve against the server that served the row with an image/* Content-Type, never the SPA index fallback. Scenarios pin the episode thumb leg, the thumb candidate mirroring the row artwork, and the series art-object leg.

## Impact

- Code: internal/api/art.go (one function body), internal/api/art_test.go, internal/itest/qa_artwork_joint_test.go, internal/itest/qa_two_viewers_joint_test.go — 2 modules, 4 files; no new modules.
- Wire behavior: item and episode rows' `artwork` value changes from the unroutable `/items/...` path to the served `/api/v1/items/...?variant=thumb` — a bug fix; the old value was never fetchable as an image on any client. Series rows and posters envelopes carry the same corrected thumb URL on the affected legs.
- Out of scope (frozen by operator approval): the F1 art-test flake, the P1 plugin panic, the P2 budget item, and the TV chip defer.
