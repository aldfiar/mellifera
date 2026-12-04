# Proposal

## Why

The registry has seeded an unloaded `kinopoisk` metadata-source slot since the enrichment seed (tv module, priority 2, `title_source_priority` / `rating_source_priority` first pick), but no Kinopoisk plugin exists — the RU-first display law's primary source enriches nothing, and serials carry only TMDB's RU-adjacent (EN-native) titles, ratings, and episode names. Every piece of core plumbing the slice needs shipped with tmdb-enrichment and external-plugins (SERVER secret resolution, unconfigured dormancy, the binding-options admin surface, search/identify endpoints, the derived-posture promotion law), so the designed kinopoisk slice is now pure plugin work.

## What Changes

- New `plugins/kinopoisk` binary (structural mirror of `plugins/tmdb`): a stateless `sdk.MetadataSource` on one gRPC server — document-shape match dispatch (`kinopoisk_id` anchor, film → search with movie-kind preference, series → search with tv-series-kind preference, episode never applies), SERVER-mode request contract (`required_secrets: ["api_key"]`, `server:`-scoped `redacted_ref`, light pacing; the upstream is RU-native so no language parameter), RU-first conversion namespace under `sources.kinopoisk` with convention `cast[]` from the detail payload's person entries and per-episode title/description contributions from the season fetch, namespace-only Merge with `resolved_ids`, and the interactive search pair.
- Load posture: the operator declares the built binary through the SHIPPED external-plugin lane (`MELLIFERA_EXTRA_PLUGINS=kinopoisk=<path>`) — the seed comment's own "designed external enrichers" law (AC-6 soft-fail preserved while undeclared; optional load keeps boot green). The promotion law then rewrites the seeded binding's derived posture in place: AuthMode CLIENT → SERVER (binary loaded + secrets declared), NoRelay, display-field backfill — Priority/Options untouched; no seed version bump.
- Operator secret flow rides the shipped surface: `PUT /admin/modules/tv/sources/kinopoisk/options` (options key `api_key`, matching the declared name — the redaction law omits secret-NAMED keys) and the existing plugins-admin verdicts show provided/missing; unconfigured dormancy derives nothing until the key lands.
- Makefile `bins` gains the `bin/kinopoisk` line — the Dockerfile copies the whole bins output, so the binary ships in the image with no Dockerfile edit.
- `async-enrichment` spec delta: the Queueable-source rule requirement is unchanged in law; its illustrative example "(e.g. `kinopoisk`)" is amended to a deployment-neutral example so the living spec does not name as CLIENT a source whose derived posture is SERVER wherever the plugin is declared.
- Zero UI cost (tmdb-proven): the SPA reads the served about/cast/episode blocks field-driven; the display law's `title_source_priority` / `rating_source_priority: ["kinopoisk", "tmdb"]` activate automatically once the namespace lands.

## Capabilities

### New Capabilities

- `kinopoisk-enrichment`: the Kinopoisk (kinopoisk.dev) metadata source as a plugin capability — match dispatch, the SERVER request contract, the RU-first namespace with cast and per-episode contributions, and the interactive search pair.

### Modified Capabilities

- `async-enrichment`: the Queueable-source rule requirement's illustrative CLIENT example is amended (kinopoisk's derived posture is SERVER wherever the plugin is declared and loaded); the rule itself — queueable iff `AuthMode != "CLIENT"` — is byte-unchanged.

## Impact

- `plugins/kinopoisk/` (new package + `bin/kinopoisk` Makefile line). No proto, api, store, module, or cmd/mellifera changes — every seam the plugin rides is shipped code.
- `internal/itest` gains the kinopoisk joint over the tmdb-joint harness pattern, but declaring the plugin through `MELLIFERA_EXTRA_PLUGINS` and stubbing the upstream through the new `MELLIFERA_KINOPOISK_UPSTREAM` env seam (plugin-side, the shikimori/tmdb precedent).
- Deploy (alatoic): one targeted compose env edit appending `kinopoisk=/app/bin/kinopoisk` to `MELLIFERA_EXTRA_PLUGINS`, then the key through the shipped options route; no image or compose structure change.
- Web untouched; no openapi regen (no wire change).
