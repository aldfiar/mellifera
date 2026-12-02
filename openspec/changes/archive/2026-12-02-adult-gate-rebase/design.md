# Design — adult-gate-rebase

Authoritative shape: the RE-CONVERGED draft `/Users/aldfiar/projects/go/mellifera/.tmp/adult-gate-rebase-design.md` (2026-12-02, grilled HOLDS-WITH-CHANGES with R1–R5 folded; grounding verified @ `feature/dynamic-metadata-filters` 37fae64). This file carries what apply runners need: the binding law, the cross-group seams, the settled rulings, and the residuals the deltas name.

## Binding law

`openspec/specs/accounts/spec.md` — requirement "Visibility mechanism commitments (adult-gate re-base)": the floor lands as `NOT restricted` terms inside the EXISTING set resolution and the legacy-device clause; NO second trailing visibility parameter; NO boolean anywhere; zero Viewer = fail-safe. The old draft's trailing `allowRestricted bool` SHALL NOT land.

## Interfaces (cross-group seams)

### Seam 1 — the two resolution sites (identity + api)

1. **User-principal set query.** `(*identity.Service).ResolveViewer(ctx context.Context, userID int64, isAdmin bool) (access.Viewer, error)` (internal/identity/resolve.go:31): the libraries join gains the floor term — a restricted library's grant row joins NULL and is skipped from the visible union exactly like an orphaned grant (the existing orphan-tolerant law absorbs it); group docs still merge (mutes unaffected); the Admin short-circuit is untouched. Signature unchanged.
2. **The legacy-device clause** — realized as a RESOLVED SET (the strict-reading realization: a store-side SQL term would need a NEW Admin-vs-device discriminator on Viewer — the forbidden boolean):
   - `access.LegacyDevice(visibleLibraryIDs []int64) Viewer` — Admin:false, UserID 0 (legacy ledger slot preserved), set copied (the User-constructor copy law); signature change at internal/access/viewer.go:73.
   - `(*identity.Service).ResolveDeviceViewer(ctx context.Context) (access.Viewer, error)` — live `SELECT id FROM libraries WHERE restricted = 0`, returned as `access.LegacyDevice(ids)`; resolution error → zero Viewer (fail closed, the same contract as ResolveViewer's callers). New method on the EXISTING identity service — identity owns resolution SQL (precedent: ResolveViewer already queries libraries through the store DB).
   - The two `access.LegacyDevice()` call arms re-point (internal/api/viewer.go:89 unbound-device leg, :106 legacyScope / `HasUsers()==0` collapse). Exactly two call sites exist (verified @ 37fae64).
   - The NIL-Identity arm (api/viewer.go:68-70) does NOT call the resolver — there is no identity service to resolve with (R3): the admin principal keeps `Admin()`, every non-admin principal resolves to the ZERO Viewer.

Why resolution-time and not a store-fragment term: the set IS the floor — every store read, every Go-side serve filter, the relay claim conjunct, and the browse filter already consume the visible set, so excluding restricted ids at resolution composes the floor into EVERY surface at once. A `NOT IN (SELECT … restricted=1)` inside `visibleWhere` would duplicate the floor per-read (two homes for one law) and fire on Admin-leg SQL that must stay byte-identical.

### Seam 2 — set-valued LegacyDevice constructor (access + api + identity)

`LegacyDevice()` → `LegacyDevice(ids []int64)`: the ONLY callers are the two api arms; the store sees NO change — the device's reads become the generic IN-list over the set (byte-identity of the empty device clause surrendered, exactly as the accounts commitment names). Named second-order effects (deltas pin them):

- **Ledger slot alignment**: LegacyDevice was Admin:true → `ledgerSlotWhere` returned `""` → today an unbound device reads ALL ledger slots on multi-user servers. Post-change: non-Admin, UserID 0 → `user_id = 0` own-slot. The accounts spec already pins the legacy slot as the device's slot — this change ALIGNS code to spec; byte-identical on zero-user servers.
- **One-request staleness** at a mid-request flip (L6 grant-revocation semantics inherited; no cache to invalidate).
- **Perf**: one extra tiny indexed query per unbound-device request — same shape as per-request user resolution since L6.
- **Compile-forced test flip inventory (surveyor Q2)**: the signature flip compile-breaks SEVEN legacy-posture test files — internal/access/viewer_test.go, internal/api/viewer_test.go, internal/api/admin_scoping_test.go, internal/store/ledger_reads_test.go, internal/store/ledger_writes_test.go, internal/store/viewer_reads_test.go, internal/store/viewer_test.go — three of which pin the OPPOSITE posture (Admin:true see-all, all-slot ledger reads, nil-identity LegacyDevice) and must flip assertions. Owned by task 3.1 (access + api files) and task 3.2 (store files); the duty patterns name every edited test.

### Seam 3 — the relay claim amendment (store) — the change's ONLY store-SQL change

`relayClaimWhere(v access.Viewer) (clause string, args []any)` (internal/store/relayjobs.go:66) — signature unchanged; ONE branch amendment (R2): the non-Admin leg's `library_id = 0` disjunct DROPS — the conjunct becomes `library_id IN (claimant's visible set)`, empty set fails closed to `1=0`. Admin legs stay `""` (the unfiltered pool: restricted enrich jobs AND search jobs — the intended executor). `CompleteRelayJob` re-checks the same conjunct at ingestion — the existing 409 + release law covers the flip case verbatim. Rationale: identify-search is an admin route, but the descriptor bytes carry the QUERY TEXT and device browsers run relay loops — an open 0-job would leak restricted identify-queries during exactly the search window. The "zero store-fragment" claim scopes to the floor itself; this claimability rule is the one amendment.

**Starvation truth (R1)**: `CountRelayRounds` counts `state = 'failed'` rows ONLY — terminal `exhausted` requires an Admin-scope claimant claiming-and-failing the same pair three times; a NEVER-claimed restricted job never exhausts and re-arms the flat cooldown per derivation round (no enqueue-side round check/dedup, relayjobs.go:95-117). Named follow-up, out of scope: enqueue-side round counter/dedup.

### Seam 4 — the toggle (store + api + web)

`(*Store).UpdateLibrary(ctx, id, displayName, description *string, streamsEnabled *bool, namingGroupStyle, namingElementName *string)` (internal/store/libraries.go:79) gains `restricted *bool` in its COALESCE set; `updateLibraryRequest` (internal/api/handlers.go:61) gains `Restricted *bool`, mapped by `patchLibrary`; swag regen (`PATH="$HOME/go/bin:$PATH" make web-build` — swag writes `internal/web/api/openapi.{json,yaml}` then npm dist); `web/src/lib/api.ts updateLibrary` gains the field; the admin Collections edit overlay gains the Restricted switch (plugin-options-ui idioms). Admin-only by route group — no new authZ. GET /libraries echoes the field (non-admin callers never see a restricted library, so no field-level hiding anywhere).

## Settled rulings (the draft's §10 open questions, adopted defaults)

1. **Legacy mode = variant (b)**: the floor is UNCONDITIONAL — device viewers resolve non-restricted sets in both modes; byte-identity holds EXCEPT restricted-library visibility for device principals (the accounts "Zero users means today" scenario is amended accordingly). A mode-conditional floor would be the forbidden second discriminator.
2. **Device ledger-slot narrowing ACCEPTED** — deliberate alignment to the accounts legacy-slot law; a carve-out would need a second discriminator.
3. **`ResolveDeviceViewer` lives on identity.Service** — identity owns resolution SQL.
4. **Visibility-explain floor-reason ships WITH this change (R4)**: the grant walk runs on invisible-but-EXISTING libraries (today it is SKIPPED when invisible — a granted-but-restricted library would falsely answer "no group carries it"); the endpoint reports visible:false + granting groups + the restricted-floor marker. The walk-skip site is internal/api/admin_scoping.go:302-308; task 3.4 implements it and extends TestAdminBindAdoptExplain.
5. **SPA discoverability = switch only** (no badge).
6. **Itest harness = REUSE via a VARIANT helper (surveyor Q6)**: task 5.1 authors a VARIANT of the `acMatrix*` helper family (internal/itest/accounts_ac_matrix_test.go:117-371) in the NEW internal/itest/adult_gate_ac_matrix_test.go — the L6 file stays BYTE-UNTOUCHED (its green receipts protected; `TestAccountsACMatrix` is deliberately outside 5.1's `TestAdultGate` duty pattern). The variant carries a three-library signature (restricted third library) and walks the legacy-mode leg, the restricted PHOTO library leg (AC-11), the slot-0 ledger rows (AC-5), and names TestPairingJointFlow as the unbind-transition proof (AC-4), over the real pairing flow.
7. **Search-job Admin-scope-only (R2) ADOPTED** — see Seam 3; the user may overrule at GATE 1.

## Invariants to preserve in review

- The one-seam law (AC-12): zero boolean visibility parameters; single trailing Viewer; the `principalFromContext` grep rule intact (legal only in internal/api/viewer.go + internal/api/middleware.go); `restricted` appears in package SQL (store + identity) only as the column + the two resolution-site terms.
- NO internal path may start resolving viewers from request principals — the compiler-forced explicit `access.System()` construction at every non-request entry is what keeps scan / enrich / watch-scan / recs learning / art settle seeing restricted with zero edits.
- Rec tag-learning stays GLOBAL through System (accounts spec pins it) — untouched here.

## Residuals the deltas must name

a) 4h media tokens minted pre-flip stay valid to TTL; hard revoke = restart with fresh `MELLIFERA_MEDIA_SECRET`.
b) Art object oids learned pre-flip keep serving (capability URLs, spec-pinned zero-read serve path, `Cache-Control: private`, GC by reference loss bounds it).
c) Rec-score tag weights learned GLOBALLY — restricted viewing may nudge the ORDER of visible items, never surface content.
d) Relay starvation, real mechanism (R1 — see Seam 3): pending accumulation until an Admin-scope executor arrives; enqueue-side round counter/dedup seeded as a named relay follow-up.
e) One-request viewer staleness at the flip instant (L6 grant-revocation semantics inherited).
f) Unbound-device ledger reads narrow to slot 0 on multi-user servers (deliberate spec alignment).
g) Admin-browser-only adult viewing on device households (informational — the foreclosed binary-visibility decision at work).
h) The toggle has no confirmation UX beyond the SPA switch — a flip affects every non-admin principal immediately.

## DAG (group order = dispatch order)

`1 → 2 → 3 → 4 → 5`. Group 1 (column) unblocks 2 (the floor term reads the column) and 3 (the device resolver SELECTs it) and 4 (the toggle writes it); 4.2 (SPA) precedes 4.3 (the dist regen embeds the SPA change); 5 polices everything end-to-end. Within group 3: 3.1 (constructor + resolver + arms + the access/api test flips, one compile unit) → 3.2 (ledger alignment + progress gating + the store test flips) → 3.3 (relay amendment; its fixtures set the column directly, independent of 4's PATCH) → 3.4 (R4 explain walk-skip; extends the already-flipped TestAdminBindAdoptExplain).
