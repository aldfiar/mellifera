// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

import SkipChip from "@/components/playback/SkipChip";
import type { SkipSection } from "@/lib/skipSections";

// The chip's acceptance axes: it renders across the presentation window —
// from ten seconds before a classified range's start through its end
// (pre-roll included, honest absence before and between) — and stays fully
// visible and clickable for the whole windowed stay (no timeout, no fade,
// nothing to re-arm); leaving the window exits behind the fade with the
// chip inert, and an adjacent range's chip renders the moment its window
// opens; activation reports a beat past the range's end — the Player
// routes that through its standard seekTo (asserted here through the
// recorded onSkip sink).

const RANGES: SkipSection[] = [
  { kind: "intro", start: 0, end: 90 },
  { kind: "credits", start: 4000, end: 4100 },
];

// Adjacent ranges: the credits window opens the moment the intro range
// ends (100 - 10 = 90), so crossing the boundary is a range-to-range
// transition with no gap.
const ADJACENT: SkipSection[] = [
  { kind: "intro", start: 0, end: 90 },
  { kind: "credits", start: 100, end: 200 },
];

function renderChip(currentTime: number, sections: SkipSection[] = RANGES, onSkip = vi.fn()) {
  const view = render(
    <SkipChip sections={sections} currentTime={currentTime} onSkip={onSkip} />,
  );
  return { ...view, onSkip };
}

function rerenderChip(
  view: ReturnType<typeof renderChip>,
  currentTime: number,
  sections: SkipSection[] = RANGES,
) {
  view.rerender(<SkipChip sections={sections} currentTime={currentTime} onSkip={view.onSkip} />);
}

function theChip(): HTMLElement {
  return screen.getByTestId("skip-chip");
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("chip_renders_across_the_presentation_window", () => {
  it("renders the intro copy inside an intro range and the credits copy inside a credits range", () => {
    const { rerender } = renderChip(45);
    expect(screen.getByText("Пропустить вступление")).toBeDefined();

    rerender(<SkipChip sections={RANGES} currentTime={4050} onSkip={vi.fn()} />);
    expect(screen.getByText("Пропустить титры")).toBeDefined();
  });

  it("renders the credits copy inside the pre-roll window and activating it seeks past that range's end", () => {
    const { onSkip } = renderChip(3995); // credits.start - 10 = 3990
    expect(screen.getByText("Пропустить титры")).toBeDefined();
    expect(theChip().className).not.toContain("opacity-0");

    fireEvent.click(theChip());
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledWith(4100.5, "credits");
  });

  it("renders no chip before the pre-roll window, outside every range, and without ranges", () => {
    const { rerender } = renderChip(3989); // one second shy of the credits window
    expect(screen.queryByTestId("skip-chip")).toBeNull();

    rerender(<SkipChip sections={RANGES} currentTime={100} onSkip={vi.fn()} />); // between the windows
    expect(screen.queryByTestId("skip-chip")).toBeNull();

    rerender(<SkipChip sections={RANGES} currentTime={5000} onSkip={vi.fn()} />);
    expect(screen.queryByTestId("skip-chip")).toBeNull();

    rerender(<SkipChip sections={[]} currentTime={45} onSkip={vi.fn()} />);
    expect(screen.queryByTestId("skip-chip")).toBeNull();
  });
});

describe("chip_holds_for_the_whole_windowed_stay", () => {
  it("stays visible and clickable well past four seconds — no timeout, no fade", () => {
    vi.useFakeTimers();
    const { onSkip } = renderChip(45);
    expect(theChip().className).not.toContain("opacity-0");

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(theChip().className).not.toContain("opacity-0");

    // The late click still fires the sink with end + SKIP_SEEK_PAST_SECONDS.
    fireEvent.click(theChip());
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onSkip).toHaveBeenCalledWith(90.5, "intro");
  });

  it("a seek landing within the same range after four seconds keeps it visible and clickable", () => {
    vi.useFakeTimers();
    const view = renderChip(45);
    act(() => {
      vi.advanceTimersByTime(4000);
    });

    rerenderChip(view, 60);
    expect(theChip().className).not.toContain("opacity-0");
    expect(view.onSkip).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(theChip().className).not.toContain("opacity-0");

    fireEvent.click(theChip());
    expect(view.onSkip).toHaveBeenCalledWith(90.5, "intro");
  });
});

describe("leaving_the_window_exits_behind_the_fade", () => {
  it("leaving the range keeps the last-active chip mounted inert behind the exit fade, then unmounts", () => {
    vi.useFakeTimers();
    const view = renderChip(45);

    rerenderChip(view, 200);
    expect(screen.getByText("Пропустить вступление")).toBeDefined();
    expect(theChip().className).toContain("opacity-0");
    expect(theChip().className).toContain("pointer-events-none");

    // The exiting chip accepts no activation — a stale click must not seek
    // with a stale end.
    fireEvent.click(theChip());
    expect(view.onSkip).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("skip-chip")).toBeNull();
  });

  it("re-entry inside the same range clears the leaving state — the chip returns fully visible", () => {
    vi.useFakeTimers();
    const view = renderChip(45);

    rerenderChip(view, 200);
    expect(theChip().className).toContain("opacity-0");

    rerenderChip(view, 50);
    expect(theChip().className).not.toContain("opacity-0");
    expect(view.onSkip).not.toHaveBeenCalled();
  });

  it("crossing a range's end into the next range's pre-roll renders the next chip immediately", () => {
    vi.useFakeTimers();
    const view = renderChip(80, ADJACENT);
    expect(screen.getByText("Пропустить вступление")).toBeDefined();

    rerenderChip(view, 91, ADJACENT); // past intro.end, inside credits pre-roll (100 - 10)
    expect(screen.getByText("Пропустить титры")).toBeDefined();
    expect(theChip().className).not.toContain("opacity-0");

    fireEvent.click(theChip());
    expect(view.onSkip).toHaveBeenCalledTimes(1);
    expect(view.onSkip).toHaveBeenCalledWith(200.5, "credits");
  });
});

describe("activation_seeks_past_section_end", () => {
  it("seeks a beat past the intro range's end through the wired sink", () => {
    const { onSkip } = renderChip(45);
    fireEvent.click(theChip());
    expect(onSkip).toHaveBeenCalledTimes(1);
    // The kind rides the activation too — the Player's credits-completion
    // signal (watched-states D3); intro must never carry it.
    expect(onSkip).toHaveBeenCalledWith(90.5, "intro");
  });

  it("seeks a beat past the credits range's end", () => {
    const { onSkip } = renderChip(4050);
    fireEvent.click(theChip());
    expect(onSkip).toHaveBeenCalledWith(4100.5, "credits");
  });
});
