# Mellifera Operator + Dev Runbook

> Audience: **operators** (build, run, configure, troubleshoot) and **UI/API
> devs** (regenerating the embedded artifacts). The HTTP contract itself lives
> in [`api-reference.md`](api-reference.md). Consolidated 2026-10-06 from the
> per-feature runbooks (web-ui Phase 1/2a, image-enrichment B2,
> async-enrichment B1) — those records live in git history and
> `openspec/changes/archive/`.

## 1. Build & run

Mellifera is a **single static Go binary** (pure Go, `CGO_ENABLED=0`) plus its
plugin subprocess binaries. The Go build gate (`make build` / `make check` /
`make lint` / `make test`) **never invokes `node`, `npm`, or `swag`** — it
embeds the **committed** artifacts (`internal/web/dist/*`,
`internal/web/api/openapi.{yaml,json}`). On a node-less host:
`make build && make check` exits 0.

```bash
make build          # server + all packages (CGO_ENABLED=0)
make build-plugin   # bin/{base-scanner,serial-scanner,tv-parser,image-enricher,serial-parser,frame-grabber,shikimori}
make web-build      # dev/CI only — regenerates the embedded web artifacts (§6)

export MELLIFERA_ADMIN_TOKEN='change-me'
./mellifera         # serves 127.0.0.1:8080; loads the bin/ plugins; opens ./data/mellifera.db
```

### Runtime dependencies (needed on PATH at serve time)

| Tool | Used by | Missing ⇒ |
|---|---|---|
| `ffmpeg` / `ffprobe` | base-scanner (video probe) | per-file soft-fail: empty probe blob + warning; scan succeeds |
| `exiftool` | image-enricher (EXIF) | per-source soft-fail: empty namespace → `no_data` cooldown; scan succeeds |
| `ffmpeg` | frame-grabber (episode thumbnails, serial module) | OPTIONAL: per-source soft-fail: empty namespace → `no_data` cooldown; episodes still settle `ready` |
| `ffmpeg` | packaged-playback pack lane (fMP4-HLS, `streams_enabled` libraries — remux by default, the re-encode transcode branch only under the payload law + `MELLIFERA_STREAM_TRANSCODE`, §2) | per-item soft-fail: pack run fails → `pack_failed` ledger row (flat 30-day cooldown; a transcode job caught knob-off between enqueue and build is the exception — `transcode_disabled`, no ledger row); the item keeps its direct floor (original bytes over `/media`) and can be retried via `POST /api/v1/items/{id}/play` with `retry` |

Packaged playback (2026-10-09, `packaged-playback`): without `ffmpeg` on PATH the
server still serves every item at original bytes — only background packaging is
unavailable, and the SPA surfaces a retry affordance on failed packs. Artifacts live
under `<data dir>/streams/` under the `MELLIFERA_ORCH_BUDGET_GB` budget (default 32,
`0` = off); playback is token-gated (`MELLIFERA_MEDIA_SECRET`, cookie-first + query
fallback). Walkthrough beats: play a packaged MKV past the 600 s head-first chunk, seek
via chapter sections, watch the eviction log line under a small budget. The periodic sweep runs
under the cmd-level janitor registry (artwork, `cmd/mellifera/janitor.go`):
one named task per ticker goroutine — `streams` (this sweep, fixed 60 s),
`art` (the art store's settle+GC walk, `MELLIFERA_ART_INTERVAL`, default 6 h,
`0` = off), `recs` (recommendation-sorting — the tag-interest learner: each
pass applies unstamped `watched_items` rows by raising every watched entity's
convention-genre weights by 1; fixed 60 s tick plus an immediate wake on every
completion insert, no env knob — restart-safe, unstamped rows ARE the pending
work), `browse` (browse-scale — the search/facet index: the boot-warm
Reconcile floors to a synchronous Build, so the index is warm before the
server serves; then the 60 s tick reconciles — a two-part epoch drift means a
full rebuild, else a watermark walk + orphan sweep; scan-complete,
source-gate-flip, and title-change events poke the wake channel so a rename
re-anchors early; locked 60 s rule constant, no env knob — an interval ≤ 0
disables the task alone), and `segments` (skip-segment detection —
cross-episode intro/credits consensus over keyframe-only 64×36 gray head/tail
windows, stored as `doc["markers"]` envelopes on episode items;
`MELLIFERA_SKIP_DETECT`, default `false` = no boot run and no tick; on =
locked 15-min tick, one series per pass, ≤6 episodes per pass — see the knob
row in §2); every enabled task also runs once at boot, so a
restarted server resumes its settle, learning, detection, and index warmth
before serving. Walkthrough beat: watch a
video past 90 % of its duration — the completion is recorded exactly once
(no stored duration ⇒ never auto-completes) and the next `recs` pass logs the
tags it raised.

