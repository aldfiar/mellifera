// SPDX-License-Identifier: Apache-2.0

// The SPA's decoder capability declaration: the same closed vocabulary the
// server parses — container tokens mp4/matroska/webm, video
// h264/hevc/vp8/vp9/av1, audio aac/mp3/ac3/eac3/flac/opus/vorbis/dts/truehd.
// Each token is probed once with a representative MIME via
// MediaSource.isTypeSupported (a per-family representational sniff, not a
// decoder table — the SPA cannot know profile/level limits, and the TV-only
// limits are server-side facts). The composed token string is cached at
// module level: one probe composition per session, whatever how many
// playback verbs fire. The memo ONLY feeds the additive caps query parameter
// on the playback verbs — it never gates rendering, and the Player's
// mount-time descriptor-codec probe stays the authority for what mounts.
//
// A device without MediaSource (old browsers, or any JS environment without
// MSE) answers no probe: playerCaps() is undefined and the verbs ride
// byte-identical parameterless requests. A probe that answers nothing
// supported composes no tokens and rides the same parameterless requests.
const CAPS_PROBES: ReadonlyArray<readonly [token: string, mime: string]> = [
  ["mp4", "video/mp4"],
  ["matroska", "video/x-matroska"],
  ["webm", "video/webm"],
  ["h264", 'video/mp4; codecs="avc1.42E01E"'],
  ["hevc", 'video/mp4; codecs="hvc1.1.6.L93.B0"'],
  ["vp8", 'video/webm; codecs="vp8"'],
  ["vp9", 'video/webm; codecs="vp09.00.10.08"'],
  ["av1", 'video/mp4; codecs="av01.0.01M.08"'],
  ["aac", 'video/mp4; codecs="mp4a.40.2"'],
  ["mp3", 'video/mp4; codecs="mp3"'],
  ["ac3", 'video/mp4; codecs="ac-3"'],
  ["eac3", 'video/mp4; codecs="ec-3"'],
  ["flac", 'video/mp4; codecs="flac"'],
  ["opus", 'video/mp4; codecs="opus"'],
  ["vorbis", 'video/webm; codecs="vorbis"'],
  ["dts", 'video/mp4; codecs="dts"'],
  ["truehd", 'video/mp4; codecs="truehd"'],
];

let cached: string | undefined;
let composed = false;

// playerCaps — the session-stable capability token string ("mp4,h264,aac"),
// or undefined when the device answers no probe. Composed on first call,
// then served from the module cache for the rest of the session.
export function playerCaps(): string | undefined {
  if (!composed) {
    composed = true;
    cached = composeCaps();
  }
  return cached;
}

// resetPlayerCaps — the test seam: the memo is once-per-SESSION by design,
// so a test that re-stubs MediaSource must clear the cache to observe the
// fresh composition. Production code never calls this.
export function resetPlayerCaps(): void {
  composed = false;
  cached = undefined;
}

function composeCaps(): string | undefined {
  if (
    typeof MediaSource === "undefined" ||
    typeof MediaSource.isTypeSupported !== "function"
  ) {
    return undefined;
  }
  const tokens = CAPS_PROBES.filter(([, mime]) =>
    MediaSource.isTypeSupported(mime),
  ).map(([token]) => token);
  return tokens.length > 0 ? tokens.join(",") : undefined;
}
