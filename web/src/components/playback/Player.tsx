// SPDX-License-Identifier: Apache-2.0
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import Hls from "hls.js";

import type { PlaybackDescriptor } from "@/lib/api";
import { putProgress, sendPlaybackEvent } from "@/lib/api";
import type { PlaybackEventMode, PlaybackEventPhase } from "@/lib/api";
import {
  skipSectionAt,
  skipSections,
  SKIP_SEEK_PAST_SECONDS,
  type SkipKind,
} from "@/lib/skipSections";
import SkipChip from "@/components/playback/SkipChip";
import AutoNext from "@/components/playback/AutoNext";
import ApkDownload from "@/components/ApkDownload";

// Player — the packaged-playback surface for ONE item (spec "Playback
// descriptor and verb split" consumer side). Two lanes, zero client logic:
//
//   - mode "hls": the stream playlist via hls.js (the FULL build — its
//     audio-track controller populates hls.audioTracks and fetches the
//     master's EXT-X-MEDIA renditions, which the voiceover switch at
//     hls.audioTrack below needs; the light build ships no controller and
//     plays rendition packs silent, fix-hls-light-audio); on browsers with
//     native HLS the plain src path below takes over automatically
//     (Hls.isSupported() gate). The playlist
//     is attached REGARDLESS of packaging state: a partial build (no
//     ENDLIST) is attached and live-polled by hls.js natively — that is the
//     head-first contract, not a special case.
//   - mode "direct": the native <video> at the minted play_url (the direct
//     floor — original bytes, range-served; the descriptor's cookie plus the
//     URL's query token authenticate every fetch).
//
// Sections: the descriptor's chapter-kind list, each a click-to-seek onto
// video.currentTime — a STANDARD media seek, so a TV remote's transport keys
// behave identically. Skip chip (watch-flow-polish 3.1): the descriptor's
// classified intro/credits ranges (lib/skipSections, D2 — SPA-side on served
// data) surface a soft chip over the video's bottom-right while the playhead
// is inside one; activation is the same standard seek, a beat past the
// range's end. Auto-next (watch-flow-polish 3.3): the video's ended edge
// opens the «Следующая серия» card over the overlay (AutoNext — episodes only,
// session-cancellable, served countdown); the card's reads run for the whole
// playback so they are warm before any episode can end.
// Progress: best-effort PUT /progress/{item_id} reporting
// (throttled to ≥5 s of drift, plus pause/ended/unmount) — a progress
// failure never interrupts playback. The two explicit-completion edges
// (watched-states D3) — the video's ended edge and the SkipChip credits
// activation — carry `completed: true` on the write and force past the
// floor-second reporting dedupe.
//
// Retry: a failed packaging run (state "failed") renders the retry affordance
// wired to the page's onRetry (POST /play {retry:true}) — the ONLY playback
// mutation (D-7).

// PROGRESS_DRIFT_SECONDS — the reporting throttle: report when the playhead
// has moved ≥5 s since the last report (plus the pause/ended/unmount edges).
const PROGRESS_DRIFT_SECONDS = 5;

// MEDIA_ERROR_CLASSES — the DOM MediaError.code vocabulary (tv-playback-unblock
// 4.3) as bare numbers: the constructor constants are not universally exposed
// (happy-dom among them), the codes themselves are stable by spec. The class
// names the failure for the banner and the beacon; "source-not-supported" is
// the undecodable-container case — the class the direct floor fails with.
const MEDIA_ERROR_CLASSES: Record<number, string> = {
  1: "aborted", // MEDIA_ERR_ABORTED
  2: "network", // MEDIA_ERR_NETWORK
  3: "decode", // MEDIA_ERR_DECODE
  4: "source-not-supported", // MEDIA_ERR_SRC_NOT_SUPPORTED
};

// mediaErrorClass — the banner/beacon name for a media element's error, or
// "unknown" when the element carries none (the event without the object).
function mediaErrorClass(error: MediaError | null): string {
  if (!error) {
    return "unknown";
  }
  return MEDIA_ERROR_CLASSES[error.code] ?? "unknown";
}

// SKIP_REASSERT_WINDOW_MS — how long the skip landing guard stays armed:
// an activation whose seek lands back inside the skipped range must be
// corrected within this window; past it the guard disarms honestly (the
// player settled where it is on purpose).
const SKIP_REASSERT_WINDOW_MS = 2000;

