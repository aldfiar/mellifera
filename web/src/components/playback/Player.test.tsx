// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactElement } from "react";

import * as apiModule from "@/lib/api";
import type { ItemDTO, PlaybackDescriptor } from "@/lib/api";
import { resetPlayerCaps } from "@/lib/playerCaps";
import Player from "@/components/playback/Player";

// Box 3.4 — the player's Vitest floor, one describe per acceptance axis:
// packaged attach (hls.js loader over the minted playlist URL), section
// seek (a standard media seek onto video.currentTime), partial-vs-complete
// attach (a playlist without ENDLIST is attached exactly like a complete
// one — hls.js live-polls natively), the direct native path (a plain
// <video src> at the minted URL, no hls loader), and the retry affordance
// (state "failed" → the wired POST /play retry callback). hls.js is mocked
// at the module seam (jsdom has no MSE); putProgress at the api seam.

// The fake hls loader: records instances so each attach assertion can read
// exactly what the component handed it (source URL + attached element). The
// audio-track surface (serial-watch-flow 5.3) mirrors the real loader's:
// audioTracks is the manifest's rendition list, audioTrack the selected index.
const hls = vi.hoisted(() => {
  const instances: FakeHls[] = [];
  class FakeHls {
    static isSupported = vi.fn(() => true);
    static Events = { ERROR: "error", AUDIO_TRACKS_UPDATED: "hlsAudioTracksUpdated" };
    loadSource = vi.fn();
    attachMedia = vi.fn();
    destroy = vi.fn();
    on = vi.fn();
    off = vi.fn();
    audioTracks: string[] = ["embedded", "dub", "rus"];
    audioTrack = 0;
    constructor() {
      instances.push(this);
    }
  }
  return { FakeHls, instances };
});

vi.mock("hls.js", () => ({ default: hls.FakeHls }));

const HLS_DESCRIPTOR: PlaybackDescriptor = {
  mode: "hls",
  state: "complete",
  play_url: "/media/itm_1_9/abc123/index.m3u8?token=tok",
  sections: [],
};

const DIRECT_DESCRIPTOR: PlaybackDescriptor = {
  mode: "direct",
  state: "none",
  play_url: "/media/itm_1_9/original?token=tok",
  sections: [],
};

function hlsDescriptor(overrides: Partial<PlaybackDescriptor>): PlaybackDescriptor {
  return { ...HLS_DESCRIPTOR, ...overrides };
}

// FILM_ITEM — the benign AutoNext read answer (watch-flow-polish 3.3): a
// film-shaped item carries no episode facts, so the auto-next card never
// renders in these player-scoped vectors, whatever the ended edge does.
const FILM_ITEM: ItemDTO = {
  id: "itm_1_9",
  module_id: "tv",
  library_id: 1,
  file_id: "file-9",
  relative_path: "Film.mkv",
  media_type: "tv",
  document: {},
  schema_version: 1,
  status: "ready",
};

