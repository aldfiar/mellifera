# Integration audit — skip-segments (wf-surveyor, propose phase)

Audited 11 Dec 2026. Worktree `/Users/aldfiar/projects/go/mellifera.worktrees/skip-segments`, branch `feature/skip-segments` @ 48fc869 (= main HEAD, no feature commits yet). Source map: CURRENT at 48fc869 (`wf index query status`), backend python-graph — per the dispatch note the surface is python-scoped, so every Go/TS node below was verified directly in source with `file:line` evidence. Artifacts read: proposal.md, design.md, tasks.md, contracts/1.1-detector-core.md, contracts/4.1-sweep-shell.md, specs/{skip-detection,packaged-playback,web-ui}/spec.md, evidence annex `/Users/aldfiar/projects/go/mellifera/.tmp/skip-segments-bench-report.md`.

Verdict up front: **sound-with-questions** — 5 numbered questions (Q1 compile-blocking, Q2 guaranteed-red verify, Q3–Q5 floor/wording). All recommendations are the surveyor's; amend-or-waive is the human's.
**AMENDMENT CONFIRMATION (re-run 11 Dec): all five questions ADOPTED with the recommended answers — verified in the amended artifacts (§5a). Frontier: EMPTY of numbered questions; three P3 cosmetic residuals documented, none gate-blocking. Verdict: sound.**

---

## 1. The planned integration graph

### Nodes (19 — every NEW or TOUCHED file the plan names)

| # | Node | Task | Status | Grounding |
|---|------|------|--------|-----------|
| N1 | `internal/segments/segments.go` (NEW) | 1.1 | planned-new | contract 1.1 §Scope; absent from worktree (verified) |
| N2 | `internal/segments/doc.go` (NEW) | 1.1 | planned-new | contract 1.1 §Scope |
| N3 | `internal/segments/detect_test.go` (NEW) | 1.1 | planned-new | tasks.md:7 qa: list (6 named tests) |
| N4 | `cmd/mellifera/segments_sweep.go` (NEW) | 4.1 | planned-new | contract 4.1 §Scope |
| N5 | `cmd/mellifera/segments_sweep_test.go` (NEW) | 4.1 | planned-new | contract 4.1 §Scope; qa: list tasks.md:27 |
| N6 | `cmd/mellifera/main.go` (knob + registration) | 4.1 | exists | `envBool` main.go:1550; janitorTask registrations main.go:747-756 |
| N7 | `cmd/mellifera/watched.go` (marker reader + fold) | 6.1 | exists | `episodeWatched` :49, `creditsStartSeconds` :84, `chapterSeconds` :123 |
| N8 | `cmd/mellifera/watched_test.go` (cases) | 6.1 | exists | `TestWatchedSemantics` watched_test.go:77 (duty `-run TestWatchedSemantics` matches) |
| N9 | `internal/stream/describe.go` (projectMarkers + merge) | 2.1 | exists | `SectionKindMarker` :66, `Describe` :100, `projectChapters` :386 |
| N10 | `internal/stream/doc.go` (INV6 amendment) | 2.1 | exists | INV6 "the marker section kind is never produced in v1" :56-58 |
| N11 | `internal/stream/media_test.go` (unit tests) | 2.1 | exists | `TestSections` :246; never-produce Fatalf :275 |
| N12 | `internal/stream/sections_golden_test.go` (count 7→8 + markers input) | 2.2 | exists | count assert :65-66 (`want 7`), loop :85-105, vector struct :32-38 |
| N13 | `internal/stream/testdata/golden/sections_chapters.json` (+1 vector) | 2.2 | exists | 7 vectors verified (keys: name/note/ffprobe/expected_sections/expected_skip) + web_defensive block |
| N14 | `internal/scan/run.go` (derivedCarry + "markers") | 3.1 | exists | `derivedCarry` :563, drop set :570-575, call sites :472/:529 |
| N15 | `internal/scan/carry_test.go` (carry case) | 3.1 | exists | `TestFfprobeDriftKeepsEnrichmentDropsStreams` :250 (the exact precedent), `TestRescanCarryForward` :24 |
| N16 | `web/src/lib/api.ts` (kind comment) | 2.2 | exists | `kind: string; // "chapter" in v1; "marker" reserved, never produced` — at **:326**, plan says :327 (drift, see Notes) |
| N17 | `web/src/lib/skipSections.ts` (classifier flip + comment) | 5.1 | exists | guard `if (section.kind !== "chapter")` at :37 exactly as design claims; INTRO/CREDITS lexicons :30-31 |
| N18 | `web/src/lib/skipSections.test.ts` (count 7→8 + expected_skip) | 2.2/5.1 | exists | `toHaveLength(7)` :138; golden vector loop :137-167; defensive it() :170-177; imports the Go fixture :125 |
| N19 | `web/dist` (regen) | 7.1 | build output | task 7.1 duty (npm build + knob-off re-run) |

