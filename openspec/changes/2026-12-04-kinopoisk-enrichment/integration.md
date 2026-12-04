# Integration Survey — kinopoisk-enrichment

Addressed to wf-reviewer. Survey method note for GATE 1: the @wf-surveyor
launch was attempted through the external CLI delegate per the loop (claude -p,
bounded tools, 50 turns) — it exhausted its turn budget with NO output
(gateway-model limitation). The survey was therefore run IN-SESSION by the
proposing agent; every edge below is grounded against the live tree with
file:line evidence the reviewer can re-check. Treat the in-session authorship
itself as a survey finding.

## Audit summary

The change's load-bearing claim — ZERO core changes; the plugin rides shipped
seams — is VERIFIED at every edge:

1. **External declaration → catalog + optional load** — VERIFIED. `parseExtraPlugins` loads declared ids as optional `metadata_source`s (absent binary ⇒ synthesized `not_serving` row, boot green — the unavailable law); `sourceCatalog = appendExternalRows(sourceCatalog, cfg.extraPlugins)` (cmd/mellifera/main.go:286) means a DECLARED kinopoisk renders its GET /admin/sources row — the tmdb 6.2 catalog gap does not apply to the external lane.
2. **Posture promotion flips the seeded binding in place** — VERIFIED. `promoteExternalBindings` (cmd/mellifera/main.go:196-216) derives AuthMode SERVER only when the binary loaded AND `mgr.RequiredSecrets` declares secrets, then `EnsureModuleBindings` → `reconcileBindingPosture` (internal/module/registry.go:787-804) rewrites ONLY auth_mode/no_relay/enabled — "Priority, Options and a non-empty DisplayFields stay byte-identical and operator secrets survive a posture promotion". Priority 2 and the display block are untouched; empty display_fields backfill per the promoted-display-fields law (a612bd8).
3. **Operator-pasted api_key survives every boot** — VERIFIED by 2 (options are byte-identical under the posture splice; `setBindingPosture` value-splices only the three posture keys, registry.go:806-815).
4. **The season fact reaches Match on the TV module** — VERIFIED. `seriesSeason` (internal/enrich/episode_titles.go:207-220) is namespace-AGNOSTIC ("the first namespace carrying an integer season wins") and tv-parser stamps `fields["season"]` from the SxxExx token (plugins/tv-parser/tvparse.go:57); reconstructBase stamps it onto the Match input (internal/enrich/worker.go:145-149). The tmdb 6.4 defect is generalized post-fix — kinopoisk's season extra fires on tv-chain series runs without core work.
5. **no_relay SERVER executes core-side, never blocks on a client** — VERIFIED. chain.go:71 (hand-off guard `src.NoRelay`) and chain.go:216 (relay scope excludes trait-carriers); search path exempt likewise (internal/enrich/search.go:87).
6. **Verdicts for an optional-loaded external** — VERIFIED by construction. `RequiredSecretsStatus: newRequiredSecretsClosure(mgr, reg)` (cmd/mellifera/main.go:638, builder :1470) composes the retained handshake's declarations against THAT binding's options; while the binary is absent the plugin is not loaded ⇒ no declared names ⇒ all verdicts false (provided:false), consistent with dormancy.
7. **AC-4 config-driven-core probe** — VERIFIED. The task list lands every kinopoisk literal inside plugins/kinopoisk + internal/itest; no cmd/mellifera edits are planned, so TestQA_ConfigDrivenCore_NoMediaLiterals has nothing new to scan.
8. **Queueable law under the SERVER flip** — CONSISTENT. The Async-enrichment Queueable-source rule (`AuthMode != "CLIENT"`) is untouched by the change; the delta only neutralizes the illustrative example. A declared+loaded kinopoisk derives background work at priority 2; an undeclared one stays CLIENT-dormant exactly as today.

Spec deltas: the new `kinopoisk-enrichment` capability mirrors the tmdb-enrichment structure with kinopoisk.dev v1.4 endpoints verified against upstream docs at propose time; the `async-enrichment` delta carries the full modified requirement with ONLY the example amended.

## Questions for GATE 1

1. **Stored seed value stays CLIENT until the first declared boot.** The tv-seed row keeps its authored `"auth_mode": "CLIENT"` on disk until a boot with kinopoisk declared + loaded rewrites it (promotion runs at boot, main.go:380). On a deployment that never declares the plugin the binding stays CLIENT — dormant under the queueable rule, byte-identical to today. Accept the authored value as-is (recommended: yes — the derived posture is the live truth), or bump the seed to SERVER in the same change (costs a schema_version 4 upgrade path for zero behavioral gain)?
2. **The inert seeded option `{"language": "ru"}`** (registry.go tvConfigJSON kinopoisk row) — kinopoisk sends no language parameter (design D6, RU-native upstream). Leave the option untouched (recommended: zero-cost, served verbatim as an ordinary key, redaction unaffected) or strip it in the same change (costs a seed bump for cosmetics)?
3. **Cast profession-token degradation.** The cast requirement pins acting-profession entries per the v1.4 payload's token (observed "Актер"); if a live payload names it differently, cast degrades to honest ABSENCE (never an error). Accept degrade-first (recommended — the joint stub pins the shape the tests assert), or add a live-payload probe task before apply?

## Waivers requested

None.