// SkipGuard — the armed landing-guard state: the range the activation
// jumped past (containment needs both bounds — start inclusive, end
// exclusive) plus the arm timestamp the window check reads.
interface SkipGuard {
  start: number;
  end: number;
  armedAtMs: number;
}

// PlayerError — the surfacing banner's content, lane-tagged so the two
// lanes' wordings stay distinct (web-ui delta "Playback failure surfacing"):
// the direct lane names the media error class, the hls lane carries
// type/details and the failing request's HTTP status when one is present.
interface PlayerError {
  lane: "direct" | "hls";
  code: string;
  status: number | null;
  detail: string;
}

export interface PlayerProps {
  itemId: string;
  descriptor: PlaybackDescriptor;
  /** Wired by the page to POST /play {retry:true}; the affordance renders only when set. */
  onRetry?: () => void;
  /** True while the retry POST is in flight (disables the affordance). */
  retrying?: boolean;
  /** Object URL of the converted WebVTT subtitle track (serial-watch-flow 5.1);
   *  null/absent = subtitles off. Remounted per URL so the browser reloads it. */
  subtitleTrackUrl?: string | null;
  /** Selected voiceover as the hls audioTrack index (serial-watch-flow 5.3):
   *  0 = embedded audio, k+1 = the descriptor's k-th voiceover (the pack
   *  lane's pinned build order). hls lane only — switching never restarts
   *  the video; null/absent leaves the loader's default rendition. */
  voiceoverTrack?: number | null;
  /** Poster frame (fix-episode-playback R4): the item's frame-grabber thumb
   *  blob object URL, handed over by the page. Rendered as the <video>'s
   *  poster attribute; null/absent = no attribute at all — no poster and no
   *  broken-image state. */
  poster?: string | null;
}

