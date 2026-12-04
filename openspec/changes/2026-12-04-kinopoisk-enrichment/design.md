# Design

## Decisions

- **D1 — kinopoisk ships SERVER.** The plugin declares `required_secrets: ["api_key"]`; the promotion law (`promoteExternalBindings`, cmd/mellifera/main.go:196) derives AuthMode SERVER on every boot from live plugin state — SERVER only when the binary loaded AND declared handshake secrets — and `EnsureModuleBindings` rewrites ONLY the derived posture of the already-bound tv-seed row (registry.go:505-509): Priority 2, Options, and the display block are untouched. Alternative rejected: keeping the seeded `auth_mode: CLIENT` would confine kinopoisk to client-relayed fetches — excluded from background derivation by the Queueable-source rule, so the display law's first-priority source would never enrich serials autonomously. The tmdb SERVER precedent is the proven full path (secret resolution, dormancy, options admin, identify/search all shipped).

- **D2 — load through the external lane, not a fail-fast in-tree load.** The operator declares the binary once: `MELLIFERA_EXTRA_PLUGINS=…,kinopoisk=/app/bin/kinopoisk`. The seed comment's own law (registry.go:102) names kinopoisk a "designed external enricher, soft-failed in Phase A while unloaded (AC-6)": the optional load keeps every boot green while the binary is absent, and the declared-but-absent id stays dormant via the unavailable law. Alternative rejected: `loadPlugin("kinopoisk", fatalOn…)` (the tmdb 2.4 shape) couples boot to a pinned binary and drags the tmdb-enrichment gate-defect-7.1 burden — pinning the binary in every booting itest harness — across the suite again.

- **D3 — upstream env seam, plugin-side.** `MELLIFERA_KINOPOISK_UPSTREAM` (default `https://api.kinopoisk.dev/v1.4`, TrimRight "/", empty falls back), resolved once at process start into `apiBase` — the shikimori seam verbatim (plugins/shikimori/source.go:295-320). Production never sets it; the joint's stub upstream is the one consumer.

- **D4 — the options key IS the declared secret name.** Binding options JSON carries `{"api_key": "<key>"}`; the shipped redaction omits secret-NAMED keys from served options and the verdicts report per-name provided booleans, so declared name = options key = redaction key is the contract. The operator flow is the shipped one: `PUT /admin/modules/tv/sources/kinopoisk/options` (the plugin-options UI), then dormancy lifts at the next derivation.

- **D5 — no seed version bump.** schema_version stays 3: the posture flip is derived-runtime config rewritten in place by EnsureModuleBindings (a schema-version write from a posture change would be the exact artifact the guarded-UPDATE law forbids). Kinopoisk's seed row has no display_fields — promotion backfills `["title", "parsed_from"]` per the promoted-display-fields law (a612bd8), so anchored items compose real titles.

- **D6 — RU-native upstream, no language parameter.** kinopoisk.dev serves RU names natively (`name` RU, `alternativeName`/`enName`), so unlike tmdb there is no `language` query param to pin; pacing stays `min_interval_ms: 250` (tmdb parity; upstream 429s are ordinary fetch failures the ledger backoff already absorbs).

## Interfaces

- `MELLIFERA_EXTRA_PLUGINS` entry: `kinopoisk=<path>` — appended to the operator's existing list; declaration order joins the tv chain per the promotion law.
- `MELLIFERA_KINOPOISK_UPSTREAM`: plugin-side env seam (D3) — the joint's stub point.
- Plugin handshake: capability `metadata_source` / id `default`, `required_secrets: ["api_key"]` (proto field 6, the tmdb pattern).
- Namespace: `sources.kinopoisk` (convention groups: titles, description, genres, ratings `score`+`imdb`, cast, poster/url; `resolved_ids.kinopoisk_id` reported then stripped at Merge).
- Episode contributions ride the existing `ConvertResult.episode_titles` routing — no routing change.
- NO proto, api, store, module, or cmd/mellifera changes; no openapi regen; web untouched.

## Open Questions

- kinopoisk.dev free-tier rate limits are not pinned in docs; 250 ms pacing mirrors tmdb and upstream throttles degrade to ordinary ledger-cooled failures. No blocking decision.
- Person-entry field names (profession/role tokens) follow the live v1.4 payload; the convert maps acting-profession entries with honest absence, so schema drift degrades to absent cast, never an error. Verified against the v1.4 model at propose time; the joint stub pins the payload shape the tests assert.