Node count: 19 (5 new, 14 touched/output). All nodes resolve on disk or are contract-pinned planned-new files — no node is ungroundable.

### Edges (15 planned relations, each grounded)

| # | Edge | Grounding | Verdict |
|---|------|-----------|---------|
| E1 | 4.1 sweep → imports `internal/segments` (Detect/Clip/Episode/Segment) + reads the rule version | contract 4.1 §Out ("the shell imports only"); contract 1.1 §Design pins | **BLOCKED — Q1** (version read impossible as pinned) |
| E2 | 4.1 → store: `ListLibraries` + `QueryItems(…, access.System())` + `PutItem` | QueryItems `internal/store/items.go:102` (takes `access.Viewer`); ListLibraries `internal/store/libraries.go:403`; cmd-side System idiom live at browse_wiring.go:277 | verified — idiom exists exactly as assumed |
| E3 | 4.1 → main.go: `janitorTask{name:"segments", interval: knob-gated}`; interval ≤ 0 = off | janitorTask shape janitor.go:17-19, off-position :49; registration precedent main.go:747 (`janitorTask{name:"streams", interval: sweepInterval, fn: sweep}`) | verified |
| E4 | boot: knob on ⇒ one pass before serving | `jan.runBoot(ctx)` then `go jan.run(ctx)` main.go:767-768 | verified |
| E5 | 4.1 writes `doc["markers"]` via decode→set→marshal→`PutItem` | live precedent playback.go:714-723 (eviction-unpublish: set namespace → json.Marshal → row.Document → PutItem) | verified |
| E6 | `Describe` merge point: `projectMarkers(doc["markers"])` beside `chapters := projectChapters(doc["ffprobe"])` | describe.go:104 (the chapters call site inside Describe :100) | verified — merge point exists exactly as designed |
| E7 | serving wire (zero-touch): GET /playback → `playbackDescriptor` → `mediaSvc.Describe` | decision_log.go:59 (`playbackDescriptor`), :95 (the sole non-test Describe call site — grep-verified) | verified — no edit needed on the wire |
| E8 | 4.1 envelope write → 2.1 projector read (data flow through the item document) | design.md §Storage envelope; namespace `markers` verified FREE (grep over internal/ + cmd/ + web/src/lib: zero Go/TS consumers today) | verified — but see Q3 (reader/writer seam untested as a pair) |
| E9 | 4.1 envelope → 6.1 watched reader (second reader) | watched.go:49-63 (`episodeWatched` reads ffprobe only today; 6.1 adds the markers arm AFTER the chapter attempt) | verified — same Q3 note |
| E10 | 3.1: ffprobe drift drops `markers` beside `streams`; parsed-unchanged carries verbatim | `derivedCarry` copy-EXCEPT-drop, key-set-driven (run.go:558-581): unknown namespaces ride verbatim by construction; drop via `reserved["streams"]=true` under `dropStreams` :570-575; episode path :529 `dropStreams=baseChanged(...)`, series path :472 `nextSeriesState` always false | verified — "one line beside streams" mechanically sound; markers ≡ streams lifecycle on both carry paths (see Notes) |
| E11 | two-sided golden fixture: Go half (real projector) + SPA half (real classifier) | Go: sections_golden_test.go:85-105 calls `projectChapters(probe)` :92; SPA: skipSections.test.ts imports `../../../internal/stream/testdata/golden/sections_chapters.json` :125, classifies `expected_sections` :144-149 | verified — but 2.2's Go amendment must extend the loop past bare `projectChapters` to the merged projection; and see **Q2** (web_defensive collision) |
| E12 | SPA consumes served sections: `skipSections(descriptor.sections)` → SkipChip → seek | Player.tsx:181-182 (useMemo over descriptor.sections), SkipChip mount :462, handleSkip :404-413 | verified — zero-code claim holds; api.ts `kind: string` needs no type union change |
| E13 | 5.1 flip → embedded bundle: dist regen | task 7.1 duty (npm run build + dist check + knob-off re-run) | verified — the flip reaches the served bundle only via 7.1 (owned) |
| E14 | 6.1 watched floor → frontier: `episodeWatched` folded in `projectEpisodes` → orchestrator Watched | watched.go:49/:67; sole live caller playback.go:491 (the sweep serial loop) | verified — blast radius is exactly the packaging frontier the spec delta describes |
| E15 | INV6 law ↔ its assertions: doc.go amendment (2.1) ↔ never-produce wording in media_test.go:246-249/:275, sections_golden_test.go:41, fixture web_defensive note | grep-verified | wording goes stale in files 2.1/2.2 already own — Notes + Q2 |

