# Design handoff — library-folder-depth (session, 2026-12-01)

The change is fully designed (the diagnosis = the store read + the prod folder census).

Prod census (lib 6, adult): depth-2 classes under vr/ — vr/japan 231, vr/stasyq 170,
vr/massage 71, vr/stripper 54, vr/solo 15, ~10 loose files at vr/ top level. Depth-1
today yields ONE chip ("vr") — useless for this library.

FIX SHAPE (ruled):
1. internal/store/libraries.go LibraryFolders(ctx, id, v) gains a depth parameter
   (default 1 = byte-identical photos behavior): the GROUP BY prefix extends to the
   first min(depth-1, slashes) segments — a file shallower than the depth groups under
   its depth-1 prefix (loose vr/*.mp4 files land in the "vr" chip, never singleton
   chips). Depth-1 SQL stays the existing literal (no regression risk).
2. internal/api/handlers.go libraryFolders: ?depth= passthrough (int, default 1,
   invalid/negative → 1; cap at a sane max e.g. 5), viewer scope unchanged.
3. SPA: MoviesBody mounts the PhotosBody folder-chip lane (useLibraryFolders with
   depth 2 + FolderChips-style folder chips + pickFolder → path_prefix on the paged
   usePagedItems — the wiring ALREADY accepts the folder arg; the facets compose
   conjunctively with the folder filter server-side). PhotosBody stays depth-1
   byte-identical. SerialsBody: untouched (series-grain libraries have no folder law).
4. Tests: store (depth-2 grouping incl. the shallow-file rule + depth-1
   byte-identical), api (the param passthrough + default), SPA wiring (the lane mounts
   on MoviesBody, a pick rides path_prefix, facets compose).

NON-GOALS: serial libraries, curating/renaming folders, nested deeper-than-2 navigation.
Prod census + the user's ask: "split on three — jav, massage, striptease for each
subfolder" — the chips mirror the disk (japan/stasyq/massage/stripper/solo/vr), the
user's three names map onto them.
