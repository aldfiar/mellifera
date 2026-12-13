// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState, type ReactElement } from "react";

import {
  SKIP_SEEK_PAST_SECONDS,
  skipSectionPresentingAt,
  type SkipSection,
} from "@/lib/skipSections";

// SkipChip — the skip intro/credits affordance: a soft chip over the
// video's bottom-right corner, rendered whenever the playhead sits inside
// a classified range's presentation window — from ten seconds before its
// start through its end (lib/skipSections — the SPA never fabricates a
// skip range). The chip holds fully visible and clickable for the whole
// windowed stay: no in-range timeout, nothing to re-arm. When the window
// closes, the last-active range moves to the leaving state — rendered
// behind a short opacity exit fade with pointer-events-none, so a stale
// click never seeks with a stale end — and cleared the moment a range
// presents again, so an adjacent range's chip never waits behind the
// fade. Activation reports the seek target — a beat past the range's end
// — plus the range's kind, and the Player routes it through its standard
// seek (credits additionally fires the completed progress write,
// watched-states D3). Color is state: intro sky, credits violet — soft
// pastel, never a pill.

// EXIT_FADE_MS — how long the leaving chip stays mounted behind the
// opacity exit fade before unmounting.
const EXIT_FADE_MS = 300;

const CHIP_COPY: Record<SkipSection["kind"], string> = {
  intro: "Пропустить вступление",
  credits: "Пропустить титры",
};

const CHIP_TONE: Record<SkipSection["kind"], string> = {
  intro: "bg-sky-100/95 text-sky-900 hover:bg-sky-200/95",
  credits: "bg-violet-100/95 text-violet-900 hover:bg-violet-200/95",
};

export interface SkipChipProps {
  /** The classified ranges (lib/skipSections) the playhead is matched against. */
  sections: SkipSection[];
  /** The playhead position in seconds (the Player's timeupdate tracking). */
  currentTime: number;
  /** Activation sink — the Player routes the seek target plus the range's
   * kind (credits activation is the watched-states completion edge, D3). */
  onSkip: (seconds: number, kind: SkipSection["kind"]) => void;
}

export default function SkipChip(props: SkipChipProps): ReactElement | null {
  const { sections, currentTime, onSkip } = props;
  const active = skipSectionPresentingAt(sections, currentTime);
  const [leaving, setLeaving] = useState<SkipSection | null>(null);
  const lastActiveRef = useRef<SkipSection | null>(null);

  // The leaving-state ledger: a presenting range arms the chip and clears
  // any exit fade at once (an adjacent range's chip never waits behind
  // one); when the window closes, the last-active range moves to `leaving`
  // for the exit fade, then unmounts after it.
  useEffect(() => {
    if (active) {
      lastActiveRef.current = active;
      setLeaving(null);
      return;
    }
    const previous = lastActiveRef.current;
    if (!previous) {
      return;
    }
    lastActiveRef.current = null;
    setLeaving(previous);
    const timer = window.setTimeout(() => setLeaving(null), EXIT_FADE_MS);
    return () => window.clearTimeout(timer);
  }, [active]);

  const shown = active ?? leaving;
  if (!shown) {
    return null;
  }

  return (
    <button
      type="button"
      data-testid="skip-chip"
      onClick={active ? () => onSkip(active.end + SKIP_SEEK_PAST_SECONDS, active.kind) : undefined}
      className={`absolute bottom-4 right-4 z-10 rounded-lg px-4 py-2 text-sm font-medium shadow-lg ${
        active
          ? "opacity-100"
          : "pointer-events-none opacity-0 transition-opacity duration-300"
      } ${CHIP_TONE[shown.kind]}`}
    >
      {CHIP_COPY[shown.kind]}
    </button>
  );
}
