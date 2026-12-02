# Proposal

## Why

The photos body's folder chip lane is depth-1 only: a photo library with
subfolders-in-subfolders (`euro/classics/…`) serves its second-level prefixes
as chips on the movies body but not on the photos body, so nested photo
folders are unreachable from the collection page. The movies body gained
depth-2 chips and the all-states lane law in `library-folder-depth`
(MoviesBody mounts the folders read at depth 2 and renders the lane in every
body state); PhotosBody still mounts `useLibraryFolders(libraryId)` with no
depth and unmounts its chip row behind loading/error early returns. The store
(`LibraryFolders(ctx, id, depth, v)`) and the api (`?depth=`, default 1, cap
5) already support depth — the gap is web-only.

## What Changes

- PhotosBody mounts the folders read at depth 2 (`useLibraryFolders(props.
  libraryId, 2)`): the photos chip lane serves second-level prefixes exactly
  like the movies lane. The store's shallow-file rule keeps depth-2 chips
  sane for photo trees — loose files group under their folder entry
  (`euro/x.jpg` under `euro`), top-level files under the `""` entry.
- The photos chip lane renders in EVERY body state — loading, error, empty,
  and grid — replacing the early returns that unmount the row behind the
  refetch it triggered (the movies lane's law).
- The near-duplicated lane JSX (MoviesBody's `folderLane` and PhotosBody's
  chip row are ~15 byte-identical lines except the pick closure — the
  extraction `library-folder-depth` seeded as its P3 follow-up) is extracted
  into one module-local `FolderChipLane` component (`folders` / `active` /
  `onPick` props); both bodies consume it. **Decision point for GATE 1**
  (recommendation: fold it in — see Open Questions).
- Wiring tests mirror the movies lane's scenarios, adapted to the photos
  body: the photos body fetches folders with depth=2; a chip pick sends
  `path_prefix` (then `top_level`) on `/items` server-side with the page
  restarted at offset 0 and the row mounted through the refetch; All resets;
  the all-states law (row renders in loading / error / empty / grid). The
  movies change's facet-after-folder composition scenario has NO photos
  counterpart — the photos body mounts no facet lane (facet chips are
  MoviesBody-only); the one-request / no-client-post-filter law is asserted
  by the pick scenario itself.
- Store, api, `api.ts` signatures (`getLibraryFolders` already takes the
  optional depth), and the cache-key law (`["library-folders", id,
  depth ?? 1]`) are UNTOUCHED. MoviesBody behavior is frozen (under the
  extraction option: its diff is behavior-free, and its 64 wiring tests
  staying green is the acceptance floor).

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `web-ui`: the Collection pages requirement's `image` (photos) bullet — the
  subfolder chip row mounts `?depth=2` and renders in every body state.

## Impact

- `web/src/pages/collections/Collection.tsx` — PhotosBody (depth-2 mount,
  all-states lane) and MoviesBody (consumes the shared lane; behavior
  frozen); one new module-local `FolderChipLane` component (net lines
  roughly neutral — two ~15-line copies become one).
- `web/src/pages/collections/Collection.test.tsx` — a new photos
  folder-lane wiring block; existing blocks untouched (the fetch mock
  matches by substring, so the pre-change `/folders` seam keys still answer
  the new `?depth=2` requests).
- No Go code, no `api.ts` signature change, no query-key change.
