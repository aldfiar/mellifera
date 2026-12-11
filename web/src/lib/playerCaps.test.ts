// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ENDPOINTS, getPlayback, playItem } from "@/lib/api";
import { playerCaps, resetPlayerCaps } from "@/lib/playerCaps";

// The session memo's contract: compose once, ride the playback verbs, and
// answer nothing — not even a query parameter — when the device has no
// MediaSource. MediaSource is stubbed per test (jsdom defines none); the
// memo cache is reset in beforeEach so every vector observes a fresh
// composition, as a real session's first playback call would.
beforeEach(() => {
  resetPlayerCaps();
  localStorage.clear();
  vi.restoreAllMocks();
});

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

// stubMediaSource — a probe table: the entries mime the token families the
// fake device supports; every other probe answers false. Returns the probe
// mock so a vector can count the composition's questions.
function stubMediaSource(supportedMimes: string[]): ReturnType<typeof vi.fn> {
  const probe = vi.fn((mime: string) => supportedMimes.includes(mime));
  vi.stubGlobal("MediaSource", { isTypeSupported: probe });
  return probe;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("playerCaps — once-per-session memo", () => {
  it("composes the supported families' tokens in vocabulary order, probing once", () => {
    const probe = stubMediaSource([
      "video/mp4",
      'video/mp4; codecs="hvc1.1.6.L93.B0"',
      'video/webm; codecs="vp8"',
      'video/mp4; codecs="mp4a.40.2"',
    ]);

    expect(playerCaps()).toBe("mp4,hevc,vp8,aac");
    expect(probe).toHaveBeenCalledTimes(17);
  });

  it("serves the composed string from the cache on later calls — no re-probe", () => {
    const probe = stubMediaSource(["video/mp4"]);

    const first = playerCaps();
    const second = playerCaps();
    const third = playerCaps();

    expect(first).toBe("mp4");
    expect(second).toBe(first);
    expect(third).toBe(first);
    expect(probe).toHaveBeenCalledTimes(17);
  });

  it("composes no tokens when nothing is supported — undefined, not an empty string", () => {
    stubMediaSource([]);
    expect(playerCaps()).toBeUndefined();
  });

  it("answers no probe on a device without MediaSource — undefined", () => {
    // jsdom defines no MediaSource; nothing is stubbed here.
    expect(playerCaps()).toBeUndefined();
  });
});

describe("playerCaps — the verbs' absent-probe wire", () => {
  it("rides byte-identical parameterless requests when the device answers no probe", async () => {
    // No MediaSource stub — the memo composes undefined, so both playback
    // verbs must send the exact pre-caps URL: no "?", no caps key.
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() =>
        Promise.resolve(
          jsonResponse({ mode: "direct", state: "none", play_url: "", sections: [] }),
        ),
      );

    await getPlayback("itm_1_abc");
    expect(fetchSpy).toHaveBeenLastCalledWith(
      ENDPOINTS.playback("itm_1_abc"),
      expect.anything(),
    );

    await playItem("itm_1_abc", {});
    expect(fetchSpy).toHaveBeenLastCalledWith(
      ENDPOINTS.play("itm_1_abc"),
      expect.anything(),
    );

    for (const call of fetchSpy.mock.calls) {
      expect((call[0] as string).includes("?")).toBe(false);
    }
  });
});