No planned cycles: group order 1→7 is a DAG (1.1→4.1; 2.1→2.2→5.1→7.1; 3.1, 6.1 independent). 4.1's joint pass can call `Describe` because 2.1 lands earlier in group order (relevant to Q3's recommendation).

---

## 2. Check 1 — Wiring coverage (does some task own BOTH sides of every wire?)

**Verdict: PASS with questions (Q1, Q2).**

| Seam | Write/in side | Read/out side | Owned? |
|------|--------------|---------------|--------|
| detector core → sweep | 1.1 (contract Downstream names 4.1) | 4.1 ("imports only") | YES — version read broken per Q1 |
| sweep → store doc["markers"] | 4.1 (decode→set→marshal→PutItem, precedent E5) | 2.1 projector (E6), 6.1 watched (E9), 3.1 carry (E10) | YES — all three readers tasked |
| projector → descriptor | 2.1 (merge at :104) | zero-touch (decision_log.go:95 sole call site) | YES |
| descriptor → SPA | server (kind value "marker") | 5.1 flip + 2.2 api.ts comment; `kind: string` so no type change | YES — but Q2's third fixture site unowned |
| fixture two-sided | 2.2 (Go half count+consumption, SPA count) | 5.1 (expected_skip update) | YES both halves |
| watched floor → frontier | 6.1 (fold after chapter attempt) | consumers unchanged (projectEpisodes shape untouched) | YES |
| knob → janitor | 4.1 (envBool default false + registration) | janitor.go off-position contract (used, not edited) | YES |
| SPA source → served bundle | 5.1 | 7.1 dist regen | YES |
| drift → re-detection | 3.1 drop set | 4.1 candidate gate (v ≠ version re-enters) | YES — both sides tasked, gates compose |

No orphan nodes: every new file is imported/registered/called by a tasked edge; `internal/segments`' only consumer is 4.1 (E1), the sweep registers into the live janitor loop (E3/E4).

## 3. Check 2 — qa seam coverage

**Verdict: PASS WITH GAPS (Q3, Q5).**

