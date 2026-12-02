# Review — photos-folder-depth

## GATE 2 — APPROVED (2026-12-02, round 1)

Reviewer: @wf-reviewer (fresh launch, openspec-loop in scope). Verdict: **APPROVED**, no fix list.

### Verify re-runs

- 1.1 re-run via pipeline verb: `verify: ok - task 1.1 [exit 0 in 5154ms]` — 67/67 in Collection.test.tsx (64 pre-existing + 3 new photos-lane tests). Receipt journaled, cmd-match; the development-time red (1 failed | 66 passed @ 07:30:06Z) is journaled — no silencing.
- Full web suite (gate anchor): **736/736**, 54 files, rc 0 (bootstrap baseline 733 + exactly 3 new).
- `npx tsc --noEmit` rc 0; strict validate zero failures.

### Spec axis — PASS

- FolderChipLane extraction: module-local (Collection.tsx:1502), props folders/active/onPick; removed inline JSX compared line-by-line — rendered DOM byte-identical (role/aria-label, All chip, per-row label+count, `"" → "Top level"`).
- MoviesBody behavior unchanged (its 64 wiring tests = the acceptance floor).
- PhotosBody depth-2 mount (:1438); store/api untouched (queries.ts cache-key law intact; api.ts type-import only).
- All-states law: lane hoisted above the branches; loading/error returns wrap in the section with the lane; all four states carry the row.
- Pick semantics untouched (path_prefix :1066 / top_level :1067, offset-0 restart, no post-filter).
- Wiring tests cover the three adapted scenarios; facet-composition correctly absent (photos mounts no facet lane — per task, not a gap).

### Standards axis — PASS

DRY (the seeded P3 retires: two ~15-line copies → one component), type-first props, WHY-only comments, no delivery vocabulary in the new block.

### FLAGs

- Pre-existing, NOT a task FAIL, routed to /audit: `describe("Collection — movies folder lane (library-folder-depth 1.3)")` at Collection.test.tsx:425 carries change-name delivery vocabulary in a test title (predates this diff — hunk-header context only).
- Nit: beforeEach AND afterEach both call vi.restoreAllMocks() (judgement call, no violation).

### Human approval

- Archive approved by the operator, 2026-12-02 (option: "Approve archive" — with the local merge-into the parent branch).