exiftool install: macOS `brew install exiftool` · Debian/Ubuntu
`apt install libimage-exiftool-perl` · Fedora/RHEL `dnf install perl-Image-ExifTool`
· Arch `pacman -S perl-image-exiftool`. Verify with `exiftool -ver` (no minimum
version pinned). Both tools are invoked via `os/exec` with an explicit argument
slice — **never a shell**.

### Dev-only deps (NEVER required by the Go gate)

`node`/`npm` (SPA build), `swag` CLI (OpenAPI regen), `golangci-lint` (v1.64.8),
`buf`/`protoc` (proto regen). Install on dev/CI hosts only. The Android TV
client (`android/`) needs JDK 17 + the Android SDK on top — unit tests via
`android/gradlew -p android testDebugUnitTest` (JVM-only, no emulator),
release APKs via `assembleRelease` with `android/keystore.properties` present
(D6 signing law; no keystore ⇒ loud failure, never a debug-signed release).

## 2. Configuration (environment)

Read in `cmd/mellifera/main.go`. Only `MELLIFERA_ADMIN_TOKEN` is fail-fast;
every other malformed/missing value falls back to its default with a warning
(startup never aborts on them).

| Env var | Default | Effect |
|---|---|---|
| `MELLIFERA_ADMIN_TOKEN` | (none — **required**) | Fail-fast if empty; a valid token resolves `RoleAdmin`. |
| `MELLIFERA_LISTEN` | `127.0.0.1:8080` | Bind address (localhost-only by default). |
| `MELLIFERA_DATA_DIR` | `./data` | SQLite file `<data_dir>/mellifera.db` (WAL). |
| `MELLIFERA_WEB_DEV` | `false` | `true` ⇒ `Cache-Control: no-cache` everywhere (use alongside the Vite dev proxy, §6). |
| `MELLIFERA_BASE_SCANNER` | `bin/base-scanner` | Plugin binary path (dev-mode loading). |
| `MELLIFERA_TV_PARSER` | `bin/tv-parser` | Plugin binary path. |
| `MELLIFERA_IMAGE_ENRICHER` | `bin/image-enricher` | Plugin binary path. |
| `MELLIFERA_SERIAL_SCANNER` | `bin/serial-scanner` | Plugin binary path. |
| `MELLIFERA_SERIAL_PARSER` | `bin/serial-parser` | Plugin binary path. |
| `MELLIFERA_FRAME_GRABBER` | `bin/frame-grabber` | Plugin binary path (needs `ffmpeg` at runtime). |
| `MELLIFERA_SHIKIMORI` | `bin/shikimori` | Plugin binary path (fetches shikimori.io anonymously — needs outbound HTTPS). |
| `MELLIFERA_EXTRA_PLUGINS` | (none) | Optional external plugin binaries as a comma list of `id=path` entries (§4): each entry loads one external `metadata_source` through the optional site. Absent or empty means **no externals** — the declaration itself is the dormancy switch, never a default path; a malformed entry (no `=` separator, or an empty side) is warn-logged + skipped, a duplicate id is first-wins. An absent binary never aborts boot — it synthesizes a `not_serving` status row. |
| `MELLIFERA_ART_INTERVAL` | `6h` | The janitor `art` task's settle+GC cadence (art-store housekeeping — staged lookups materialize, stale fetch rows + orphaned blobs GC, legacy placeholder poster keys stripped from stored docs — repair leg, write-back only on change; artwork). `0` or negative disables the art task ALONE — the `streams` task keeps its fixed 60 s cadence. |
| `MELLIFERA_WATCH_INTERVAL` | `1h` | The watcher's reconcile cadence (watch-scan): every tick re-reads the library set (new roots get watched, deleted roots dropped) and triggers a scan for every watched library even with no filesystem events — the walk probes every file, so raise the interval before lowering the budget of attention. `0` or negative disables the watcher ALONE — manual `POST /libraries/{id}/scan` remains the only trigger. No boot scan: changes made while the server was down surface up to one `MELLIFERA_WATCH_INTERVAL` after boot — lower the interval for faster convergence. |
| `MELLIFERA_WATCH_DEBOUNCE` | `30s` | The quiet window a library root must sit still for before its scan fires (watch-scan): each filesystem event extends the window, so an event burst yields one scan, not one per event. Floored at 1s. |
| `MELLIFERA_AUTO_NEXT_COUNTDOWN_SECONDS` | `10` | The auto-next card countdown the SPA reads from `GET /api/v1/watch-defaults` (watch-flow-polish) — seconds until the next episode auto-starts. Floored at 1 (a non-positive value must never make auto-next an instant jump); malformed falls back to 10 with a warning. |
| `MELLIFERA_ORCH_BUDGET_GB` | `32` | Packaged-playback artifact budget in GiB; `0` disables the cap (see §1). Eviction reclaims superseded (stale) build directories first, then least-recently-watched; the frontier's working set (pilots, next-after-watched) is pinned and evicted last — a `budget below frontier working set` WARN means the budget sits below that working set: raise it. Reclamation is not gated on the cap: publish no longer deletes the superseded build — the sweep's retention pass (fix-reheal-eviction, 2026-11-01) reclaims it after a 10-minute dual-anchor grace (dir mtime + row updated_at), even when the cap is `0`. Size it above actual `<data dir>/streams/` usage, or the sweep churns. |
| `MELLIFERA_STREAM_OPT_IN_CODECS` | `false` | Opt-in codec knob (packaged-playback classification): `true` makes HEVC/AC-3 items packable through the remux lane (fMP4-HLS); `false` keeps them `direct_only` — the direct floor serves the original bytes, which no browser `<video>` plays for MKV. |
| `MELLIFERA_STREAM_TRANSCODE` | `false` | Transcode knob (capability-driven-serving): `true` arms the serve-and-ratchet arm — a client whose `caps` declaration lacks a codec the published pack names (hevc in practice) triggers exactly ONE re-encode repack (libx264 veryfast crf22 to 8-bit 4:2:0 H.264) through the playback descriptor GET or the play verb, while the old build keeps serving until the transcode build publishes. Gates ONLY that arm — never the opt-in remux packability (`MELLIFERA_STREAM_OPT_IN_CODECS` governs that verbatim) and never the frontier sweep, which never encodes. Rollback = unset: a transcode job reaching the executor with the knob off fails `transcode_disabled` (no 30-day cooldown charged) and re-enqueues on the next ratchet-triggering request after re-enabling — no manual step. Watch for it: transcode builds are slower and larger than remuxes; the publish log line names `"mode":"transcode"`. |
| `MELLIFERA_SKIP_DETECT` | `false` | Skip-segment detection knob (`skip-segments`): `true` arms the janitor registry's `segments` task (§1) — every 15 min (locked rule constant; the knob elects on/off, never a tunable period) one series' episode fleet is decoded keyframe-only (1 fps 64×36 gray head/tail windows, a 10-min per-window ceiling) and cross-episode consensus marks skippable OP/ED segments, stored as `doc["markers"]` envelopes `{"v", "segments":[{start,end,kind,matches}]}` and served as marker sections by the playback descriptor (`GET /api/v1/items/{id}/playback`, docs/api-reference.md). Cadence math: one series per pass, ≤6 episodes per pass — a backlog of N candidate series converges at ≈N ticks (≈N × 15 min). Detection is versioned: the sweep re-attempts every episode whose stored `v` differs from the detector's current rule version, so a detector amendment re-sweeps the whole fleet with no operator step — the v-bump IS the re-detect lever. Off — the default — the task never boots and never ticks; detection is never load-bearing (log-and-skip throughout, a failed window costs its TTL, never the pass). |
| `MELLIFERA_ENRICH_WORKERS` | `4` | Async worker-pool size (§5). |
| `MELLIFERA_ENRICH_MAX_ATTEMPTS` | `3` | In-memory retries per source before terminal `exhausted`. |
| `MELLIFERA_ENRICH_LEASE_TTL` | `60s` | Per-item in-memory lease lifetime (lazy expiry). |
| `MELLIFERA_ENRICH_BACKOFF` | `2s` | Initial exponential-backoff step. |
| `MELLIFERA_ENRICH_EXHAUSTED_COOL` | `7d` | `exhausted` cooldown — **doubling** per round, capped at `COOL_CAP`. |
| `MELLIFERA_ENRICH_NODATA_COOL` | `30d` | `no_data` cooldown — flat. |
| `MELLIFERA_ENRICH_COOL_CAP` | `365d` | Cap on the `exhausted` doubling schedule. |