export default function Player(props: PlayerProps): ReactElement {
  const { itemId, descriptor } = props;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<InstanceType<typeof Hls> | null>(null);
  const reportedRef = useRef(0);
  // The skip landing guard (one-shot, refs — never state, it drives no
  // rendering): armed by a chip activation so a seek that lands BACK inside
  // the skipped range — the player snapping to a keyframe inside it, a
  // stalled readout — re-seeks past the end exactly once. skipSelfSeekRef
  // marks the activation's own seeking event so the guard cannot cancel
  // itself; any other seeking event is a user seek and cancels it.
  const skipGuardRef = useRef<SkipGuard | null>(null);
  const skipSelfSeekRef = useRef(false);
  const [error, setError] = useState<PlayerError | null>(null);
  // Playhead read for the overlay chip: `timeupdate` is the standard
  // position signal — the chip itself decides in-range rendering, no
  // throttling here (the progress reporting throttle below is separate).
  const [playhead, setPlayhead] = useState(0);
  // The ended edge (watch-flow-polish 3.3): the auto-next card's open
  // window, tracked here so the card never outlives it (see the effect
  // below).
  const [ended, setEnded] = useState(false);

  const isHls = descriptor.mode === "hls";
  // The attach identity (tv-playback-unblock D6, amended at GATE 2 by live-TV
  // evidence): play_url's query token is re-minted on every descriptor GET,
  // so the attach effects key on the tokenless PATH — a re-mint must never
  // rebuild the h.js loader / MSE (the TV webview answers such churn with a
  // fatal mediaSourceRequiresReset; the fresh token is still what loadSource
  // OPENS, it just doesn't drive the effect).
  const playPath = descriptor.play_url.split("?")[0];

  // beacon — one best-effort playback event per failure edge (web-ui delta
  // "Playback event beacon client"): sendPlaybackEvent already swallows every
  // outcome (never rejects, never retries — the api.ts swallow-everything
  // posture); the catch only keeps the floating promise from ever becoming an
  // unhandled rejection, and progress reporting never touches this path.
  const beacon = (
    mode: PlaybackEventMode,
    phase: PlaybackEventPhase,
    code: string,
    detail: string,
  ): void => {
    sendPlaybackEvent(itemId, mode, phase, code, detail).catch(() => {
      // swallowed — the beacon is never load-bearing
    });
  };

  // report — the player's ONE progress write helper (watched-states D3):
  // every write — throttled playhead reporting, the pause/unmount flush, and
  // the two explicit-completion edges — goes through it. `completed` marks
  // the watched-states completion edges (the video `ended` edge and the
  // SkipChip credits activation): the write carries `completed: true` and
  // BYPASSES the floor-second `reportedRef` dedupe — finishing at an
  // already-reported second is exactly the edge this flag exists for, and
  // the dedupe must not silently swallow it. Unflagged writes keep the
  // two-arg putProgress call (no params object rides the wire). Memoized on
  // itemId so the reporting effect below can name it without re-subscribing
  // its listeners per render.
  const report = useCallback(
    (position: number, completed = false): void => {
      const seconds = Math.floor(position);
      if (!completed && seconds === reportedRef.current) {
        return;
      }
      reportedRef.current = seconds;
      const write = completed
        ? putProgress(itemId, seconds, { completed: true })
        : putProgress(itemId, seconds);
      write.catch(() => {
        // progress is never load-bearing — swallow and keep playing
      });
    },
    [itemId],
  );

  // The classified intro/credits ranges (watch-flow-polish 3.1, D2): pure
  // SPA-side classification of the served sections — re-derived only when
  // the descriptor's section list changes.
  const skipRanges = useMemo(
    () => skipSections(descriptor.sections),
    [descriptor.sections],
  );

  // Attach — keyed on the play URL (a repack or re-mint swaps it). The hls
  // loader is destroyed on change/unmount; the direct lane resets the src.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    reportedRef.current = 0;
    // A stale guard never crosses a re-attach: fresh playback starts with
    // no armed range (the ended-edge reset below is the same posture).
    skipGuardRef.current = null;
    skipSelfSeekRef.current = false;
    // A banner never outlives its attach: a repack (a different play_url
    // PATH) re-runs this effect and the surface starts clean (web-ui delta
    // "Playback failure surfacing" — banners clear on re-attach). A re-mint
    // (token-only change, same path) deliberately does NOT re-run — see the
    // playPath note above.
    setError(null);
    if (isHls && Hls.isSupported()) {
      // The pre-mount capability probe (playback-capability-gate 3.1, D3):
      // when the descriptor names the pack's codecs, compose ONE probe —
      // video codec plus the first audio codec, the device's default mount —
      // and ask MediaSource BEFORE any loader exists. A miss renders the
      // honest device-unsupported banner (never a spinner, never the loader's
      // cryptic fatal) and beacons device-cannot-decode once; no mount
      // happens. Absent/empty codecs (legacy packs, fail-open) or a device
      // without MediaSource skips the probe entirely — the mount below is
      // byte-for-byte today's; a probe pass mounts with zero behavior
      // change. Clear-on-re-attach is inherited: the setError(null) above
      // re-runs with every attach (playPath-keyed, D6).
      const codecs = descriptor.codecs;
      if (codecs && codecs.length > 0 && typeof MediaSource !== "undefined") {
        const probeMime =
          codecs.length > 1
            ? `video/mp4; codecs="${codecs[0]},${codecs[1]}"`
            : `video/mp4; codecs="${codecs[0]}"`;
        if (!MediaSource.isTypeSupported(probeMime)) {
          setError({
            lane: "hls",
            code: "device-cannot-decode",
            status: null,
            detail: probeMime,
          });
          beacon("hls", "video-error", "device-cannot-decode", probeMime);
          return;
        }
      }
      const hls = new Hls();
      hlsRef.current = hls;
      hls.loadSource(descriptor.play_url);
      hls.attachMedia(video);
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) {
          return;
        }
        const code = `${data.type}/${data.details}`;
        const status = data.response?.code ?? null;
        // D7 requires five non-empty strings; a MEDIA_ERROR fatal carries no
        // HTTP response — fall through to the underlying error's message so
        // the beacon always lands (live TV 2026-10-31: detail "" 400'd away
        // exactly on the mediaSourceRequiresReset edge the server needed).
        const detail =
          status !== null
            ? String(status)
            : (data.error?.message?.slice(0, 200) || "no transport status");
        setError({ lane: "hls", code, status, detail });
        beacon("hls", "fatal", code, detail);
      });
      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }
    // Direct floor (and HLS on native-HLS browsers): standard src playback.
    // The media element's error event is the lane's only failure signal —
    // previously it failed silently (the eternal-spinner postmortem edge);
    // the class banner plus the beacon is the fix (tv-playback-unblock 4.3).
    //
    // The refusal (fix-tv-unblock-2 2.2): on this path an MSE-less browser
    // (native HLS parse only) cannot honor a rendition layout's audio
    // groups — a plain src mount renders the video variant ALONE, silent
    // (root cause A). A rendition descriptor refuses honestly instead:
    // exactly the capability probe's dead-end surface (banner + one beacon,
    // no mount — D6), with the beacon riding the closed phase vocabulary
    // (video-error) and its detail just the layout string (INV4-clean — no
    // URL, no token). single-variant or an absent layout (legacy builds,
    // fail-open) mounts the floor exactly as below — the flat floor stays
    // the MSE-less path's working lane. Clear-on-re-attach is inherited:
    // the setError(null) above re-runs with every attach.
    if (isHls && descriptor.layout === "rendition") {
      setError({
        lane: "hls",
        code: "rendition-layout-unsupported",
        status: null,
        detail: "rendition",
      });
      beacon("hls", "video-error", "rendition-layout-unsupported", "rendition");
      return;
    }
    video.src = descriptor.play_url;
    const onVideoError = (): void => {
      const mediaError = video.error;
      const code = mediaErrorClass(mediaError);
      // Non-empty guarantee (D7 five-string shape): some browsers leave the
      // MediaError message empty — the code already names the class.
      const detail = mediaError?.message || "no media error message";
      setError({ lane: "direct", code, status: null, detail });
      beacon("direct", "video-error", code, detail);
    };
    video.addEventListener("error", onVideoError);
    return () => {
      video.removeEventListener("error", onVideoError);
      video.removeAttribute("src");
      video.load();
    };
  }, [playPath, isHls, itemId]);

  // Voiceover rendition (serial-watch-flow 5.3): the page's selection maps
  // document order → hls.audioTrack (0 = embedded, k+1 = the descriptor's
  // k-th voiceover — the pack lane's pinned rendition order). Setting
  // audioTrack is hls.js's native switch: segments swap, the video element
  // and its playhead are untouched — no restart. Re-applied on every
  // (re)attach (play_url change) AND on selection change; the
  // AUDIO_TRACKS_UPDATED listener covers a selection made before the
  // manifest's audio groups are known. Direct builds have no hls loader —
  // the page disables the control there.
  const voiceoverTrack = props.voiceoverTrack ?? null;
  useEffect(() => {
    const hls = hlsRef.current;
    if (!hls || voiceoverTrack === null) {
      return;
    }
    const apply = (): void => {
      if (
        Array.isArray(hls.audioTracks) &&
        voiceoverTrack < hls.audioTracks.length &&
        hls.audioTrack !== voiceoverTrack
      ) {
        hls.audioTrack = voiceoverTrack;
      }
    };
    apply();
    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, apply);
    return () => {
      hls.off(Hls.Events.AUDIO_TRACKS_UPDATED, apply);
    };
  }, [voiceoverTrack, playPath, isHls]);

  // Progress reporting — best-effort; the playhead edges (pause/ended) and
  // unmount flush the tail position. The ended edge is one of the two
  // explicit-completion edges (watched-states D3): finishing the file
  // finishes the episode — its write carries `completed: true` (see report).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const onTimeUpdate = (): void => {
      if (Math.abs(video.currentTime - reportedRef.current) >= PROGRESS_DRIFT_SECONDS) {
        report(video.currentTime);
      }
    };
    const onEdge = (): void => report(video.currentTime);
    const onEnded = (): void => report(video.currentTime, true);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("pause", onEdge);
    video.addEventListener("ended", onEnded);
    return () => {
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("pause", onEdge);
      video.removeEventListener("ended", onEnded);
      if (video.currentTime > 0) {
        report(video.currentTime); // flush the tail on unmount
      }
    };
  }, [itemId, report]);

  // Playhead tracking — the skip chip's in-range input (watch-flow-polish
  // 3.1): every timeupdate re-reads currentTime; the chip renders only while
  // the position sits inside a classified range.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const onTime = (): void => setPlayhead(video.currentTime);
    video.addEventListener("timeupdate", onTime);
    return () => video.removeEventListener("timeupdate", onTime);
  }, []);

  // Skip landing guard enforcement — the seeking/timeupdate pair behind the
  // refs above. A seeking event either consumes the activation's self-seek
  // mark or cancels the guard (a user seek wins, always). A timeupdate
  // landing inside the armed range within the window re-seeks past the
  // range's end exactly ONCE: the guard disarms first, and the target sits
  // outside the end-exclusive range, so the correction can never loop.
  // Expiry is checked at readout — past the window the guard disarms
  // without seeking.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    const onSeeking = (): void => {
      if (skipSelfSeekRef.current) {
        skipSelfSeekRef.current = false;
        return;
      }
      skipGuardRef.current = null;
    };
    const onTime = (): void => {
      const guard = skipGuardRef.current;
      if (!guard) {
        return;
      }
      if (Date.now() - guard.armedAtMs >= SKIP_REASSERT_WINDOW_MS) {
        skipGuardRef.current = null;
        return;
      }
      // Containment re-derives from the served list (skipSectionAt) rather
      // than trusting the armed range: the re-seek fires only when the
      // re-derived range IS the armed one (same start+end), so a guard that
      // outlived a changed section list cannot fling the playhead.
      const hit = skipSectionAt(skipRanges, video.currentTime);
      if (hit && hit.start === guard.start && hit.end === guard.end) {
        skipGuardRef.current = null;
        video.currentTime = hit.end + SKIP_SEEK_PAST_SECONDS;
      }
    };
    video.addEventListener("seeking", onSeeking);
    video.addEventListener("timeupdate", onTime);
    return () => {
      video.removeEventListener("seeking", onSeeking);
      video.removeEventListener("timeupdate", onTime);
    };
  }, [skipRanges]);

  // Ended edge tracking (watch-flow-polish 3.3): the video's ended event
  // opens the auto-next window; a replay (`play`) or a seek (`seeking` —
  // any seek clears the media element's ended state) closes it, so the card
  // never lingers over live playback. Re-armed per play URL: a re-attach
  // (repack / re-mint) starts fresh.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) {
      return;
    }
    setEnded(false);
    const onEnded = (): void => setEnded(true);
    const onLive = (): void => setEnded(false);
    video.addEventListener("ended", onEnded);
    video.addEventListener("play", onLive);
    video.addEventListener("seeking", onLive);
    return () => {
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("play", onLive);
      video.removeEventListener("seeking", onLive);
    };
  }, [descriptor.play_url, isHls]);

  // seekTo — a standard media seek onto video.currentTime (section jumps and
  // TV-remote transport keys are the same mechanism, structurally segment
  // fetches on the hls lane).
  const seekTo = (start: number): void => {
    const video = videoRef.current;
    if (video) {
      video.currentTime = start;
    }
  };

  // handleSkip — the SkipChip's activation sink (watch-flow-polish 3.1):
  // the standard seek above, plus — credits ONLY (watched-states D3) — the
  // explicit-completion write at the jump position (the flag forces the
  // write past the floor-second dedupe). An intro skip is a pure seek: no
  // write, no flag — NO other path sets the flag. The activation also arms
  // the landing guard: the jump range is matched by kind and its exact end
  // beat (the chip's seek target formula), held whole so a landing back
  // inside it re-asserts past the end, and the seek itself is marked as
  // self-seek so the engine's own seeking event cannot cancel the fresh
  // guard. A sink call matching no range stays a bare seek — no guard.
  const handleSkip = (seconds: number, kind: SkipKind): void => {
    const range = skipRanges.find(
      (skip) => skip.kind === kind && skip.end + SKIP_SEEK_PAST_SECONDS === seconds,
    );
    if (range) {
      skipSelfSeekRef.current = true;
      skipGuardRef.current = { start: range.start, end: range.end, armedAtMs: Date.now() };
    }
    seekTo(seconds);
    if (kind === "credits") {
      report(seconds, true);
    }
  };

  return (
    <section aria-label="Player" className="flex flex-col gap-3">
      {error ? (
        <div className="flex flex-col gap-2">
          <p
            role="alert"
            data-media-error-class={error.code}
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {errorText(error)}
          </p>
          {/* android-tv-app 6.2: the APK banner rides the error moment —
              codec failures are exactly where the native app wins. The TV
              gate (the `tv` class law inside ApkDownload) keeps it off
              desktop browsers; an APK-less build renders nothing there. */}
          <ApkDownload tvGate />
        </div>
      ) : null}
      <div className="relative">
        <video
          ref={videoRef}
          controls
          playsInline
          poster={props.poster ?? undefined}
          className="w-full rounded-lg border bg-black"
          aria-label={descriptor.mode === "hls" ? "Streamed playback" : "Original playback"}
        >
          {/* Subtitles (serial-watch-flow 5.1): the client-converted WebVTT as
              a standard timed track — keyed per URL so a selection change
              remounts the track and the browser loads the new bytes. */}
          {props.subtitleTrackUrl ? (
            <track
              key={props.subtitleTrackUrl}
              kind="subtitles"
              src={props.subtitleTrackUrl}
              label="Subtitles"
              default
            />
          ) : null}
        </video>

        {/* Skip chip (watch-flow-polish 3.1): over the video's bottom-right,
            rendered only inside a classified range; activation rides the
            standard seek (handleSkip — credits activation additionally fires
            the completed write, watched-states D3). */}
        {skipRanges.length > 0 ? (
          <SkipChip sections={skipRanges} currentTime={playhead} onSkip={handleSkip} />
        ) : null}

        {/* Auto-next card (watch-flow-polish 3.3): mounted for the WHOLE
            playback so its reads warm long before an episode can end; the
            card itself renders only on the ended edge tracked above — the
            component gates internally (films and session-cancelled sessions
            never see it). */}
        <AutoNext itemId={itemId} ended={ended} />
      </div>

      {descriptor.state === "partial" ? (
        <p className="text-sm text-muted-foreground">
          Packaging in progress — playback starts from the packaged head while
          the rest of the file arrives.
        </p>
      ) : null}

      {descriptor.state === "failed" && props.onRetry ? (
        <div>
          <button
            type="button"
            onClick={props.onRetry}
            disabled={props.retrying}
            className="rounded-md border bg-card px-3 py-1.5 text-sm font-medium shadow-sm hover:bg-accent disabled:opacity-50"
          >
            {props.retrying ? "Retrying…" : "Retry packaging"}
          </button>
        </div>
      ) : null}

      {descriptor.sections.length > 0 ? (
        <div>
          <h3 className="mb-2 text-sm font-semibold">Sections</h3>
          <ul className="flex flex-wrap gap-2">
            {descriptor.sections.map((section, i) => (
              <li key={`${section.start}-${i}`}>
                <button
                  type="button"
                  onClick={() => seekTo(section.start)}
                  className="rounded-md border bg-card px-3 py-1.5 text-sm shadow-sm hover:bg-accent"
                >
                  {section.title ?? `Section ${i + 1}`}
                  <span className="ml-2 font-mono text-xs text-muted-foreground">
                    {formatTime(section.start)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

// errorText — the banners' component-local Russian wording (web-ui delta
// "Playback failure surfacing"): the direct lane names the media error class
// — source-not-supported is the undecodable container, distinct from the
// network class; the hls lane carries the error type/details and the failing
// request's HTTP status when one is present.
function errorText(error: PlayerError): string {
  // The pre-mount probe's miss (playback-capability-gate 3.1): the device
  // cannot decode the pack's codecs — its own wording, distinct from the
  // media-error classes and from the loader's stream failure; the probe mime
  // in the detail carries the codec names.
  if (error.lane === "hls" && error.code === "device-cannot-decode") {
    return `Ошибка видео: устройство не поддерживает декодирование кодеков этого потока (device-cannot-decode: ${error.detail}).`;
  }
  // The MSE-less refusal (fix-tv-unblock-2 2.2): the device can parse HLS
  // natively but has no MSE, so a multi-audio rendition build would play
  // video-only — the wording names the layout honestly, without the
  // repack invitation (a repack cannot help this device).
  if (error.lane === "hls" && error.code === "rendition-layout-unsupported") {
    return "Ошибка видео: устройство не поддерживает воспроизведение потока с несколькими звуковыми дорожками (rendition-layout-unsupported).";
  }
  if (error.lane === "hls") {
    const status = error.status === null ? "" : ` (HTTP ${error.status})`;
    return `Ошибка потока: ${error.code}${status}. Попробуйте перепаковку или повторное воспроизведение.`;
  }
  switch (error.code) {
    case "source-not-supported":
      return "Ошибка видео: контейнер не декодируется этим браузером (source-not-supported).";
    case "network":
      return "Ошибка видео: сбой сети при загрузке (network).";
    case "decode":
      return "Ошибка видео: сбой декодирования (decode).";
    case "aborted":
      return "Ошибка видео: загрузка прервана (aborted).";
    default:
      return "Ошибка видео: неизвестная ошибка воспроизведения (unknown).";
  }
}

// formatTime renders a section start as m:ss / h:mm:ss (the seek target).
function formatTime(seconds: number): string {
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
