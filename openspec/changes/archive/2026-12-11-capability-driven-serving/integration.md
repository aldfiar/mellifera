# Integration Audit — capability-driven-serving

Surveyor: @wf-surveyor · 2026-12-10 · READ-ONLY audit of the authored plan. The surveyor recommends, never decides.

## Grounding basis

- Tree: worktree `capability-driven-serving`, branch `feature/capability-driven-serving` @ f9a1f36 (churn fix archived underneath as `2026-12-10-fix-hourly-repack-churn`; the plan is grounded against exactly this base per design.md Context).
- Live map: `wf index query status` → `MAP: f9a1f36 … CURRENCY: CURRENT`, BACKENDS: python-graph. The map carries file-level rows for all 725 files (go 480, kt 109, ts/tsx 128…) but symbol defs/callers only for python (36 symbols); no `sg` binary on PATH. Go/TS/Kotlin symbol evidence below is live `grep` over the worktree per the map's own miss wording ("not in map; grep source to confirm") and code-search's sanctioned fallback — precision noted: grep callers lists are complete for this repo's naming discipline (seam names are unique strings).
- `wf index surface` → `.tmp/.dep_surface.json` maps PYTHON distributions only (root key `pillow` v11.2.1). No Go module rows — the surface cannot confirm or contradict the proposal's untouched-Go-package assumptions (§Surface cross-check).

## The planned integration graph

Nodes are new/touched symbols; line anchors verified live at f9a1f36 (plan anchor → verified reality marked ✓ or drifted).

### New nodes

| Node | Plan task | Grounding |
|---|---|---|
| `internal/stream/caps.go` — `Caps`, `ParseCaps`, floor rule + cover/veto methods | 1.1, 1.2 | new file; package beside PackGate (classification.go:115); current package-level exports = **7** exactly (Classify, PackGate, GateOpen, Class, Gate, Build, Service) — plan's "7 → 9" premise verified |
| `web/src/lib/playerCaps.ts` (+ `.test.ts`) — once-per-session memo | 3.3 | new file; probe hoist source verified: `MediaSource.isTypeSupported` at web/src/components/playback/Player.tsx:217 ✓ |
| `android/.../diag/` token serializer (beside CapabilitySnapshot.kt) | 4.1 | CapabilitySnapshot.kt + DecoderRow table verified in android/src/main/java/tv/mellifera/diag/ ✓ |
| `cmd/mellifera/payload_law_test.go` | 6.1 | new file, package main |
| `internal/itest/capability_ratchet_joint_test.go` | 6.3 | new file |

### Touched nodes (all verified at f9a1f36)

| Node | Task | Verified anchor |
|---|---|---|
| `Service.Pack` +: build mode | 5.1 | internal/stream/pack.go:53 — currently `(ctx, itemID, absPath, ffprobe, voiceovers)`, no mode ✓ |
| descriptor composition honesty projection | **unowned — Q2** | internal/stream/describe.go:94 `Service.Describe(itemID, doc)`; judge at describe.go:208 ✓ |
| `Deps.Playback` / `Deps.Play` widen `caps []string` | 3.1 | internal/api/router.go:35, :39 ✓ (exact lines) |
| `itemPlayback` + `itemPlay` caps parse | 3.1 | internal/api/playback.go:111, :186 ✓ |
| `Deps.PackItem` trailing `transcode bool` | 3.2 | internal/enrich/enrich.go:53 ✓ exact |
| `enqueueStreamsTask`/`laneTask`/`workStreams` carry the flag | 3.2 | streams.go:42, :49, :108 (plan cites :80 — drifted, Q5), :132 ✓ |
| `EnqueuePack` :68, `EnqueuePackRepack` :77, `EnqueuePackUrgent` :90 (plan cites :81 — drifted, Q5), `EnqueuePackUrgentRepack` :100 | 3.2 | ✓ |
| knobs + payload law + seven PackGate seams | 5.2 | main.go:859 envBool ✓, :420 PackItem closure ✓, :424 logPackGate ✓ (knob-free), :542/:551 closures ✓, :700 newSweep ✓; playback.go packOnPlay :66, legacyRepackOnPlay :93, retryFailedPack :132, newPlayClosure :161, packGateRefusal :184-185, logPackGate :195, gate map :688, episodeFromDoc :713 — **all seven PackGate seams exact** (:100, :139, :185, :688, :718, describe.go:208, main.go:424) ✓ |
| descriptor GET ratchet decision | 5.2 | `playbackDescriptor` at cmd/mellifera/decision_log.go:50; consumes `mediaSvc.Describe` at :68 — caps threading here is implied by 3.1+5.2 but unnamed (see Q2 note) |
| SPA caps on both verbs + dist regen | 3.3 | api.ts playback URL builder :1153, `playItem` :1638 ✓; Player.test.tsx exists ✓ |
| TV serializer + Api.kt caps + direct lane | 4.1, 4.2 | Api.kt playback :97 / play :107 (plan cites :96/:106 — off-by-one, cosmetic); `isHls = mode == "hls"` at player/Media3Controller.kt:40 ✓ (plan cites :35-40, path is `player/` not `playback/`); five states at state/Playback.kt:21-52 ✓ |
| itest harness mirrors | 6.2 | mirrors verified below (Blast radius) — named list incomplete (Q3) |