Durations use `time.ParseDuration` syntax (`30s`, `2m`; `7d` is **invalid** —
write `168h`). All plugins share the magic-cookie pair
`MELLIFERA_MAGIC_COOKIE` / `mellifera-plugin-v1`.

## 3. Deployment posture (public surface)

The public surface is **static-only** — the SPA shell, the OpenAPI contract,
and Swagger UI carry **no data**; all data stays behind role-gated
`/api/v1/*` (see [`api-reference.md`](api-reference.md) §1).

- The default bind is `127.0.0.1:8080` — already private for a single-user box.
- If you expose it publicly, do so behind a reverse proxy that authenticates
  `/api/*` (or relies on the server's own role-gating) and treats
  `/`, `/assets/*`, `/openapi.*`, `/docs` as public static. Caching at the edge
  is fine — `/assets/*` is immutable; `/` and `/openapi.*` are `no-cache`.
- Never put `/` or `/docs` behind the auth middleware — the SPA shell and the
  contract must load before any token.
- Point Mellifera only at directories you trust: the scanner's `withinRoot`
  guard rejects any path escaping a library root (pre- and post-symlink-resolve;
  `filepath.WalkDir` does not follow symlinks).

**Restricted libraries** (adult-gate-rebase). Each library carries a
`restricted` floor: a restricted library is visible to **admin only** —
every non-admin viewer gets the same 404/empty answers as if it did not
exist (listings, search, `/home`, media), and paired or unbound devices
never see it, in legacy and account modes alike. Group grants do **not**
lift the floor. Flip it in the SPA (admin → Collections → the library's
edit overlay, the **Restricted** switch) or via
`PATCH /api/v1/libraries/{id}` with `{"restricted":true|false}`;
`GET /api/v1/admin/visibility-explain` diagnoses a granted-but-invisible
library (`restricted_floor:true`). Operational residual: a restricted
library's relayed enrich/search jobs are claimable only by an Admin-scope
relay executor (a device token answers `204` — restricted reads as
nothing-to-claim), so while only devices are online those jobs accumulate
pending; the enrichment still completes from an admin browser's relay
session.

## 4. Plugins

Seven subprocess binaries ship (all pure Go, built by `make build-plugin`):

| Binary | Capability | Service |
|---|---|---|
| `bin/base-scanner` | `scanner` | `mellifera.scanner.v1.Scanner` (Scan stream + Identify) |
| `bin/serial-scanner` | `scanner` | `mellifera.scanner.v1.Scanner` (serial roots → series candidates) |
| `bin/tv-parser` | `metadata_source` | `mellifera.metadata.v1.MetadataSource` (Match→BuildRequest→Convert→Merge) |
| `bin/image-enricher` | `metadata_source` | `mellifera.metadata.v1.MetadataSource` (EXIF via system exiftool) |
| `bin/serial-parser` | `metadata_source` | `mellifera.metadata.v1.MetadataSource` (serial/episode facts from directory structure) |
| `bin/frame-grabber` | `metadata_source` | `mellifera.metadata.v1.MetadataSource` (ffmpeg JPEG episode thumbnails) |
| `bin/shikimori` | `metadata_source` | `mellifera.metadata.v1.MetadataSource` (anonymous shikimori.io fetch — needs outbound HTTPS) |

- Launched via `hashicorp/go-plugin` with the magic-cookie handshake; a plugin
  crash never takes down the server. Restart policy (arch §7.3): exponential
  backoff (initial 1s, factor 2, cap 60s, jittered); after **3 consecutive
  failed restarts** the plugin is marked `failed` (no further attempts).
- Launch is **capability-driven**: each plugin declares `[]sdk.Capability` and
  the manager builds the client set from that; plugin selection per module comes
  from module config (`internal/module/registry.go` — seeded `tv` and `image`
  modules), never media-type branching.
- The plugin **process** is mandatory at startup (a missing binary aborts
  startup) for the seven in-repo binaries above; the external tools it shells
  out to (ffprobe, exiftool) are optional at runtime (soft-fail). Override
  binary paths with the per-plugin `MELLIFERA_*` env vars (§2).
- **Optional external plugins.** Further `metadata_source` plugins may ship
  OUT of this repo (subprocess binaries, same magic-cookie handshake) and load
  through the OPTIONAL load site (`cmd/mellifera` `loadPluginOptional`): a
  missing or broken binary never aborts boot — it degrades to a synthesized
  `not_serving` row in `/admin/status` + `/admin/plugins`. Operators declare
  them through `MELLIFERA_EXTRA_PLUGINS` (§2) — a comma list of `id=path`
  entries; absent or empty means no externals.
  - **Deploy layout (prebuilt-release):** binaries live on the host at
    `plugins-external/releases/<tag>/` with a `current` symlink selecting the
    serving release. `compose.yaml` mounts the parent dir read-only
    (`./plugins-external:/app/bin-extra:ro` — the dir, not the symlink, so a
    dangling `current` never breaks `compose up`) and sets
    `MELLIFERA_EXTRA_PLUGINS` to the mounted `id=path` entries. `.env.example`
    ships the line commented — uncomment only after populating `releases/` +
    the `current` symlink on the host.
  - Module bindings may declare `no_relay`: such sources are never relayed to
    clients — the guard sits at the enrich chain hand-off/consult and the
    search relay-exempt path (behavior:
    `openspec/specs/plugin-pipeline/` + `openspec/specs/client-relayed-fetch/`).
  - **Removing the env** does not unwind the chain: a previously promoted
    binding stays enabled with no binary behind it — dormant via the
    unavailable law (the source records `unavailable` `_stages` and items
    still settle without it). There is no GC of promoted bindings; retiring
    an external source permanently is a module-config edit, not an env
    change.
- Image discovery is module-type-gated: a `module_type == "image"` library
  discovers exactly `.jpg .jpeg .png .webp .heic .heif` (stdlib base dims for
  jpeg/png only — webp/heic get their dims from exiftool at enrichment).
  RAW extensions (`.cr2 .nef .arw .dng`) are deferred — see
  [`backlog.md`](backlog.md).
- **Facet keys (`filter_fields`).** A module's library-facet key set is a
  module-level `filter_fields` declaration (`internal/module`); absent/empty
  decodes nil and the listing endpoints resolve the implicit trio
  `{genres→genre, kind→kind, status→status}` — today's behavior. The adult
  module's cast/studio facets are NOT pre-activated: they arrive via an
  operator module-config PUT declaring `[cast→cast, studio→studio,
  genres→genre]`, which ships AFTER the core+SPA+TV release (the implicit
  default changes nothing on its own, so the release is safe alone).
  Decode-time law: a declaration with an unknown key, a non-trio key
  claiming a reserved param, a trio key off its canonical param, or a param
  named twice is REFUSED at decode (the caller keeps the module's prior
  config); the trio's canonical params (genres→genre, kind→kind,
  status→status) are the one exemption. About-blast note: if a future
  description-carrying winner on an adult library changes the About panel,
  it becomes the legacy trio's source — the two-block facet law keeps the
  facets correct either way; no operator action needed.

