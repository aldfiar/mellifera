# Review — skip-segments (GATE 2 record)

## Verdict

HOLD-WITH-FLAGS (reviewer, 12 Dec 2026) — all hard gates green: 9/9 duty
re-runs by the reviewer (receipts 21:07-21:08Z), status rc 0 with cmd-match,
vitest 750/750, golangci clean over changed packages, spec deltas fully
implemented with every sharp scenario evidenced in code and tests, no
orphan nodes, dist byte-current with the final SPA source.

## Suite law

go test ./... reproduces exactly ONE failure: internal/itest panics at go
test's default 600 s package timeout; the package passes 74/74 in isolation
at a 20-minute ceiling (~620 s natural wall time on this hardware).
Attributed pre-existing boundary condition (carried "itest timeout need"),
not a regression — the diff is behaviorally inert at defaults. Zero
unattributed failures.

## Human archive approval

APPROVED (operator, 12 Dec 2026) — with flag rulings:
- (a) itest 600 s timeout: follow-up fix, recorded in close-out.
- (b) sweep walk lacks status=ready filter: WAIVED for this change
  (conservative — dead episodes waste fleet slots, no false chip possible;
  one heal wrinkle: a tombstone-while-unstamped episode keeps its empty
  current-v envelope until a v bump or drift). Follow-up one-line fix via
  direct wf-coder dispatch per the operator's instruction (no full fix
  route).
- (c) pre-existing delivery-vocabulary tokens in touched prose: routes to a
  future /audit (untouched-line rule), not this change.
- (d) spec letter "300-second window" vs -t 315: FIXED pre-archive — the
  delta now reads "plus the 15-second keyframe-seek slack" (validate
  --strict re-run VALID).
- (e) Matches counts participants incl. reference: waived (audit-only
  field, never served).

Surveyor P3 residuals: (1) fixture note CURED, (2) design.md header count
waived (documentary), (3) api.ts line drift moot (symbol-anchored).
