// SPDX-License-Identifier: Apache-2.0
import type { ReactElement } from "react";

import type { FacetDTO, FacetSelection } from "@/lib/api";
import { cn } from "@/lib/utils";

// FacetChips — the facet filter lane for the serial/film
// collection grids: one chip group per served facet, one chip per counted
// value, SERVED BYTES ONLY — values render verbatim (Cyrillic and machine
// casing intact, never re-cased or transliterated) and the served order
// (count desc, value asc — the browse-side build's law) is never re-sorted.
//
// The lane is SERVED-PARAM-DRIVEN: every facet
// carries its query param on the wire (FacetDTO.param) and the component
// renders every served facet with non-empty values — selection, active state
// and toggles all key by that param. NO client-side key→param map and no
// hardcoded key union: a new declared facet renders with zero lane changes.
//
// Wiring is the caller's concern, passed in as `exclude`: params the riding
// endpoint does not accept are NOT RENDERED rather than dead chrome — the
// movies grid passes ["status"] because /items' `status` name is pinned to
// the enrichment-lifecycle filter; the serial grid excludes nothing.
//
// Absence laws:
//   - photo libraries never MOUNT this component (Collection's PhotosBody
//     body arm) — a photo library's served facets list is empty anyway, but
//     the structural absence is the grid-shape law;
//   - a facet key no document carries is absent from the served list and so
//     from the chips (honest absence — no empty groups);
//   - a served facet with a blank param contributes no chips (the absence
//     law the wire mirrors — nothing to ride the listing query on);
//   - undefined facets (query loading, or a failed/unwired 503 read) render
//     NOTHING — the chips are additive chrome, never a blocker or a spinner.
//
// Selection is single-value per param (the server takes one value per param),
// conjunct across params; active = the `chip-active` color change (the
// palette's primary token — the same selection law as Home's type chips),
// announced to AT through aria-pressed. Toggling is the caller's onToggle —
// the component owns no state.
export function FacetChips(props: {
  facets?: FacetDTO[];
  exclude?: readonly string[];
  active: FacetSelection;
  onToggle: (param: string, value: string) => void;
}): ReactElement | null {
  const excluded = props.exclude ?? [];
  const served = (props.facets ?? []).filter(
    (facet) =>
      facet.param !== "" &&
      !excluded.includes(facet.param) &&
      facet.values.length > 0,
  );
  if (served.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-col gap-2">
      {served.map((facet) => (
        <div
          key={facet.param}
          role="group"
          aria-label={`Filter by ${facet.param}`}
          className="flex flex-wrap items-center gap-1"
        >
          {facet.values.map((entry) => {
            const active = props.active[facet.param] === entry.value;
            return (
              <button
                key={entry.value}
                type="button"
                className={cn("chip", active && "chip-active")}
                aria-pressed={active}
                onClick={() => props.onToggle(facet.param, entry.value)}
              >
                {entry.value}
                <span className="tabular-nums">{String(entry.count)}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