## 5. The async enrichment queue (operations)

`POST /scan` returns once items are persisted `pending`; the process-lifetime
worker pool drains enrichment in the background. There is **no queue table** —
pending `(item, plugin)` work is derived from `items` + document namespaces +
the `enrichment_failures` ledger. A source is queueable iff
`AuthMode != "CLIENT"` (the seeded `kinopoisk` is CLIENT-mode and excluded;
`tmdb` is SERVER-seeded but not loaded — it records `unavailable` `_stages`
and items still settle). Poll `GET /api/v1/items?status=ready` until settled.

- **Failures**: a source that exhausts retries writes ledger status `exhausted`
  (doubling cooldown); a clean-but-empty run writes `no_data` (flat cooldown).
  Derivation skips pairs in cooldown; elapsed cooldowns re-derive automatically;
  a success clears the ledger row. Inspect the ledger (no admin HTTP route yet):

  ```bash
  sqlite3 "$MELLIFERA_DATA_DIR/mellifera.db" \
    "SELECT item_id, plugin_id, status, attempts, next_eligible_at FROM enrichment_failures;"
  ```

- **Restart & resume**: pending work is durable (items status + namespaces +
  ledger), so a restart re-derives and drains it. Leases are in-memory and
  vanish on restart (single-instance MVP). Shutdown order: stop accepting HTTP →
  `enrichQueue.Stop()` (drains the channel, waits for workers) → stop plugin
  subprocesses → `store.Close`.