- Strict-lane shape: both @qa tasks (1.1, 4.1) carry non-empty qa: lists naming `tests/...::node` entries — register-shape compliant.
- Joint coverage of the dispatch-named joints: consensus honesty → `TestDetectHonestAbsence` + `TestDetectMiddleRepeatDiscarded` (1.1 qa:); candidates-first + context cap → `TestSegmentsSweepNewEpisodeConverges` + `TestSegmentsSweepSingleCandidateWithContext` (4.1 qa:); write-on-attempt → `TestSegmentsSweepWindowFailureStampsEmpty` (failure arm only — success-but-empty arm unnamed, Q5); drift re-entry → 3.1 duty `-run 'Carry|Drift'` matches the existing precedent `TestFfprobeDriftKeepsEnrichmentDropsStreams` (carry_test.go:250) plus the new case; knob-off → `TestSegmentsKnobOffRegistersNothing`; byte-identity → composition of 2.1's absent-namespace unit test + golden neutrality (adequate; no direct descriptor-byte test — acceptable, the composition is exact).
- Tier-1 joints (real instances, module A output satisfies module B contract): (a) the two-sided golden fixture — Go half feeds the REAL projector, SPA half runs the REAL classifier over the SAME expected_sections (E11) — a genuine Tier-1 for projector↔classifier; (b) 4.1(e)'s PATH-stubbed ffmpeg joint pass proves shell→core→store composition, with the ruled prod-only fallback pinned in contract 4.1.
- Gap (Q3): the envelope is a three-parser namespace (sweep marshal, projectMarkers, watched reader) whose field agreement is pinned only in design prose; no planned test round-trips a REAL Detect-produced envelope through marshal→store→reader. The golden vector's envelope is hand-authored; the joint pass never reads back.
- Gap (Q5): two spec scenarios unnamed in the qa floor (success-but-empty stamp; cap progression across passes). Contract 4.1 explicitly calls the qa: list "the floor" and the prose adds "doc-only grouping/gating/cap tests", and the duty `-run 'TestSegments'` would run them if authored — but the strict lane's mandate is that the joints are NAMED.

## 4. Check 3 — Complexity / blast radius

**Verdict: PASS (one contained exception → Q2).**

- Edges per module: `internal/stream` 4 edges (E6/E7/E11/E15), `cmd/mellifera` 5 (E1-E5, E9, E14), `internal/scan` 1 (E10), SPA 4 (E11-E13), store/janitor zero-edit (used via existing API). Densest module is cmd/mellifera; the sweep contract splits helpers per stage with a complexity budget pinned (funlen 60/40, gocognit 15) — budget pre-acknowledged.
- Edges landing in files NO task touches: none that require edits. Verified zero-touch landings: decision_log.go:95 (sole Describe caller — merge happens inside Describe), Player.tsx sections row :493 renders all sections unfiltered (F3 side effect real, code-free), handleSkip's completed-write keys on the classified SkipKind `credits` (:410-413 — marker-credits rides the completion write with zero code), `projectEpisodes`' shape untouched (E14), janitor.go used-not-edited, android/ TV app has ZERO sections consumers (grep clean — the "TV-app changes" Non-Goal verified safe).
- Hidden-scope site: the golden fixture's `web_defensive` block — inside file N13 (owned by 2.2) but a site NO task names, and 5.1's flip breaks its marker row (Q2).
- Docs blast radius: `docs/project_structure.md:605` describes skipSections as chapter-only (drifts at 5.1); api-reference carries no sections-kind enum claim (grep clean). Docs actualization is the loop's close-order @wf-docs step, not a plan task — consistent with loop conventions, not a plan defect.
- Dependency spot-checks (dispatch item 4): ALL verified — QueryItems viewer idiom (items.go:102 + browse_wiring.go:277), derivedCarry key-set behavior (run.go:558-581, copy-except-drop so unknown namespaces carry verbatim), envBool (main.go:1550, default-false family :896/:900), janitorTask shape + off position (janitor.go:17-19/:49) + boot (main.go:767-768), golden loop (sections_golden_test.go:65-105, `want 7` :66), classifier line (skipSections.ts:37 exactly), PutItem doc-write shape (playback.go:714-723), recsInterval precedent (recs_janitor.go:23), defaultFFmpeg (service.go:27), creditsStartSeconds/episodeWatched (:84/:49). Bench-annex constants match the design's frozen block value-for-value (l1 6.0, min 30, gaps 3, frac 0.75, margins 45, window 300, slack 15, cap 6, TTL 10 min).

---

## 5. Numbered questions (recommended answers; the human decides)