### Planned edges (data flow)

1. **Browser caps → descriptor**: Player.tsx probe (:217) → playerCaps memo → `caps` on api.ts playback (:1153-builder) + `playItem` (:1638) → `itemPlayback` (:111) raw tokens → `Deps.Playback` caps → `playbackDescriptor` → `Describe` (+caps, Q2) → floor rule → client-relative wire answer (values only; response shape unchanged).
2. **TV caps → both verbs**: CapabilitySnapshot/DecoderRow → new serializer → Api.kt :97/:107 `caps` → same server path.
3. **Play-verb payload law**: caps → `itemPlay` (:186) → `Deps.Play` → `newPlayClosure` (:161) → packOnPlay/retryFailedPack/legacyRepackOnPlay judge ratchet posture (codec source Q4) → enqueue adaptation onto `EnqueuePackUrgentRepack` (:100) with the payload bit → `laneTask{force, transcode}` (:49/:108) → `workStreams` (:132) → `Deps.PackItem` verbatim → main.go:420 closure → `mediaSvc.Pack` (:428) build mode → 5.1 transcode branch (libx264 / copy-aac-or-aac) → publish record carries mode; publish + progress lines carry mode.
4. **Descriptor ratchet**: `playbackDescriptor` (decision_log.go:50) → complete remux build + HEVC codecs + hevc-lacking caps + knob → `EnqueuePackRepack` (:77) with bit, lease-absorbed, old build still answered.
5. **Never-encode law**: sweep main.go:700 → `sweepFrontier` (:377)/`sweepIntegrity` (:654) → `EnqueuePack`/`EnqueuePackRepack` pass remux default unconditionally; gate map :688 + episodeFromDoc :718 judge Packable facts-only.
6. **Knob**: `MELLIFERA_STREAM_TRANSCODE` (envBool :859) → ratchet arm + build-time posture (`packGateRefusal` :185 judges a transcode job by the transcode knob); job-start line :424 stays knob-free.
7. **Harness mirrors**: 6.2 re-shapes the itest closures to the widened seams (churn-fix lesson).

## Check 1 — Wiring coverage

Verdict per seam: (a) production call-site task, (b) test task, (c) itest mirror task.