// wrap — the harness every render in this file rides: AutoNext (mounted
// inside the Player overlay since watch-flow-polish 3.3) needs a
// QueryClient and a Router context. The client is pre-seeded with the
// benign film-shape answers at staleTime Infinity, so the overlay's reads
// resolve synchronously from the cache — no network, no async updates.
function wrap(ui: ReactElement): ReactElement {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(["item", "itm_1_9"], { item: FILM_ITEM });
  client.setQueryData(["watch-defaults"], {
    auto_next_countdown_seconds: 10,
  });
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/items/itm_1_9"]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

function renderPlayer(
  descriptor: PlaybackDescriptor,
  props?: {
    onRetry?: () => void;
    retrying?: boolean;
    subtitleTrackUrl?: string | null;
    voiceoverTrack?: number | null;
    poster?: string | null;
  },
): void {
  render(wrap(<Player itemId="itm_1_9" descriptor={descriptor} {...props} />));
}

function theVideo(): HTMLVideoElement {
  return screen.getByRole("region", { name: "Player" }).querySelector("video") as HTMLVideoElement;
}

beforeEach(() => {
  hls.instances.length = 0;
  hls.FakeHls.isSupported.mockReturnValue(true);
  vi.spyOn(apiModule, "putProgress").mockResolvedValue({
    item_id: "itm_1_9",
    position_seconds: 0,
    updated_at: "",
  });
  // The failure beacon (tv-playback-unblock 4.3): spied like putProgress so
  // no vector reaches the network; the rejected-beacon vector overrides it.
  vi.spyOn(apiModule, "sendPlaybackEvent").mockResolvedValue(undefined);
  // AutoNext's overlay reads (watch-flow-polish 3.3): wrap() normally
  // serves them from its seeds; these spies are the backstop so a refetch
  // can never reach the network in a player vector.
  vi.spyOn(apiModule, "getItem").mockResolvedValue({ item: FILM_ITEM });
  vi.spyOn(apiModule, "getSeries").mockResolvedValue({ items: [] });
  vi.spyOn(apiModule, "getSeriesEpisodes").mockResolvedValue({ items: [] });
  vi.spyOn(apiModule, "fetchWatchDefaults").mockResolvedValue({
    auto_next_countdown_seconds: 10,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Player — packaged attach (hls.js over the stream playlist)", () => {
  it("attaches the minted playlist URL to a <video> through the hls loader", () => {
    renderPlayer(HLS_DESCRIPTOR);

    expect(hls.instances).toHaveLength(1);
    expect(hls.instances[0].loadSource).toHaveBeenCalledWith(HLS_DESCRIPTOR.play_url);
    expect(hls.instances[0].attachMedia).toHaveBeenCalledWith(theVideo());
    // The <video> itself carries NO src — the loader feeds it.
    expect(theVideo().getAttribute("src")).toBeNull();
  });

  it("destroys and rebuilds the loader when the play_url PATH changes (repack)", () => {
    const { rerender } = render(wrap(<Player itemId="itm_1_9" descriptor={HLS_DESCRIPTOR} />));
    rerender(wrap(<Player itemId="itm_1_9" descriptor={hlsDescriptor({ play_url: "/media/itm_1_9/def456/index.m3u8?token=t2" })} />));

    expect(hls.instances).toHaveLength(2);
    expect(hls.instances[0].destroy).toHaveBeenCalled();
    expect(hls.instances[1].loadSource).toHaveBeenCalledWith("/media/itm_1_9/def456/index.m3u8?token=t2");
  });

  it("does NOT rebuild the loader on a token re-mint (same path — D6 amended after live-TV mediaSourceRequiresReset)", () => {
    const { rerender } = render(wrap(<Player itemId="itm_1_9" descriptor={HLS_DESCRIPTOR} />));
    // The poll's refetch answers the same logical descriptor with a freshly
    // minted token: identity (state + tokenless path) is unchanged, so the
    // loader and its MediaSource must survive the refetch.
    rerender(wrap(
      <Player
        itemId="itm_1_9"
        descriptor={hlsDescriptor({ play_url: `${HLS_DESCRIPTOR.play_url.split("?")[0]}?token=t2` })}
      />,
    ));

    expect(hls.instances).toHaveLength(1);
    expect(hls.instances[0].destroy).not.toHaveBeenCalled();
  });
});

describe("Player — partial vs complete attach", () => {
  it("attaches a PARTIAL build exactly like a complete one (native live-poll)", () => {
    renderPlayer(hlsDescriptor({ state: "partial" }));

    // Head-first: the growing playlist is attached, never gated on ENDLIST.
    expect(hls.instances).toHaveLength(1);
    expect(hls.instances[0].attachMedia).toHaveBeenCalledWith(theVideo());
    // The in-progress note is the only packaging-state surface.
    expect(screen.getByText(/Packaging in progress/)).toBeDefined();
  });

  it("renders no in-progress note for a complete build", () => {
    renderPlayer(HLS_DESCRIPTOR);
    expect(screen.queryByText(/Packaging in progress/)).toBeNull();
  });
});

describe("Player — direct native path", () => {
  it("plays the minted URL through the native <video> with NO hls loader", () => {
    renderPlayer(DIRECT_DESCRIPTOR);

    // No loader instance at all — the direct floor is plain src playback.
    expect(hls.instances).toHaveLength(0);
    expect(theVideo().getAttribute("src")).toBe(DIRECT_DESCRIPTOR.play_url);
  });

  it("falls back to the native src when MSE is unavailable (native-HLS browsers)", () => {
    // Re-based on the EXPLICIT single-variant fixture (fix-tv-unblock-2
    // 2.2): the flat floor is the MSE-less path's working lane, and this
    // pin keeps pinning exactly that — a rendition layout refuses instead.
    hls.FakeHls.isSupported.mockReturnValue(false);
    renderPlayer(hlsDescriptor({ layout: "single-variant" }));

    expect(hls.instances).toHaveLength(0);
    expect(theVideo().getAttribute("src")).toBe(HLS_DESCRIPTOR.play_url);
    expect(apiModule.sendPlaybackEvent).not.toHaveBeenCalled();
  });

  it("mounts the native src for a layout-absent (legacy) descriptor when MSE is unavailable", () => {
    // Fail-open (the codecs precedent): a build predating the layout
    // record mounts the floor exactly as before the refusal existed.
    hls.FakeHls.isSupported.mockReturnValue(false);
    renderPlayer(HLS_DESCRIPTOR);

    expect(hls.instances).toHaveLength(0);
    expect(theVideo().getAttribute("src")).toBe(HLS_DESCRIPTOR.play_url);
    expect(apiModule.sendPlaybackEvent).not.toHaveBeenCalled();
  });
});

// Lane selection vs native-HLS claiming browsers (fix-tv-unblock-2 root
// cause A): a browser whose canPlayType('application/vnd.apple.mpegurl') is
// truthy (Safari, TV WebViews) must still take the hls.js lane whenever MSE
// is present — hls.js is the only lane that honors the master's EXT-X-MEDIA
// audio group; the native parse renders the video variant alone, silent.
describe("Player — lane selection (native-HLS claiming browsers)", () => {
  it("takes the hls loader when MSE is supported even though the browser claims native HLS", () => {
    vi.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("probably");
    renderPlayer(HLS_DESCRIPTOR);

    expect(hls.instances).toHaveLength(1);
    expect(hls.instances[0].loadSource).toHaveBeenCalledWith(HLS_DESCRIPTOR.play_url);
    expect(theVideo().getAttribute("src")).toBeNull();
  });

  it("refuses a rendition-layout descriptor on an MSE-less native-HLS device", () => {
    // The TV's shape (root cause A): native-HLS claims, NO MSE. The design
    // pins the fix shape (D6 — the capability probe's dead-end surface):
    // the classified banner (its own rendition-layout-unsupported class)
    // plus exactly ONE beacon, and NO mount — the native parse would render
    // the video variant alone, silent.
    vi.spyOn(HTMLMediaElement.prototype, "canPlayType").mockReturnValue("probably");
    hls.FakeHls.isSupported.mockReturnValue(false);
    renderPlayer(hlsDescriptor({ layout: "rendition" }));

    // The classified banner on the refusal surface — not a media-error
    // class, not device-cannot-decode.
    const banner = screen.getByRole("alert");
    expect(banner.getAttribute("data-media-error-class")).toBe("rendition-layout-unsupported");
    expect(banner.textContent).toContain("rendition-layout-unsupported");
    expect(banner.textContent).toContain("звуковыми дорожками");
    // Exactly ONE beacon, the pinned five-string shape — the detail is the
    // layout string, INV4-clean (no URL, no token).
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledTimes(1);
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledWith(
      "itm_1_9",
      "hls",
      "video-error",
      "rendition-layout-unsupported",
      "rendition",
    );
    // NO mount: zero hls instances, the <video> carries no src.
    expect(hls.instances).toHaveLength(0);
    expect(theVideo().getAttribute("src")).toBeNull();
  });

  it("clears the refusal banner on re-attach (inherited setError(null))", () => {
    hls.FakeHls.isSupported.mockReturnValue(false);
    const { rerender } = render(
      wrap(<Player itemId="itm_1_9" descriptor={hlsDescriptor({ layout: "rendition" })} />),
    );
    expect(screen.queryByRole("alert")).not.toBeNull();

    // A repack swaps the play_url PATH — the attach effect re-runs, the
    // surface starts clean, and the (re-healed, single-variant) descriptor
    // mounts the floor. (A token re-mint deliberately does NOT re-run — D6
    // — so the PATH is what must move here, exactly as in the repack
    // vectors above.)
    rerender(
      wrap(
        <Player
          itemId="itm_1_9"
          descriptor={hlsDescriptor({
            play_url: "/media/itm_1_9/repacked/index.m3u8?token=t2",
            layout: "single-variant",
          })}
        />,
      ),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(theVideo().getAttribute("src")).toBe(
      "/media/itm_1_9/repacked/index.m3u8?token=t2",
    );
  });
});

describe("Player — sections (click-to-seek)", () => {
  const SEEDED: PlaybackDescriptor = {
    ...HLS_DESCRIPTOR,
    sections: [
      { kind: "chapter", start: 90, end: 300, title: "Cold open" },
      { kind: "chapter", start: 3661 },
    ],
  };

  it("seeks the video to the section start on click (standard media seek)", () => {
    renderPlayer(SEEDED);
    const video = theVideo();

    fireEvent.click(screen.getByRole("button", { name: /Cold open/ }));
    expect(video.currentTime).toBe(90);

    fireEvent.click(screen.getByRole("button", { name: /Section 2/ }));
    expect(video.currentTime).toBe(3661);
  });

  it("renders untitled sections with a positional name and the seek target time", () => {
    renderPlayer(SEEDED);
    expect(screen.getByRole("button", { name: /Section 2/ })).toBeDefined();
    expect(screen.getByRole("button", { name: /1:01:01/ })).toBeDefined();
  });

  it("reports no sections surface when the descriptor carries none", () => {
    renderPlayer(HLS_DESCRIPTOR);
    expect(screen.queryByText("Sections")).toBeNull();
  });
});

// The skip landing re-assert guard: a chip activation whose seek lands BACK
// inside the skipped range (the player snapping to a keyframe inside it, a
// stalled readout) is corrected past the end exactly once. The law the pins
// walk: the activation's own seeking event cannot cancel the fresh guard, a
// user seek always can, and a landing outside the armed range — past the
// end-exclusive end or before the start — re-seeks nothing.
describe("Player — skip landing re-assert guard", () => {
  // One classified intro range 90–300: the chip activates at end + 0.5
  // (300.5), the armed range is the whole 90–300.
  const INTRO_DESCRIPTOR: PlaybackDescriptor = {
    ...HLS_DESCRIPTOR,
    sections: [{ kind: "chapter", start: 90, end: 300, title: "intro" }],
  };

  // activate — the chip's activation edge: playhead inside the range, the
  // click, then the engine's own seeking event for the activation seek (the
  // self-seek mark must swallow it — the fresh guard survives its own seek).
  function activate(video: HTMLVideoElement): void {
    video.currentTime = 100;
    fireEvent.timeUpdate(video);
    fireEvent.click(screen.getByTestId("skip-chip"));
    expect(video.currentTime).toBe(300.5);
    fireEvent.seeking(video);
  }

  it("re-seeks a landing back inside the range exactly once, then holds", () => {
    renderPlayer(INTRO_DESCRIPTOR);
    const video = theVideo();

    activate(video);

    // The landing: the playhead reads back INSIDE the armed range.
    video.currentTime = 120;
    fireEvent.timeUpdate(video);
    expect(video.currentTime).toBe(300.5);

    // A second stuck readout re-seeks nothing — the guard was one-shot.
    video.currentTime = 150;
    fireEvent.timeUpdate(video);
    expect(video.currentTime).toBe(150);
  });

  it("a user seek within the window cancels the guard — no re-seek", () => {
    renderPlayer(INTRO_DESCRIPTOR);
    const video = theVideo();

    activate(video);

    // The user's own seek: an unmarked seeking event disarms the guard.
    video.currentTime = 250;
    fireEvent.seeking(video);

    video.currentTime = 120;
    fireEvent.timeUpdate(video);
    expect(video.currentTime).toBe(120);
  });

  it("a landing past the end leaves no re-seek", () => {
    renderPlayer(INTRO_DESCRIPTOR);
    const video = theVideo();

    activate(video);

    video.currentTime = 305;
    fireEvent.timeUpdate(video);
    expect(video.currentTime).toBe(305);
    // Still nothing within the window — the position never enters the range.
    video.currentTime = 310;
    fireEvent.timeUpdate(video);
    expect(video.currentTime).toBe(310);
  });

  it("a landing before the start leaves no re-seek", () => {
    renderPlayer(INTRO_DESCRIPTOR);
    const video = theVideo();

    activate(video);

    video.currentTime = 50;
    fireEvent.timeUpdate(video);
    expect(video.currentTime).toBe(50);
  });

  // The guard re-derives containment from the served list and re-seeks only
  // when the re-derived range IS the armed one: a landing inside a DIFFERENT
  // classified range (the credits, while the intro guard is armed) must ride
  // through untouched.
  it("a landing in a different range than the armed one leaves no re-seek", () => {
    renderPlayer({
      ...INTRO_DESCRIPTOR,
      sections: [
        { kind: "chapter", start: 90, end: 300, title: "intro" },
        { kind: "chapter", start: 400, end: 450, title: "credits" },
      ],
    });
    const video = theVideo();

    activate(video);

    video.currentTime = 420;
    fireEvent.timeUpdate(video);
    expect(video.currentTime).toBe(420);
  });
});

describe("Player — progress reporting (PUT /progress)", () => {
  it("reports the position on pause, and on ended with completed: true (watched-states D3)", () => {
    renderPlayer(HLS_DESCRIPTOR);
    const video = theVideo();

    video.currentTime = 42;
    fireEvent.pause(video);
    expect(apiModule.putProgress).toHaveBeenCalledWith("itm_1_9", 42);

    video.currentTime = 90;
    fireEvent.ended(video);
    expect(apiModule.putProgress).toHaveBeenLastCalledWith("itm_1_9", 90, {
      completed: true,
    });
  });

  it("throttles timeupdate reporting to ≥5 s of drift", () => {
    renderPlayer(HLS_DESCRIPTOR);
    const video = theVideo();

    video.currentTime = 2;
    fireEvent.timeUpdate(video);
    video.currentTime = 4;
    fireEvent.timeUpdate(video);
    expect(apiModule.putProgress).not.toHaveBeenCalled();

    video.currentTime = 10;
    fireEvent.timeUpdate(video);
    expect(apiModule.putProgress).toHaveBeenCalledWith("itm_1_9", 10);
  });

  it("never throws when the progress PUT rejects (best-effort channel)", () => {
    vi.spyOn(apiModule, "putProgress").mockRejectedValue(new Error("offline"));
    renderPlayer(HLS_DESCRIPTOR);
    const video = theVideo();

    expect(() => {
      video.currentTime = 30;
      fireEvent.pause(video);
    }).not.toThrow();
  });
});

describe("Player — retry affordance (pack_failed → POST /play retry)", () => {  it("renders the affordance only for a failed run with a wired callback", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      wrap(<Player itemId="itm_1_9" descriptor={hlsDescriptor({ state: "failed" })} onRetry={onRetry} />),
    );
    expect(screen.getByRole("button", { name: /Retry packaging/ })).toBeDefined();

    // Not failed → no affordance, even with the callback wired.
    rerender(wrap(<Player itemId="itm_1_9" descriptor={HLS_DESCRIPTOR} onRetry={onRetry} />));
    expect(screen.queryByRole("button", { name: /Retry packaging/ })).toBeNull();

    // Failed but no callback wired → no affordance (the page owns the POST).
    rerender(wrap(<Player itemId="itm_1_9" descriptor={hlsDescriptor({ state: "failed" })} />));
    expect(screen.queryByRole("button", { name: /Retry packaging/ })).toBeNull();
  });

  it("invokes the wired retry callback on click and disables while retrying", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      wrap(<Player itemId="itm_1_9" descriptor={hlsDescriptor({ state: "failed" })} onRetry={onRetry} />),
    );
    fireEvent.click(screen.getByRole("button", { name: /Retry packaging/ }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      wrap(<Player itemId="itm_1_9" descriptor={hlsDescriptor({ state: "failed" })} onRetry={onRetry} retrying />),
    );
    const button = screen.getByRole("button", { name: /Retrying/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
});

// serial-watch-flow 5.1/5.3 — the watch-surface additions: the client-
// converted subtitle track rides the <video> as a standard <track> (remounted
// per URL so the browser loads the new bytes), and the voiceover selection is
// the hls audioTrack switch — segments swap, the loader and the video element
// are untouched (no restart).

describe("Player — subtitle track (serial-watch-flow 5.1)", () => {
  it("renders the converted WebVTT as a default subtitles <track> over the video", () => {
    renderPlayer(HLS_DESCRIPTOR, { subtitleTrackUrl: "blob:vtt-1" });

    const track = theVideo().querySelector("track");
    expect(track).not.toBeNull();
    expect(track!.getAttribute("kind")).toBe("subtitles");
    expect(track!.getAttribute("src")).toBe("blob:vtt-1");
    expect(track!.hasAttribute("default")).toBe(true);
  });

  it("swaps the track per URL change and drops it when subtitles turn off", () => {
    const { rerender } = render(
      wrap(<Player itemId="itm_1_9" descriptor={HLS_DESCRIPTOR} subtitleTrackUrl="blob:a" />),
    );
    rerender(
      wrap(<Player itemId="itm_1_9" descriptor={HLS_DESCRIPTOR} subtitleTrackUrl="blob:b" />),
    );
    expect(theVideo().querySelector("track")!.getAttribute("src")).toBe("blob:b");

    rerender(
      wrap(<Player itemId="itm_1_9" descriptor={HLS_DESCRIPTOR} subtitleTrackUrl={null} />),
    );
    expect(theVideo().querySelector("track")).toBeNull();
  });

  it("renders no <track> when no subtitle URL is set", () => {
    renderPlayer(HLS_DESCRIPTOR);
    expect(theVideo().querySelector("track")).toBeNull();
  });
});

describe("Player — voiceover selection (serial-watch-flow 5.3)", () => {
  it("applies the selected voiceover as the hls audioTrack (0 embedded, k+1 voiceovers[k])", () => {
    renderPlayer(HLS_DESCRIPTOR, { voiceoverTrack: 2 });

    expect(hls.instances).toHaveLength(1);
    expect(hls.instances[0].audioTrack).toBe(2);
  });

  it("switches the audioTrack in place when the selection changes — no re-attach", () => {
    const { rerender } = render(
      wrap(<Player itemId="itm_1_9" descriptor={HLS_DESCRIPTOR} voiceoverTrack={0} />),
    );
    rerender(
      wrap(<Player itemId="itm_1_9" descriptor={HLS_DESCRIPTOR} voiceoverTrack={1} />),
    );

    // Exactly one loader for the same play URL: the switch is the native
    // audioTrack operation, never a re-attach (a restart).
    expect(hls.instances).toHaveLength(1);
    expect(hls.instances[0].audioTrack).toBe(1);
  });

  it("registers the audioTracks-updated listener so an early selection survives the manifest parse", () => {
    renderPlayer(HLS_DESCRIPTOR, { voiceoverTrack: 1 });

    expect(hls.instances[0].on).toHaveBeenCalledWith(
      "hlsAudioTracksUpdated",
      expect.any(Function),
    );
  });

  it("leaves the direct lane untouched — no hls loader, no audioTrack", () => {
    renderPlayer(DIRECT_DESCRIPTOR, { voiceoverTrack: 1 });

    expect(hls.instances).toHaveLength(0);
  });
});

// fix-episode-playback 3.1 — the episode page's poster: the frame-grabber
// thumb blob rides the <video> itself as its poster attribute; a null or
// absent prop leaves NO attribute at all — no poster, no broken-image state.
describe("Player — poster (fix-episode-playback 3.1)", () => {
  it("sets the poster attribute from the prop", () => {
    renderPlayer(HLS_DESCRIPTOR, { poster: "blob:thumb-1" });

    expect(theVideo().getAttribute("poster")).toBe("blob:thumb-1");
  });

  it("renders no poster attribute when the prop is null or absent", () => {
    renderPlayer(HLS_DESCRIPTOR, { poster: null });
    expect(theVideo().hasAttribute("poster")).toBe(false);

    cleanup();
    renderPlayer(DIRECT_DESCRIPTOR);
    expect(theVideo().hasAttribute("poster")).toBe(false);
  });
});

// tv-playback-unblock 4.3 — failure surfacing (web-ui delta "Playback
// failure surfacing" + "Playback event beacon client"): the direct lane's
// media error event becomes a named class banner + one best-effort beacon
// (previously the lane failed silently), hls fatals carry type/details/HTTP
// status, banners clear on re-attach, and progress reporting never notices.
// Media errors ride numeric codes — happy-dom does not expose the
// MediaError constructor constants.

// fireHlsFatal — drives the ERROR listener the component registered on the
// mocked loader (the seam jsdom/happy-dom has no real hls.js behind).
function fireHlsFatal(data: Record<string, unknown>): void {
  const call = hls.instances[0].on.mock.calls.find(([event]) => event === "error");
  expect(call).toBeDefined();
  const handler = call![1] as (event: unknown, data: Record<string, unknown>) => void;
  act(() => {
    handler(null, data);
  });
}

// setMediaError — plants the media element's error object (happy-dom leaves
// video.error null; the component reads it off the event's target).
function setMediaError(video: HTMLVideoElement, code: number, message: string): void {
  Object.defineProperty(video, "error", {
    configurable: true,
    value: { code, message },
  });
}

// stubMediaSource — plants the MediaSource the probe reads (playback-capability-gate
// 3.1; jsdom has none of its own, which is exactly why every OTHER vector in
// this file rides the no-MediaSource skip path unchanged). Per-test, restored
// by the afterEach unstubAllGlobals like the api spies above.
function stubMediaSource(supported: boolean): void {
  vi.stubGlobal("MediaSource", { isTypeSupported: vi.fn(() => supported) });
}

describe("Player — failure surfacing (tv-playback-unblock 4.3)", () => {
  it("renders the undecodable-container banner and beacons once on a direct-lane video error", () => {
    renderPlayer(DIRECT_DESCRIPTOR);
    const video = theVideo();
    setMediaError(video, 4, "DEMUXER_ERROR_COULD_NOT_OPEN");

    fireEvent.error(video);

    // Source-not-supported is its own class — the undecodable container.
    const banner = screen.getByRole("alert");
    expect(banner.getAttribute("data-media-error-class")).toBe("source-not-supported");
    expect(banner.textContent).toContain("не декодируется");
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledTimes(1);
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledWith(
      "itm_1_9",
      "direct",
      "video-error",
      "source-not-supported",
      "DEMUXER_ERROR_COULD_NOT_OPEN",
    );
  });

  it("renders a distinct class for the network media error", () => {
    renderPlayer(DIRECT_DESCRIPTOR);
    setMediaError(theVideo(), 2, "");

    fireEvent.error(theVideo());

    const banner = screen.getByRole("alert");
    expect(banner.getAttribute("data-media-error-class")).toBe("network");
    expect(banner.textContent).not.toContain("не декодируется");
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledWith(
      "itm_1_9",
      "direct",
      "video-error",
      "network",
      "no media error message",
    );
  });

  it("renders no banner without an error event", () => {
    renderPlayer(DIRECT_DESCRIPTOR);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(apiModule.sendPlaybackEvent).not.toHaveBeenCalled();
  });

  it("renders the hls fatal banner with type, details and HTTP status, and beacons once", () => {
    renderPlayer(HLS_DESCRIPTOR);

    fireHlsFatal({
      fatal: true,
      type: "networkError",
      details: "manifestLoadError",
      response: { code: 403 },
    });

    const banner = screen.getByRole("alert");
    expect(banner.textContent).toContain("networkError/manifestLoadError");
    expect(banner.textContent).toContain("HTTP 403");
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledTimes(1);
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledWith(
      "itm_1_9",
      "hls",
      "fatal",
      "networkError/manifestLoadError",
      "403",
    );
  });

  it("omits the status from banner and beacon when the fatal carries no response", () => {
    renderPlayer(HLS_DESCRIPTOR);

    fireHlsFatal({ fatal: true, type: "mediaError", details: "bufferAppendError" });

    const banner = screen.getByRole("alert");
    expect(banner.textContent).toContain("mediaError/bufferAppendError");
    expect(banner.textContent).not.toContain("HTTP");
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledWith(
      "itm_1_9",
      "hls",
      "fatal",
      "mediaError/bufferAppendError",
      "no transport status",
    );
  });

  it("sends no beacon and renders no banner for a NON-fatal hls error", () => {
    renderPlayer(HLS_DESCRIPTOR);

    fireHlsFatal({ fatal: false, type: "networkError", details: "bufferStalledError" });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(apiModule.sendPlaybackEvent).not.toHaveBeenCalled();
  });

  it("clears the banner on re-attach (play_url PATH change — a repack)", () => {
    const { rerender } = render(wrap(<Player itemId="itm_1_9" descriptor={DIRECT_DESCRIPTOR} />));
    setMediaError(theVideo(), 4, "");
    fireEvent.error(theVideo());
    expect(screen.queryByRole("alert")).not.toBeNull();

    rerender(
      wrap(
        <Player
          itemId="itm_1_9"
          descriptor={{ ...DIRECT_DESCRIPTOR, play_url: "/media/itm_1_9/repacked/original?token=t2" }}
        />,
      ),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("swallows a failing beacon send and keeps progress reporting working", () => {
    vi.spyOn(apiModule, "sendPlaybackEvent").mockRejectedValue(new Error("offline"));
    renderPlayer(DIRECT_DESCRIPTOR);
    const video = theVideo();
    setMediaError(video, 4, "");

    expect(() => fireEvent.error(video)).not.toThrow();

    // Progress reporting is untouched by the failure surface.
    video.currentTime = 42;
    fireEvent.pause(video);
    expect(apiModule.putProgress).toHaveBeenCalledWith("itm_1_9", 42);
  });
});

describe("Player — pre-mount capability probe (playback-capability-gate 3.1)", () => {
  // The pack's codecs, video first then audio — the wire shape the landed
  // server work composes (internal/api playback.go Codecs, omitempty).
  const PACK_CODECS = ["avc1.64001f", "mp4a.40.2"];

  it("renders the device-unsupported banner, beacons once and does NOT mount on a probe miss", () => {
    stubMediaSource(false);
    renderPlayer(hlsDescriptor({ codecs: PACK_CODECS }));

    const banner = screen.getByRole("alert");
    // Honest device wording naming the codecs (they ride the probe mime in
    // the detail) — no loader fatal, no spinner, no mount.
    expect(banner.textContent).toContain("device-cannot-decode");
    expect(banner.textContent).toContain("avc1.64001f");
    expect(hls.instances).toHaveLength(0);
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledTimes(1);
    expect(apiModule.sendPlaybackEvent).toHaveBeenCalledWith(
      "itm_1_9",
      "hls",
      "video-error",
      "device-cannot-decode",
      'video/mp4; codecs="avc1.64001f,mp4a.40.2"',
    );
  });

  it("mounts with zero behavior change when the probe passes", () => {
    stubMediaSource(true);
    renderPlayer(hlsDescriptor({ codecs: PACK_CODECS }));

    expect(hls.instances).toHaveLength(1);
    expect(hls.instances[0].loadSource).toHaveBeenCalledWith(HLS_DESCRIPTOR.play_url);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(apiModule.sendPlaybackEvent).not.toHaveBeenCalled();
  });

  it("skips the probe and mounts exactly as today when the descriptor answers no codecs", () => {
    // Absent (the field is omitempty — legacy packs predate the recording)
    // and empty alike mean "no probe possible", fail-open.
    renderPlayer(HLS_DESCRIPTOR);
    expect(hls.instances).toHaveLength(1);

    hls.instances.length = 0;
    renderPlayer(hlsDescriptor({ codecs: [] }));
    expect(hls.instances).toHaveLength(1);
  });

  it("mounts exactly as today when MediaSource is absent even with codecs present", () => {
    // jsdom defines no MediaSource — the same floor every other vector in
    // this file rides; codecs on the wire must not change that path.
    renderPlayer(hlsDescriptor({ codecs: PACK_CODECS }));
    expect(hls.instances).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("clears the device banner on re-attach (inherited setError(null))", () => {
    stubMediaSource(false);
    const { rerender } = render(
      wrap(<Player itemId="itm_1_9" descriptor={hlsDescriptor({ codecs: PACK_CODECS })} />),
    );
    expect(screen.queryByRole("alert")).not.toBeNull();

    // A repack swaps the play_url PATH — the attach effect re-runs, the
    // surface starts clean, and the (codec-less) new descriptor mounts.
    // (A token re-mint deliberately does NOT re-run — D6 — so the PATH is
    // what must move here, exactly as in the repack vector above.)
    rerender(
      wrap(
        <Player
          itemId="itm_1_9"
          descriptor={{
            ...HLS_DESCRIPTOR,
            play_url: "/media/itm_1_9/repacked/index.m3u8?token=t2",
          }}
        />,
      ),
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(hls.instances).toHaveLength(1);
  });
});

describe("Player — the playback verbs ride the session caps param", () => {
  // The memo (lib/playerCaps) composes the device's capability tokens once
  // per session; the descriptor GET and the play POST carry it as an
  // additive query. The mount probe above stays the mount authority — this
  // pins only the wire.
  it("carries ?caps=<composed tokens> on both verbs when the device answers the probe", async () => {
    stubMediaSource(true);
    resetPlayerCaps();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify(HLS_DESCRIPTOR), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      );

    await apiModule.getPlayback("itm_1_9");
    await apiModule.playItem("itm_1_9", {});

    // Every supported family contributes its token, in vocabulary order.
    const caps =
      "mp4,matroska,webm,h264,hevc,vp8,vp9,av1,aac,mp3,ac3,eac3,flac,opus,vorbis,dts,truehd";
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      `${apiModule.ENDPOINTS.playback("itm_1_9")}?caps=${encodeURIComponent(caps)}`,
      expect.anything(),
    );
    expect(fetchSpy).toHaveBeenLastCalledWith(
      `${apiModule.ENDPOINTS.play("itm_1_9")}?caps=${encodeURIComponent(caps)}`,
      expect.anything(),
    );
    for (const call of fetchSpy.mock.calls) {
      expect(call[0]).toContain("caps=");
    }
  });
});

