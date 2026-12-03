# Spec Delta

## MODIFIED Requirements

### Requirement: Library folders endpoint

The API SHALL expose `GET /api/v1/libraries/{id}/folders` (browse role group)
returning `{folders:[{path, items}]}` — the distinct relative-path prefixes
(top-level files report `""`) with the number of items under each prefix,
ordered by path. The optional `depth` query parameter SHALL be an integer,
default 1: depth-N groups items under the first N segments of their relative
path — a file shallower than the requested depth groups under all its folder
segments (a loose `vr/x.mp4` file lands in the `vr` entry, never a singleton
entry per file), and depth 1 keeps the first-segment law. A non-integer or
negative depth SHALL fall back to 1; a depth above the cap SHALL clamp to the
cap (5). An unknown id SHALL be 404; an INVISIBLE library (outside the
caller's visible set) SHALL ALSO be 404 `not_found` — hidden ≡ unknown; a
non-integer id SHALL be 400. The endpoint SHALL aggregate in SQL over the
items table without loading documents.

#### Scenario: Folders list depth-1 prefixes with counts

- **WHEN** a photos library contains items under `2026/`, `nature/`, and the root, and the endpoint is called
- **THEN** the response lists one entry per prefix with its item count — `""` for root files — sorted by path, and an unknown id is 404

<!-- wf:probe id=7e1d32a64d7043ff -->
```bash
set -e
grep -q '/folders' internal/api/router.go
go test ./internal/api -run TestLibraryFolders
```
<!-- /wf:probe -->

#### Scenario: An invisible library's folders answer unknown

- **WHEN** a scoped user calls the folders of a library their groups do not carry
- **THEN** the answer is 404 `not_found` with the canonical error body — no path prefix, no count, no existence signal

#### Scenario: Depth-2 groups second-level folders with the shallow-file rule

- **WHEN** a library holds items under `vr/japan/`, `vr/stasyq/`, and loose `vr/*.mp4` files, and the endpoint is called with `depth=2`
- **THEN** the response lists one entry per second-level prefix with its item count — `vr/japan`, `vr/stasyq` — and the loose files aggregate into the `vr` entry, never a singleton entry per file

#### Scenario: An out-of-band depth falls back to the depth-1 law

- **WHEN** the endpoint is called with `depth=abc` or `depth=-3`
- **THEN** the response is the depth-1 aggregate — the same body the endpoint answers without the parameter — and a `depth=99` call answers the depth-5 aggregate

#### Scenario: Photos depth-1 answers stay byte-identical

- **WHEN** the endpoint is called without the parameter on a photos library seeded as before the change
- **THEN** the response is byte-identical to the depth-1 aggregate the change replaced — same entries, same order, same counts