- **Write safety**: a pool-wide 5s `busy_timeout` in `store.Open`'s DSN
  serializes cross-writer SQLite contention.

## 6. Web delivery + the dev workflow

The SPA is a React 18 app in `web/` (Vite 5, TS strict, TanStack Query,
Tailwind) built into `internal/web/dist/` and embedded via `//go:embed` — there
is no separate web server at serve time. Cache headers: `/assets/*` immutable
(365d, Vite-hashed filenames); `/` and `/openapi.*` `no-cache`; set
`MELLIFERA_WEB_DEV=true` when running against the Vite dev proxy so hot-reload
is not masked.

**Dev proxy**: `vite.config.ts` forwards `/api`, `/openapi.*`, `/docs` →
`http://127.0.0.1:8080` (same origin, no CORS). Run both:

```bash
MELLIFERA_ADMIN_TOKEN=dev-token MELLIFERA_WEB_DEV=true go run ./cmd/mellifera
cd web && npm ci && npm run dev      # Vite on :5173
```

**Regenerating the embedded artifacts** — the only node/swag-touching step:

```bash
make web-build
# internals: swag init -g internal/api/doc.go -o internal/web/api -ot json,yaml
#           + cd web && npm ci && npm run build   (outDir ../internal/web/dist)
```

- Run it after editing a handler DTO / swag annotation in `internal/api`, or
  after editing the React app — then **commit** the regenerated
  `internal/web/api/openapi.{json,yaml}` and `internal/web/dist/`. Hand-editing
  the OpenAPI spec is forbidden (it drifts).