**Q1 — `currentVersion` cannot cross the package boundary as pinned (compile-blocking at the 1.1↔4.1 seam).**
Contract 1.1 (contracts/1.1-detector-core.md) pins three things at once: "Exported surface is EXACTLY the four symbols" (:29-33), "`currentVersion` is an unexported const beside Detect" (:41-42), and "task 4.1's shell reads it for the candidate gate and stamps it on every write" (:42). design.md:89-90 repeats the unexported+read pairing. In Go an unexported identifier is package-private: `cmd/mellifera` (package main) cannot read `internal/segments`' unexported const — task 4.1 cannot compile against 1.1 as pinned, and the candidate gate + write stamp (the envelope's `v`) are exactly the code that needs it.
**Recommended answer:** export the version — `segments.CurrentVersion` (const) or an exported `CurrentVersion() int` accessor — and amend contract 1.1's "exactly the four symbols" pin plus proposal.md's "≤ 4 exported symbols" to five (still well under the house ≤ 8). Keep the value at 1. Planner's amendment at GATE 1; do not leave it to the coder (it changes a pinned contract).

**Q2 — task 5.1's verify goes red as planned: the golden fixture's `web_defensive` block is a third fixture site no task owns.**
Evidence: `sections_chapters.json` web_defensive carries `{kind:"marker", title:"Intro", start:0, end:90}` with expected_skip null — pinned null BY KIND (block note: "the projection never produces these kinds (marker is reserved, v1)"); skipSections.test.ts:170-177 asserts `classifySkipSection(section)` is null for EVERY defensive row. After 5.1's flip the guard admits `marker`, and `"Intro".trim().toLowerCase() === "intro"` is in INTRO_TITLES (skipSections.ts:30) — the row classifies as intro and the defensive assertion fails, so `(cd web && npx vitest run src/lib/skipSections.test.ts)` in 5.1's duty cannot exit 0. Tasks 2.2/5.1 name only the vectors[] marker vector and its expected_skip; the defensive row, the block note, the it() description (:170), and the Go-side comment sections_golden_test.go:41 are unowned. (The intro-kind defensive row survives — kind "intro" still refuses post-flip; only the marker row breaks.)
**Recommended answer:** fold the web_defensive amendment into 5.1 (which already lands "as one commit so the two-sided fixture stays green"): keep the row marker-kind but re-title it to a non-lexicon string (e.g. "Cold Open") so it stays null honestly under the flipped guard, and re-scope the block note + it() description to "shapes the classifier still refuses" (the kind-guard pin becomes the title/shape guard for marker-kind); amend sections_golden_test.go:41's stale "(marker is reserved, v1)" wording in 2.2, which already edits that file.

**Q3 — qa Tier-1 gap: no real-envelope round-trip through the readers; the writer↔reader field-name seam is held by prose only.**
Evidence: the envelope shape (`v`, `segments[]{start,end,kind,matches}`) is pinned in design.md:107-113 prose; three parsers consume it — the sweep's marshal (4.1), `projectMarkers` (2.1), the watched reader (6.1). The planned Tier-1 pieces stop short of the pair: 4.1(e)'s joint pass writes envelopes but never reads them back through a reader; 2.2's golden vector envelope is hand-authored, not Detect output; 2.1/6.1 unit tests use synthetic docs. A field-name or type drift between writer and readers would pass every planned test while serving wrong sections or flooring watched incorrectly.
**Recommended answer:** one added assertion inside 4.1(e)'s existing joint pass (no new test file): after the pass writes an envelope, decode the row and run the stored doc through `Describe`, asserting the projected marker section equals the detected Segment (kind/start/end round3; envelope fields absent). Order-compatible — 2.1 lands before 4.1 in group order. If the planner prefers, the same round-trip may live in 2.1's media_test using a hand-built doc, but the joint-pass form is the stronger Tier-1 (real Detect output end-to-end).

**Q4 — the knob-off byte-identity claim is over-broad against the design's own serving semantics.**
Evidence: skip-detection spec delta ("Detection knob ships off", scenario "Default-off invocations and descriptors"): knob unset ⇒ "descriptors for all items are byte-identical to a server without the change"; design.md Goals: "OFF means byte-identical to pre-change". But design.md Migration: "Rollback: unset the knob (stored envelopes are inert — the projector serves them, so a full rollback also removes serving; envelopes in documents are harmless residue)" — the projector is unconditional, so on a server that ran with the knob ON and later unset it, stored envelopes STILL project marker sections: descriptors are NOT byte-identical to a change-less server. The claim holds only where detection never ran.
**Recommended answer:** scope the spec scenario (and the design goal sentence) to servers where no markers envelope exists ("no sweep task is registered, no ffmpeg invocation runs, and items with no stored markers namespace serve byte-identical descriptors"), keeping the projector unconditional — gating projection on the knob would contradict the "stored once, served forever" goal and the migration paragraph. If the human prefers knob-off to also freeze serving, that is a design amendment (the projector reads the knob), not a wording fix.