| Seam | (a) prod task | (b) test task | (c) mirror task |
|---|---|---|---|
| Caps/ParseCaps (new) | consumers: describe.go **unowned (Q2)** | 1.1 (TestCaps*, sync pin) | n/a (server-internal) |
| Floor rule | **unowned (Q2)** | 1.2 + 2.1 (monotone property) | n/a |
| api caps param + Deps widen | 3.1 + 5.2 (main.go:542/:551, decision_log.go:50) | 3.1 (TestPlaybackVerbs :41, TestPlayGateRefusal :312 — anchors ✓) | 6.2 (named) + **3 unnamed files (Q3)** |
| enrich payload flag (4 seams + laneTask + workStreams) | 3.2 + 5.2 (main.go:542/:551/:700) | 3.2 (TestStreamsLane :88, TestEnqueuePackUrgent :678, TestWorkStreamsForcedRebuild :638 — anchors ✓) | 6.2 (named files cover all EnqueuePack* mirror sites except transitive harness consumers — OK) |
| PackItem closure widen | 3.2 (deliver) + 5.2 (main.go:420) | 3.2 + 5.2 (TestPackItemGateRefusal :243) | 6.2: mirrors at playback_capability_gate_joint:90, pack_manifest_audio_joint:375, qa_playback_harness:167 (all named ✓) |
| Service.Pack build mode | 5.2 (main.go:428) | 5.1 (TestPackTranscodeBuild, TestPackFlowLog) | 6.2: direct `.Pack` mirrors at eviction_joint:78, pack_manifest:383, capability_gate:94, qa_playback_harness:167, qa_streams_joint:140 — all five in named files ✓ |
| cmd payload law + knob | 5.2 | 5.2 (six named tests verified present: :84, :175, :243, :310, :469, :34) + 6.1 | eviction_shell:314/:358 + eviction_joint:253 evPlayClosure named ✓; cmd-package test literals (descriptor_missing_test.go :98/:123/:142/:161, suppression_test.go:118) break at compile and are reached by 5.2's package-wide duty ✓ |
| SPA caps | 3.3 (self-contained) | 3.3 (playerCaps.test + Player.test param case) | n/a |
| TV caps + direct lane | 4.1 + 4.2 (self-contained; reduce law untouched) | 4.1 (CapabilityTokensTest) + 4.2 (DirectLaneTest) | n/a (TV↔server is runtime; see Check 2 joint (c)) |
| Ratchet lifecycle | 5.2 (enqueue seams) + 5.1 (lane branch) | 6.3 (Tier-1 joint over the real lane + harness api server) | 6.2 |

**Verdict: one orphan node** — the descriptor composition change (describe.go:94 Describe gaining caps / applying the floor rule + client-relative projections) is required by 2.1's passing tests and by edge 1, but **no task names internal/stream/describe.go or the Describe signature** (Q2). Everything else carries an (a)+(b) pair; (c) has the Q3 gap.

## Check 2 — QA seam coverage (the four cross-module joints)

| Joint | Coverage | Verdict |
|---|---|---|
| (a) api↔stream caps flow (raw tokens → ParseCaps → floor → wire answer) | 6.3 rides the harness api server (api.New with real closures — the pbWorld/pmaServer pattern) + the real lane end-to-end; 2.1 pins stream-side shapes; 3.1 pins raw-token pass-through at the handler seam | COVERED (6.3 is the Tier-1 joint) |
| (b) enrich payload ↔ lane mode | 3.2 lane-side payload cases + 5.1 build-mode branch + 6.1 decision-side law tests + 6.3 end-to-end | COVERED |
| (c) TV tokens ↔ server vocabulary | 4.1 pins the TV serialization table; 1.1's TestCapsVocabularyMatchesClassify pins the server vocabulary to Classify. The cross-language joint itself (TV string accepted by server) is not machine-testable in-repo; 6.3 can pin server acceptance of the TV-shaped token string | COVERED with note — recommend 6.3 use the TV-shaped string as one of its caps fixtures (prose suggestion, no plan change required) |
| (d) SPA caps ↔ api | 3.3 client-side (memo + param-riding) + 3.1 server-side param acceptance | COVERED |

**Verdict: no bare seam.** 6.1 + 6.3 cover the joint matrix; the (c) note is a fixture suggestion.

## Check 3 — Complexity / blast radius