- **Known issue**: the `swag init` step currently fails to parse a
  `json.RawMessage` DTO field, so `make web-build` errors on hosts until that is
  fixed; the working regen path is the direct `cd web && npm ci && npm run
  build` (the committed `openapi.{json,yaml}` stay valid). The swag-annotation
  drift on `GET /items` (`library` marked optional but is required) is tracked
  for the next Go-touching change.

## 7. Verification probes

Against a running server (`MELLIFERA_ADMIN_TOKEN=t`), with `curl` + `jq`:

```bash
# public surface is unauthenticated static
curl -sI localhost:8080/ | grep -i cache-control                      # → no-cache
curl -sI localhost:8080/assets/app.js | grep -i cache-control         # → immutable (real builds: hashed asset name)

# the served OpenAPI spec carries the endpoints
curl -s localhost:8080/openapi.yaml | grep -cE '(/libraries|/items|/admin/status)'   # → ≥6

# data is token-gated: no token → 401
curl -s -o /dev/null -w '%{http_code}\n' localhost:8080/api/v1/admin/status          # → 401

# valid admin token → 200 + plugin health + enrich snapshot
curl -s -H "Authorization: Bearer t" localhost:8080/api/v1/admin/status | jq '{plugins, enrich}'

# first scan walkthrough: create → scan (non-blocking) → poll to settled
curl -s -X POST localhost:8080/api/v1/libraries -H 'Authorization: Bearer t' \
  -H 'Content-Type: application/json' \
  -d '{"module_id":"tv","root_path":"<trusted-dir>","display_name":"TV"}'
curl -s -X POST localhost:8080/api/v1/libraries/1/scan -H 'Authorization: Bearer t'
curl -s -H 'Authorization: Bearer t' 'localhost:8080/api/v1/items?library=1&status=ready'

# node-free Go gate
make build && make check    # → exit 0, no node/npm/swag invoked
```

