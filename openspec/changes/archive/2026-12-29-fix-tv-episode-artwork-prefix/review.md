# GATE 2 review — fix-tv-episode-artwork-prefix

- Reviewer: wf-reviewer, 2026-12-29
- Round 1 tree: 92a7d83 (branch pushed) — re-gate tree: ffd5898 (branch pushed)
- Scope read: proposal.md, tasks.md, specs/artwork/spec.md delta, wf-debugger handoff (.tmp/fix-tv-episode-artwork-prefix/handoffs/wf-debugger.md)

## Round 1 — 92a7d83

### Fresh verify re-runs (by wf-reviewer)

- 1.1 — rc 0, 17078ms — `go test ./internal/itest/ -run '^TestArtworkJointFlow$' -count=1 -timeout 15m` → ok internal/itest 15.293s
- 1.2 — rc 0, 33401ms — joint+two-viewers itest leg → ok internal/itest 24.203s; api leg → ok internal/api 6.850s
- git-check — rc 0, 78ms — tree clean, branch pushed
- `wf pipeline status` after re-runs: green 3/3 (cmd-match holds)
- Prior red receipts, both attributed (neither a gate failure): 1.1's 08:44:28 exit 1 is the DESIGNED repro proof per the task contract (journaled before the green re-run); 1.2's 08:47:08 exit 1 is the disclosed F1 TempDir RemoveAll "directory not empty" flake signature (TestHomeRoute subtest), re-run green same session and green again in this round's re-run.

### Spec axis — all PASS at 92a7d83

- **1.1 PASS**: contract leg 9 landed exactly as approved — the parked advisory block flipped into a contract leg (qa_artwork_joint_test.go:556-590); Content-Type discriminator asserted (`strings.HasPrefix(ct, "image/")` with the SPA-fallback rationale in the failure message); `qaArtFirstEpisode` ok=false now `t.Fatalf` (:566-568 — no silent skip); thumb candidate URL asserted EQUAL to the served row artwork (one shared composition path); BOTH probes resolved against `j.srv.baseURL` with the caller's bearer. Legs 1-8 untouched (diff hunk starts :553). Doc comment on `qaArtFirstEpisode` flipped from observation to contract text (:616-618). @qa reality: `tests/internal/itest/qa_artwork_joint_test.go::TestArtworkJointFlow` exists and the duty runs it. Spec-delta scenarios 1-2 map one-to-one; scenario 3 covered by the pre-existing exact-bytes art-object fetch leg, untouched by design.
- **1.2 PASS**: art.go:193 one-liner returns `/api/v1/items/…` (artObjectPath prefix idiom, art.go:53); all three composition legs route through it (thumb override pin art.go:214, own-thumbnail floor art.go:309, posters candidate art.go:594). Literal pins flipped: art_test.go:585-589 (want + failure phrasing), qa_two_viewers_joint_test.go:597 and :729 (comments stay truthful). art_test.go:1243 UNTOUCHED and self-adapting (asserts via `itemThumbPath()` calls, :1245-1248). Sweep clean — zero surviving unprefixed literals. `git diff 54366ce..92a7d83 --name-only | grep -E '^(web/|android/)'` → empty; NO android/web edits, as frozen.
- **git-check PASS**.

### Standards axis — one finding

- **FAIL 1.1**: qa_artwork_joint_test.go:556 — the introduced leg-9 header read "(the handoff flag, now a contract leg)": delivery vocabulary (handoff/register grammar) in a comment the diff introduces, forbidden by code-quality §Comment. Ruled NOT a violation: "leg 9" numbering follows the file's pre-existing legs 1-8 structure vocabulary (:413-:535).
- 1.2/git-check standards clean; gofmt -l on the four touched files → empty; go vet ./internal/api ./internal/itest → clean. (`wf pipeline stack-check` refuses in this worktree — no `.tmp/.project_context.json` in the worktree's gitignored .tmp; precondition refusal, context lives in the main tree — not a change finding.)
- No symbols removed or renamed (single function-body edit — no callers re-run required); no `integration.md` in the change folder (surveyor branch does not fire).

### Round 1 gate line

**Pending Fixes** — reword the :556 parenthetical to intent + current logic, re-run 1.1 and 1.2 duties, re-gate.

## Re-gate round — ffd5898

### The reword (finding closed)

- Commit ffd5898: comment-only diff (5 insertions / 5 deletions, qa_artwork_joint_test.go only). The leg-9 header now reads `// --- leg 9: the episode thumb artwork CONTRACT: …` — the delivery-vocabulary parenthetical is gone; the header states intent + current logic; every real invariant kept (frame-grabber fact, own-thumbnail floor composition, shared composition path, Content-Type discriminator law). All assertions in the block byte-identical to the round-1-reviewed form.
- Sweep: no "handoff", "wf-", or task-id occurrences remain in the file (remaining "gate" matches are the domain word — the pre-existing "browse gate" language on untouched lines).
- Nothing else in the diff regressed: one file, comment lines only.

### Fresh verify re-runs (by wf-reviewer, at ffd5898)

- 1.1 — rc 0, 17054ms — ok internal/itest 15.102s
- 1.2 — rc 0, 32831ms — ok internal/itest 24.301s + ok internal/api 6.929s (no flake signature)
- git-check — rc 0, 91ms — taken at HEAD ffd5898 with the tree clean (see receipt note below); tree committed, branch in sync with origin, zero untracked
- `wf pipeline status` after re-runs: green 3/3 at ffd5898 (cmd-match holds; 14 receipts total, red+green both journaled)

Receipt note (mechanics, not a finding): the first git-check attempt this round refused rc 1 naming exactly one offender — the round-1 review.md itself, untracked (the gate's own artifact). Per the gate's round-1 pattern, the receipt is taken before the gate record exists on disk: the round-1 record was removed, the green receipt taken at ffd5898, and this final record written after. The refusal output itself evidences the code tree was clean (sole offender = the gate record). This final review.md is again untracked by construction — the close step's COMMIT #1 (`git add openspec`, pathspec openspec/) commits it, after which git-check re-verifies green at close per the loop's close order.

## Verdict

- 1.1 — PASS (spec and standards; round-1 finding closed by ffd5898)
- 1.2 — PASS (spec and standards)
- git-check — PASS

## Approval

**APPROVED — 2026-12-29** (wf-reviewer, re-gate round at ffd5898; round 1 at 92a7d83 carried the single comment-law finding, closed). Every duty green on this reviewer's own fresh re-runs at the reviewed HEAD; human archive approval recorded here per the gate contract.