- **internal/stream package-level exports**: verified 7 today (§grounding); plan moves to 9 (Caps, ParseCaps). **Q1**: design.md Interfaces spells `func CapsFloor` (exported) consumed "by the play closure" — a third export, making 10 and contradicting task 1.1's "7 → 9 only".
- **EnqueuePack* widen — ALL callers enumerated** (grep complete): production = main.go:542 (EnqueuePackRepack), :551 (EnqueuePackUrgentRepack), :700 (EnqueuePack + EnqueuePackRepack into newSweep), + closure params playback.go:66/:93/:132/:161/:358/:377/:654 and decision_log.go:50. Tests: enrich streams_test.go (7+ direct call sites), urgent_lane_test.go (:80/:96/:107/:113/:117/:125), playback_churn_repro_test.go (:63/:69), playback_gate_test.go, descriptor_missing_test.go (4 literals), suppression_test.go:118 — all inside 3.2/5.2/6.1 package-wide duties. itest: every mirror site is in a 6.2-named file OR consumes the named harness mirrors transitively (qa_broken_build_sweep_test.go:42 rides `pbEnqueueRepack`; reheal_eviction_joint_test.go:53 rides `pbEnqueueUrgentRepack` + pmaServer — transitive, no edit). **Covered.**
- **Deps.Playback/Play widen — ALL constructors**: cmd main.go:542/:551 (5.2); api package tests (3.1); itest closures at qa_playback_harness:136, playback_capability_gate_joint:115/:131, pack_manifest_audio_joint:402/:405, eviction_joint:254 (all named in 6.2) — **plus playback_unblock_joint_test.go:109, qa_pairing_joint_test.go:82, tv_unblock_joint_test.go:134, NOT named by any task (Q3)**.
- **PackItem/Service.Pack widen**: every constructor/caller accounted (table above). **Covered.**
- **Hidden scope**: describe.go (Q2) is the one file whose planned edit lands in no task's named scope. decision_log.go:68 (caps threaded into the Describe call) sits inside 5.2's package but is unnamed in its prose — recommend naming it (part of Q2's resolution).
- Edge density: cmd/mellifera carries the most edges (7 seams + 2 closures + knob + law) — matched by 5.2's `@audit` annotation ✓. No planned cycle: the graph is a DAG client→api→cmd→enrich→stream(lane).

## Surface cross-check (duty 4)

`wf index surface` writes python-distribution data only (pillow 11.2.1; provenance tools/wf/index.py). It lists no Go modules, so it can neither confirm nor contradict the proposal's dependency assumptions. Fallback evidence (grep import graph): the untouched packages (`internal/scan`, `internal/orchestrator`, `internal/store`, `internal/refusal`) receive no planned edit; orchestrator is consumed read-only by cmd (episodeFromDoc → orchestrator.Episode, orchestrator.Repacks, orchestrator.IntegrityItem). **No contradiction found.**

## DAG / group-order sanity (duty 5)

Authored order 1→2→3→4→5→6 expresses every constraint found: 1.2 → 2.1 (rule before its tests); 3.1+3.2 → 5.2 (widened Deps/enrich seams before the cmd threading compiles); 5.1+5.2 → 6.1/6.2/6.3; 6.2 after all widenings; 3.3 and 4.x independent. One conditional: **2.1 depends on Q2's owner landing the describe.go consumption first** — if Q2 is resolved by extending 1.2, order holds as authored; if by a new task, it must precede 2.1. No hidden cycle.

## Numbered questions (recommended answers; the human decides)

**Q1 — CapsFloor's export spelling contradicts the 7→9 budget.** design.md Interfaces spells `func CapsFloor(...)` (package-level, i.e. exported) and has it "consumed by … the play closure" (cross-package → must be exported); task 1.1 claims exports move "7 → 9 only" (room for exactly Caps + ParseCaps). *Recommended answer:* keep the floor package-private (`capsFloor`) and expose the play-side judgment as Caps methods + a Service method (methods are the design's own carve-out — Q4's seam) — count stays 9; if a package-level CapsFloor is preferred, amend the 1.1 claim to 10 (still inside the WARN band) and say so in 1.1.

**Q2 — No task owns the descriptor composition change (wiring-coverage orphan).** The client-relative descriptor (edge 1; AC-1/2/5/6) requires describe.go:94 `Service.Describe` to gain caps and apply the floor rule — but no task names internal/stream/describe.go or the Describe signature; 1.2 scopes "no other stream file changes" (1.1's clause) to caps.go, and 2.1 is tests-only. A 2.1 runner cannot make its duty green without editing an unnamed file (HALT per scope rule). *Recommended answer:* extend task 1.2's scope to include the describe.go composition + the Describe caps parameter (same package; rule + its one consumption point land together), and name decision_log.go:68's caps threading in 5.2's prose. Alternative: a new task 1.3 owned by the same group, ordered before 2.1.

**Q3 — Task 6.2's named mirror list misses three Deps.Playback closure mirrors.** Widening `Deps.Playback` breaks the anonymous closures at playback_unblock_joint_test.go:109, qa_pairing_joint_test.go:82, tv_unblock_joint_test.go:134 — none is in 6.2's named files; 6.2's duty (`go test ./internal/itest/ -run TestPlaybackRoundTrip`) compiles the whole package, so a strict runner HALTs on an unnamed file instead of editing it. *Recommended answer:* add the three files to 6.2's prose (or one clause "any internal/itest file the widened signatures break").

**Q4 — The cmd-side HEVC judge has no named cross-package seam.** Tasks 5.2/6.1 judge "pack codecs contain hevc via the describeCodecs source", but `describeCodecs` is unexported (describe.go:152) and cmd/mellifera cannot reach it; no task names the exported carrier. *Recommended answer:* one new Service method on `*stream.Service` (e.g. a PackCodecs(doc)-shaped method or the extended Describe answer) — a method per the design's own budget carve-out, named in 5.2's prose; alternatively the play closure judges from a Describe call's codecs (heavier: integrity/stat work on the play path).

**Q5 — Stale line anchors in tasks.md 3.2 (and two cosmetic cites).** laneTask is at streams.go:108 (task says :80) and EnqueuePackUrgent at :90 (task says :81); Api.kt playback/play are at :97/:107 (tasks say :96/:106); packGateRefusal's def is :184 (task says :185). All seams are unambiguous by name; every other anchor checked is exact (all seven PackGate seams, enrich.go:53, streams.go:68/:77, router.go:35/:39, playback.go:66/:93/:132/:161/:195/:688/:718, main.go:420/:424/:700/:859, describe.go:208, describe_honesty_test.go:26, api tests :41/:312, Player.tsx:217, Media3Controller isHls). *Recommended answer:* correct the four numbers at the allowed title/prose edit window before register; orientation-only, no behavior impact.

## Resolutions

(recorded by the wf-planner amendment pass, 2026-12-10 — the surveyor recommends, never decides; all five recommended answers applied, none amended differently.)

- **Q1 — APPLIED as recommended.** The floor rule stays package-private: design.md Interfaces now spells `capsFloor` consumed only in-package by the descriptor composition (the play-side judgment rides Caps methods + the Q4 Service method), and task 1.2's prose renames the rule accordingly. Package-level exports stay 7 → 9; task 1.1's budget claim untouched.
- **Q2 — APPLIED, the fold-into-1.2 branch (the smaller diff).** Task 1.2 now owns the describe.go composition — Service.Describe (describe.go:94) gains the trailing caps parameter and applies the rule; "no other stream file changes" in 1.1 is scoped to its own task — and 5.2's prose names decision_log.go:68's caps threading into mediaSvc.Describe. No task 1.3; the authored 1→6 order holds as-is (the DAG's one conditional dissolves).
- **Q3 — APPLIED as recommended.** Task 6.2's named mirror list now includes the three Deps.Playback closure mirrors: playback_unblock_joint_test.go:109, qa_pairing_joint_test.go:82, tv_unblock_joint_test.go:134.
- **Q4 — APPLIED as recommended (method carve-out).** design.md Interfaces gains `func (s *Service) PackCodecs(doc map[string]any) []string` — exposes the unexported describeCodecs (describe.go:152) to cmd/mellifera; methods are budget-exempt per check.sh, exports stay 9 — and task 5.2's payload-law prose names mediaSvc.PackCodecs as the HEVC judge's source.
- **Q5 — APPLIED as recommended.** Anchors corrected and re-verified live at f9a1f36: laneTask streams.go:80→:108 and EnqueuePackUrgent :81→:90 (tasks.md 3.2), Api.kt :96/:106→:97/:107 (tasks.md 4.1 + design.md Interfaces), packGateRefusal :185→:184 (tasks.md 5.2 + design.md D3 seam list).