**Q5 — the qa floor is narrower than the spec's joint set: two scenarios have no named test.**
Evidence: (a) skip-detection "A candidate without consensus is stamped empty" (:65-68) — the FAILURE arm is named (`TestSegmentsSweepWindowFailureStampsEmpty`) but the success-but-empty arm (Detect returns nothing ⇒ the shell still stamps empty current-v; without it write-on-attempt silently degrades to write-on-success) is unnamed; (b) "A series with more candidates than the cap SHALL progress across passes" (:119-120) and the candidates-first fill — 4.1's prose says "doc-only grouping/gating/cap tests" but the qa: list (tasks.md:27) names neither. The duty `-run 'TestSegments'` runs whatever exists, but the strict lane's @qa mandate is that the joints are named; the qa: list is what the register enforces and the reviewer re-runs.
**Recommended answer:** add two names to 4.1's qa: list — e.g. `TestSegmentsSweepNoConsensusStampsEmpty` and `TestSegmentsSweepCandidateCapProgressesAcrossPasses` — or, if the planner judges the doc-only prose sufficient, record that ruling explicitly in tasks.md (a conscious waiver, the human's to make).

---

## 5a. Amendment confirmation sweep (re-run 11 Dec — the amended surface + new material only)

The planner adopted all five questions with the recommended answers. Verified in the amended artifacts (answered questions stay answered — nothing re-discovered):