## 8. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Scan 200 but image items carry no EXIF (`sources.image-enricher` absent) | `exiftool` not on PATH → soft-fail (§1). Install it; re-scan or wait out the 30-day `no_data` cooldown (`MELLIFERA_ENRICH_NODATA_COOL`). |
| Server won't start: plugin binary not found | Run `make build-plugin`, or point the `MELLIFERA_*` env var at the binary (§4). |
| Items stuck at `pending` | Check `GET /api/v1/admin/status` enrich counters and the failure ledger (§5); a source may be exhausting retries or in cooldown. |
| webp/heic have no dimensions before enrichment | Expected — stdlib has no decoder; exiftool supplies dims at enrichment (§4). |
| Startup aborts with an admin-token error | `MELLIFERA_ADMIN_TOKEN` is empty — the only fail-fast knob (§2). |
| Item hard-`failed` | Only a cancelled context hard-fails; the next derive pass retries it (`failed → pending`). Inspect `document._stages[].error` for the cause. |
| Disk changes don't surface without a manual scan | The watcher may be degraded to manual-only scanning — check the `watch:` WARN lines. A scan during an absent mount tombstones the library; the next scan after remount self-heals it back. A deleted library's in-gap events at worst log a failed-trigger WARN — the dropped scan attempt resolves the library first and fails cleanly, and the root is dropped at the next tick. |

---

**Cross-references:** [`api-reference.md`](api-reference.md) (HTTP contract) ·
`docs/architecture.md` + `docs/open-questions.md` (authoritative design,
decisions Q6/Q29-D21 ffprobe/exiftool posture) · `openspec/specs/` (behavioral
requirements) · [`backlog.md`](backlog.md) (deferred work).
