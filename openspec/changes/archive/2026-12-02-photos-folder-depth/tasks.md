# photos-folder-depth tasks. One group, ONE code task: the change is web-only
# and single-module (Collection.tsx + its test file — the granularity bound
# allows one task). No closure task, judged against the precedent: the
# library-folder-depth 1.4 closure existed to repair the transient
# store→api compile break across its three groups and to land GATE 2's
# re-run on a multi-package floor — nothing analogous here (no cross-package
# seam, GATE 2 re-runs this duty inside the full web suite anyway). Web
# duty is the vitest file the living spec's own probes run — no tsc, no
# dist regen in any duty.

## 1 - photos folder depth (web)

- [ ] 1.1 Photos folder lane at depth 2 with the all-states law (web): extract the near-duplicated chip-lane JSX into one module-local FolderChipLane component (props: the served folders rows, the active path, the pick callback — MoviesBody's folderLane and PhotosBody's chip row are ~15 byte-identical lines except the pick closure, so the rendered DOM stays byte-identical: role="group" aria-label="Filter by folder", the All chip, one FolderChip per served row with the served label and count); MoviesBody consumes it behaviorally unchanged (its 64 wiring tests in Collection.test.tsx staying green is the acceptance floor — the seeded P3 extraction retires here); PhotosBody mounts useLibraryFolders(props.libraryId, 2) — depth-2 chips with second-level prefixes (the store's shallow-file rule keeps loose files under their folder entry and top-level files under ""), hoists the lane const and renders it in EVERY body state — loading, error, empty, and grid — deleting the early returns that unmount the row behind the refetch it triggered (the MoviesBody lane law); pick semantics untouched (path_prefix / top_level riding usePagedItems' existing folder arg, offset-0 restart, never a client-side post-filter, cache-key law ["library-folders", id, depth ?? 1] untouched); wiring tests in Collection.test.tsx new photos folder-lane block mirroring the movies lane's scenarios adapted: the photos body fetches folders with depth=2 and renders the served prefixes as chips with counts, a chip pick sends path_prefix (then top_level) on /items server-side with the page restarted at offset 0 while the chip row stays mounted through the refetch, All resets, and the row renders in loading, error, empty, and grid states (the movies facet-after-folder composition scenario has no photos counterpart — the photos body mounts no facet lane)
  verify: set -e; cd web && npx vitest run src/pages/collections/Collection.test.tsx || exit 1