| Q | Amendment verified at | Verdict |
|---|----------------------|---------|
| Q1 | tasks.md 1.1 ("the exported CurrentVersion (the shell reads it across the package boundary)"); contract 1.1 :29-34 (five symbols enumerated incl. CurrentVersion), :41-43 ("EXPORTED const beside Detect — the sweep shell must read it across the package boundary"), :64 ("beyond the five"), :71 ("(5 here)"); design.md :51 (≤ 5), :91-94 (exported, cross-package rationale), :155 (gate `v != segments.CurrentVersion`), :258 (CurrentVersion bump); proposal.md :64-65 (≤ 5 + named fifth); contract 4.1 :38/:50 (gate + stamp at `segments.CurrentVersion`) | ADOPTED — the compile contradiction is gone; no leftover four-symbol or lowercase-currentVersion pin in any plan artifact (grep-clean; remaining hits are this record's own historical findings) |
| Q2 | tasks.md 2.2 ("amend the web_defensive wording in sections_golden_test.go … its retitle to a non-lexicon title lands in task 5.1"); tasks.md 5.1 ("retitle the fixture's web_defensive marker section to a non-lexicon title (e.g. \"Cold Open\" — its current title would classify after the flip; expected_skip stays null), amending its it() description in skipSections.test.ts to match"); design.md fixture-count paragraph (the by-kind pin named, retitle + both-half wording assigned) | ADOPTED — the guaranteed-red verify is cured; split exactly as recommended (Go wording in 2.2, retitle + it() in 5.1) |
| Q3 | contract 4.1 (g) + tasks.md 4.1: the joint pass "carries one Tier-1 assertion order-compatible with task 2.1 (the projector lands first): the envelope the pass writes round-trips through Service.Describe into the projected marker section" | ADOPTED — closes the dangerous direction with real instances (Detect output → marshal → PutItem → Describe → projected section). Residual accepted: the 6.1 watched-reader direction stays synthetic-doc-tested; its drift failure mode is inert/conservative (credits floor silently absent, chapter facts unaffected, never false-watched) — the projector was the wrong-serving direction |
| Q4 | specs/skip-detection/spec.md :139-143 (requirement re-scoped: "on a server where the knob was never enabled no envelope exists to project … (a projector serves any envelope stored earlier by the marker-projection requirement's own law, not the knob's)") + :149-151 (scenario WHEN guards on "no markers envelope exists in its store (the knob was never enabled)"); design.md :38 ("OFF on a never-enabled server means byte-identical"); migration :253 coherent with it | ADOPTED — spec now matches the projector-unconditional serving law the migration paragraph already described |
| Q5 | tasks.md 4.1 qa: list now SEVEN named tests incl. `TestSegmentsSweepNoConsensusStampsEmpty` + `TestSegmentsSweepCapProgressesAcrossPasses`; prose "the five sweep laws" enumerates both; contract 4.1 (a)-(g) relettered consistently ((d) consensus-empty, (e) cap progression, (f) knob-off, (g) joint pass); the doc-only prose phrase dropped "cap" | ADOPTED — qa floor now covers the full spec joint set; names consistent between contract and qa: list |

Also verified: task ids 1.1–7.1 unchanged, duties unchanged, register grammar intact (coordinator ran validate --strict = VALID; qa: entries all `tests/...::node`-shaped), group order still the DAG.

**Residuals (P3 cosmetic, non-blocking — no verify can go red on these):**
1. The fixture's web_defensive `note` string ("The projection never produces these kinds (marker is reserved, v1)…") is named by no task; after 5.1's retitle + it() amendments it reads stale. Recommendation: amend the note string in the same 5.1 edit that retitles the row (sitting distance zero), or let GATE 2 review flag-and-fix it.
2. design.md's SPA-scope section header still reads "four touched files (A-Q6)" — the touched-site count is now six (the fixture paragraph below the header enumerates the additions). Documentary staleness only; the binding scope lives in tasks.md.
3. (pre-existing, unchanged) api.ts:327 vs the actual :326 line drift — symbol-anchored, harmless.

## 6. Notes (non-question findings)

- **api.ts line drift:** plan/design say "api.ts:327"; the kind comment sits at **:326** (`kind: string; // "chapter" in v1; "marker" reserved, never produced`). Harmless — G2 anchors on the symbol; the amendment content is exactly as described.
- **Stale never-produce wording inside already-owned files:** `media_test.go:246-249` (TestSections doc comment "the marker kind is never produced in v1") and the :275 Fatalf message — the ASSERTION itself stays true post-change (chapter-only inputs project chapter-only), only the wording goes stale; fold the amendment into 2.1, which already adds tests to that file. The fixture web_defensive note and sections_golden_test.go:41 are covered under Q2.
- **Series-path carry nuance (consistent, no action):** `nextSeriesState` (run.go:455-473) carries with `dropStreams=false` unconditionally — markers ≡ streams lifecycle holds on BOTH carry paths (markers drop exactly where streams drops: the episode tier-B path :529). Task 3.1's "beside streams" preserves the equivalence; the spec's drift scenario maps to the episode path.
- **F3 side effect verified real:** Player.tsx:493 renders ALL served sections as click-to-seek buttons (no kind filter) — marker sections will appear titled "intro"/"credits"; accepted by design, zero code, closed vocabulary guarantees human-readable titles.
- **Docs ownership:** project_structure.md:605 skipSections wording + any descriptor-kind doc mention drift at 5.1/7.1; actualization belongs to the loop's close-order @wf-docs step (not a tasks.md omission).
- **Resolution log:** 11 Dec — the human adopted ALL FIVE questions with the recommended answers (amendment landed; confirmed in §5a). Q1 → exported `segments.CurrentVersion` (fifth symbol); Q2 → web_defensive retitle "Cold Open" in 5.1 + Go wording in 2.2; Q3 → Tier-1 round-trip assertion in 4.1(g); Q4 → scenario re-scoped to never-enabled servers, projector stays unconditional; Q5 → both tests named in 4.1's qa: list. Frontier: empty; residuals 1–3 above documented.

## 7. Coverage verdict summary

| Check | Verdict | Blockers |
|-------|---------|----------|
| Wiring coverage | PASS | none — Q1/Q2 adopted and verified (§5a) |
| qa seam coverage | PASS | none — Q3/Q5 adopted and verified (§5a) |
| Complexity / blast radius | PASS | none — Q4 adopted and verified (§5a) |

Overall (post-amendment): **sound** — frontier empty of numbered questions; three P3 cosmetic residuals documented (§5a), none able to redden a verify or block a task.
