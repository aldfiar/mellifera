# Close-out — fix-tv-episode-artwork-prefix (2026-12-29)

Archived as `2026-12-29-fix-tv-episode-artwork-prefix`. GATE 1 approved (operator: "yes, start fix" + the unification-design side request routed to a separate /design loop). GATE 2 APPROVED after one comment-law round (review.md carries both rounds; approval line dated 2026-12-29 @ ffd5898).

## Final receipt summary

| Task | Duty | Final rc | Notes |
|---|---|---|---|
| 1.1 | Joint wire contract leg in TestArtworkJointFlow (parked advisory block flipped; Content-Type discriminator) | 0 | DESIGNED-RED receipt journalized first (the repro proof: episode artwork GET answered 200 text/html — the SPA fallback, server log in the receipt); green after 1.2 |
| 1.2 | itemThumbPath one-line prefix (art.go:193) + literal pins flipped (art_test.go:585, qa_two_viewers_joint_test.go:597/:729); art_test.go:1243 self-adapting, untouched | 0 | one F1-family TempDir-flake red journalized, re-run green |
| git-check | tree committed, branch pushed | 0 | HEAD ffd5898 |

Sweep: zero surviving unprefixed artwork-composition literals in internal/; production hits are router registrations only. Zero android/web edits (scope honored; android fixtures always expected the prefixed form).

## The law that landed

Every artwork URL the server composes into served rows (series, item, episode — all three composition legs) is a same-origin `/api/v1/…` relative path and fetches as `image/*` on the same server. The Content-Type discriminator is the standing lesson: a 200 from the SPA fallback (index.html, text/html) proves nothing.

## Related work seeded

- /design loop (same session): client-artwork-unification — branches A/B drafted at .tmp/design-artwork-unification-{A,B}.md in the main tree; recommendation A-now/B-phase-2 under review grilling.
- F1-family TempDir flake widened: art tests + TestHomeRoute (pre-existing, churn-dependent).
- Still open from the series-serve-law diagnosis: P1 plugin stdout panic, P2 orch budget, TV status-chip (next APK).
