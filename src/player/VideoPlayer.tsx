import { useCallback, useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import type { Cue } from '../media/subtitleText';
import { parseSubtitleText } from '../media/subtitleText';
import { readPreference, rememberPosition, resumePosition, writePreference } from '../storage';
import { audioRouteFor, resumeAudio } from './audioRouting';
import { chromeVisible, HIDE_AFTER_MS, tapOnFilm } from './chrome';
import { enterFullscreen, exitFullscreen, isFullscreen, isLandscape, isTouchDevice } from './fullscreen';
import { AssLayer } from '../subtitles/AssLayer';
import { cueChanges } from '../subtitles/cueChanges';
import type { FeedTrack, SubtitleSource } from '../subtitles/feed';
import type { SerializedSubtitleTrack } from '../subtitles/serialize';
import { useEmbeddedSubtitles } from '../subtitles/useEmbeddedSubtitles';
import { popoverAnchorProps, usePopover } from '../ui';
import { usePlaybackSource } from './engine/usePlaybackSource';
import { ErrorPlate, FullscreenOffer, PlayDisc, RejoinCard, ResumedPlate, Ripple, WaitingPlate } from './FilmPlates';
import type { RippleSide } from './FilmPlates';
import { filmStatus } from './filmStatus';
import { DOUBLE_TAP_MS, isDoubleTap, isTouchEcho, tapSide } from './gestures';
import type { Tap } from './gestures';
import { playerKey } from './keys';
import { cueLine, subtitleRise } from './lift';
import { PlayerBar } from './PlayerBar';
import type { BarSlots } from './PlayerBar';
import { PlayerSettings } from './PlayerSettings';
import type { TrackChoice } from './settingsModel';
import { formatTime } from './time';
import './player.css';

/** Subtitles that travel with a share (embedded tracks + their fonts). */
type SubtitlePayload = { tracks: SerializedSubtitleTrack[]; fonts: { name: string; data: ArrayBuffer }[] };

/**
 * One video tab's player: a `<video>` over a disk-backed File (an object URL
 * streams it — nothing is read into memory), overlay controls, keyboard and
 * touch gestures. Volume is MY volume, through Web Audio (audioRouting.ts).
 *
 * Mouse: click plays/pauses, double-click toggles fullscreen.
 * Touch: tap shows/hides the controls; double-tap the left or right third
 * seeks ∓10 s, the middle plays/pauses. Rotating a phone to landscape while
 * playing goes fullscreen (a setting; browsers may insist on a tap).
 *
 * Sources: a disk-backed `file`, or a live `stream` (someone else's share).
 * `controls`: `'full'` (mine), `'locked'` (a viewer: the sharer drives
 * play/pause/seek; volume, captions and fullscreen stay mine) or `'remote'`
 * (a viewer GRANTED control: my buttons send `onCommand` to the sharer,
 * whose player stays the authority). `remote` gives the time to show when
 * the element's own clock is not the shared one (a live stream).
 *
 * The bar lies OVER the film's foot and hides while the film plays: the film
 * keeps its size whatever comes and goes. A shell that adds chrome of its own
 * follows along with `onChromeChange`, holds it up with `keepChrome`, and says
 * how far the subtitles must rise with `subtitleLift`.
 */

type SubtitleTrackInput = { id: string; label: string; language?: string; cues: readonly Cue[] };

type PlayerCommand =
  | { type: 'play' }
  | { type: 'pause' }
  | { type: 'seek'; t: number }
  | { type: 'rate'; rate: number };

type VideoPlayerProps = {
  file?: File | null;
  stream?: MediaStream | null;
  /** Stable key for the remembered position (library path, or name+size);
   *  omit to not remember (a shared video follows the sharer). */
  resumeKey?: string;
  active: boolean;
  volume: number;
  muted: boolean;
  onVolumeChange(volume: number, muted: boolean): void;
  onNext?(): void;
  subtitles?: readonly SubtitleTrackInput[];
  controls?: 'full' | 'locked' | 'remote';
  /** Sharer's position/duration to show instead of the element's own. */
  remote?: { time: number; duration: number | null; playing: boolean } | null;
  /** With `controls: 'remote'`: what my buttons ask the sharer to do. */
  onCommand?(command: PlayerCommand): void;
  /** The sharer's name, when this is someone else's film. */
  sharerName?: string;
  /** Printed in the bar: `left` just before my own controls (subtitles,
   *  volume…), `right` at the far end. */
  barSlots?: BarSlots;
  /** Words under the big Play button; also dims the waiting first frame. */
  startLabel?: string;
  /** The chrome showed or hid (also called once when this player comes on). */
  onChromeChange?(visible: boolean): void;
  /** The film was tapped once (by a finger, and not twice). */
  onTap?(): void;
  /** Holds the chrome up: something of the shell's needs it. */
  keepChrome?: boolean;
  /** What goes fullscreen instead of the player alone; it must contain it. */
  fullscreenTarget?: HTMLElement | null;
  /** How far subtitles rise, in px from the player's foot. Without it they
   *  clear the player's own bar while it shows. */
  subtitleLift?: number;
  /** The element, once mounted (sharing captures it). */
  onElement?(element: HTMLVideoElement | null): void;
  /** The true media time now (a stream's element clock starts at 0 when the
   *  stream starts); subtitles follow it. */
  mediaTime?: () => number | null;
  /** Subtitles received from the sharer (a stream viewer has no file to read). */
  remoteSubtitles?: SubtitlePayload | null;
  /** The file's embedded subtitles as far as they are read, again whenever
   *  there are more (the sharer sends them on). */
  onSubtitles?(source: SubtitleSource): void;
};

/** Firefox draws subtitles in a box that CSS cannot move; there the cues
 *  themselves are placed higher, by whole lines. */
const CUES_MOVE_BY_LINE = typeof CSS !== 'undefined' && CSS.supports('-moz-appearance', 'none');

const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

function VideoPlayer(props: VideoPlayerProps) {
  const { file, stream, resumeKey, active, volume, muted, onVolumeChange } = props;
  const locked = props.controls === 'locked';
  const hasRemote = props.controls === 'remote' && props.onCommand !== undefined;
  const remoteControl = hasRemote
    ? (command: PlayerCommand) => {
        setHanded(false);
        props.onCommand?.(command);
      }
    : null;
  // The remote was just handed to me: the bar stays up until I use it.
  const [handed, setHanded] = useState(false);
  const hadRemote = useRef(hasRemote);
  useEffect(() => {
    setHanded(hasRemote && !hadRemote.current);
    hadRemote.current = hasRemote;
  }, [hasRemote]);
  const [needsTap, setNeedsTap] = useState(false);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  // Embedded subtitles (MKV), read from the file in a worker; a stream has
  // none of its own (the sharer sends theirs).
  const embedded = useEmbeddedSubtitles(file ?? null, { enabled: !stream });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const mountContainer = useCallback((element: HTMLDivElement | null) => {
    containerRef.current = element;
    setContainer(element);
  }, []);
  /** What goes fullscreen: the shell's stage, or this player alone. */
  const stageRef = useRef(props.fullscreenTarget);
  stageRef.current = props.fullscreenTarget;
  const fullscreenElement = () => stageRef.current ?? containerRef.current;
  const videoRef = useRef<HTMLVideoElement>(null);
  // The playback engine turns a File into a <video> url: a plain object URL for
  // normal files, or an MSE-backed url for a header-less fragmented MP4 (which
  // the native player would scan the whole file to open). A live stream bypasses
  // the engine entirely. See player/engine/.
  const [engineNote, setEngineNote] = useState<string | null>(null);
  const onEngineDiag = useCallback((event: { phase: string; detail?: unknown }) => {
    if (import.meta.env.DEV) console.debug('[engine]', event.phase, event.detail ?? '');
    if (event.phase === 'fail' || event.phase === 'route' || event.phase === 'mse-start' || event.phase === 'mfra') {
      setEngineNote(`${event.phase}${event.detail != null ? `: ${typeof event.detail === 'string' ? event.detail : JSON.stringify(event.detail)}` : ''}`);
    }
  }, []);
  const playback = usePlaybackSource(file ?? null, { enabled: !stream, onDiag: onEngineDiag });
  const url = stream ? null : playback.url;
  const probing = !stream && playback.status === 'probing';
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(Number.NaN);
  // Has the browser read the file's metadata yet? Until then show "Loading…"
  // instead of a silent black frame (mobile showed 00:00 / --:-- forever).
  const [metadataLoaded, setMetadataLoaded] = useState(false);
  // Buffering after a seek (the frame is frozen until the new position loads).
  // Shows a "Seeking…" spinner so the wait reads as loading, not a stuck player.
  const [buffering, setBuffering] = useState(false);
  // If metadata is slow/stuck, surface the video element's own state so a
  // stuck phone shows numbers instead of a black box (2026-10-04 field report:
  // an hour, play pressed, still black, --:--).
  const [loadDiag, setLoadDiag] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [resumedAt, setResumedAt] = useState<number | null>(null);
  const [captions, setCaptions] = useState<string | null>(null);
  const [loadedTracks, setLoadedTracks] = useState<SubtitleTrackInput[]>([]);
  const [controlsShown, setControlsShown] = useState(true);
  const settingsId = `player-settings-${useId()}`;
  const settings = usePopover(settingsId);
  const settingsOpen = settings.open && active;
  const closeSettings = () => settings.setOpen(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [barHeight, setBarHeight] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [offerFullscreen, setOfferFullscreen] = useState(false);
  const [ripple, setRipple] = useState<{ side: RippleSide; key: number } | null>(null);
  const [fullscreenOnRotate, setFullscreenOnRotate] = useState(() =>
    readPreference('fullscreenOnRotate', isTouchDevice(), isBoolean),
  );
  const hideTimer = useRef<number | undefined>(undefined);
  const lastTap = useRef<Tap | null>(null);
  const singleTapTimer = useRef<number | undefined>(undefined);
  const enteredByRotation = useRef(false);
  const onTapRef = useRef(props.onTap);
  onTapRef.current = props.onTap;
  /** When the last touch happened. Browsers follow a tap with synthetic
   *  `click`/`dblclick` events whose `pointerType` is not reliably "touch"
   *  (Chrome's device emulation reports none), so mouse handlers check THIS:
   *  without it a double-tap seek also toggled fullscreen and play twice. */
  const lastTouchAt = useRef(-Infinity);
  const fromTouch = () => isTouchEcho(performance.now(), lastTouchAt.current);

  // Every subtitle source in one list: sidecar files, files loaded by hand,
  // embedded text tracks, and text tracks received from the sharer. ASS
  // tracks (styled, with fonts) are drawn by JASSUB instead of native cues.
  const embeddedText: SubtitleTrackInput[] = embedded.tracks
    .filter((track) => track.kind === 'text')
    .map((track) => ({
      id: track.id,
      label: track.label,
      language: track.language,
      // Made when it is shown: ten tracks, each growing while the file is read.
      get cues() {
        const content = embedded.getTrack(track.number);
        return content?.kind === 'text' ? content.cues : [];
      },
    }));
  const remoteText: SubtitleTrackInput[] = (props.remoteSubtitles?.tracks ?? [])
    .filter((track) => track.kind === 'text')
    .map((track) => ({
      id: `remote:${track.id}`,
      label: track.label,
      language: track.language,
      get cues() {
        return track.cues ?? [];
      },
    }));
  const assTracks: { id: string; label: string; script: () => string | null }[] = [
    ...embedded.tracks
      .filter((track) => track.kind === 'ass')
      .map((track) => ({
        id: track.id,
        label: track.label,
        script: () => {
          const content = embedded.getTrack(track.number);
          return content?.kind === 'ass' ? content.script : null;
        },
      })),
    ...(props.remoteSubtitles?.tracks ?? [])
      .filter((track) => track.kind === 'ass')
      .map((track) => ({ id: `remote:${track.id}`, label: track.label, script: () => track.script ?? null })),
  ];
  const allTracks = [...(props.subtitles ?? []), ...loadedTracks, ...embeddedText, ...remoteText];
  const theirs = new Set((props.remoteSubtitles?.tracks ?? []).map((track) => `remote:${track.id}`));
  const pickerTracks: TrackChoice[] = [...allTracks, ...assTracks].map(({ id, label }) => ({ id, label, from: theirs.has(id) ? 'sharer' : 'mine' }));
  const chosenAss = assTracks.find((track) => track.id === captions) ?? null;
  const assScript = chosenAss ? chosenAss.script() : null;
  const assFonts = props.remoteSubtitles?.fonts ?? embedded.fonts;

  // When the engine hands us a new url (a new file, or an MSE→native fallback),
  // reset the "metadata loaded" gate so the Loading overlay shows until it's in.
  // (The engine owns each url's lifecycle, including revoking it.)
  useEffect(() => {
    setMetadataLoaded(false);
    setError(null);
    setBuffering(false); // a new source isn't mid-seek (L1)
  }, [url]);

  // Wire the MSE source to the element (seeking/buffering); native is a no-op.
  useEffect(() => {
    if (playback.source && videoElement) playback.source.attach(videoElement);
  }, [playback.source, videoElement]);

  // While a file is still loading, poll the element so a stuck device reveals
  // what's wrong (readyState/networkState/error). Clears once metadata is in.
  useEffect(() => {
    if (!url || stream || metadataLoaded) {
      setLoadDiag(null);
      return;
    }
    const started = performance.now();
    const NETWORK = ['no source', 'idle', 'loading', 'no source'];
    const timer = window.setInterval(() => {
      const v = videoRef.current;
      if (!v) return;
      const secs = Math.round((performance.now() - started) / 1000);
      if (secs < 5) return; // only speak up if it's actually slow
      const code = v.error ? ` · error ${v.error.code}` : '';
      setLoadDiag(`${secs}s · ${NETWORK[v.networkState] ?? v.networkState} · ready ${v.readyState}${code}`);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [url, stream, metadataLoaded]);

  // The element exists only once the object URL does, so it is reported from
  // the ref callback, not a mount effect (which would see null).
  const onElementRef = useRef(props.onElement);
  onElementRef.current = props.onElement;
  const setVideo = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element;
    setVideoElement(element);
    onElementRef.current?.(element);
  }, []);

  // Hand on the embedded subtitles while they are read: whoever watches this
  // film with me need not wait for the end of the file.
  const onSubtitlesRef = useRef(props.onSubtitles);
  onSubtitlesRef.current = props.onSubtitles;
  useEffect(() => {
    if (!embedded.file || embedded.status === 'idle') return;
    onSubtitlesRef.current?.({
      file: embedded.file,
      tracks: embedded.tracks.map(({ number, id, label, language, codec, header }) => ({ number, id, label, language, codec: codec as FeedTrack['codec'], header })),
      events: embedded.events,
      fonts: embedded.fonts,
      done: embedded.status !== 'scanning',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `revision` stands for everything that was read
  }, [embedded.file, embedded.status, embedded.revision]);

  // Remember the position on unmount and on tab hide. Read the element at
  // SAVE time: at mount it does not exist yet. A layout effect, because on
  // unmount its cleanup runs while the element's ref is still set; an
  // ordinary effect's runs after, and would find nothing to read.
  useLayoutEffect(() => {
    if (!resumeKey) return;
    const save = () => {
      const video = videoRef.current;
      if (video && Number.isFinite(video.duration)) rememberPosition(resumeKey, video.currentTime, video.duration);
    };
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [resumeKey]);

  // ── volume (mine only) ─────────────────────────────────────────────────
  const audioRoutedRef = useRef(false);
  const applyVolume = useCallback(() => {
    const video = videoRef.current;
    if (!video || !audioRoutedRef.current) return;
    audioRouteFor(video).setVolume(muted ? 0 : volume);
  }, [muted, volume]);
  useEffect(applyVolume, [applyVolume]);

  const play = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    if (!audioRoutedRef.current) {
      // Inside the gesture's activation: the AudioContext may start running.
      audioRouteFor(video);
      audioRoutedRef.current = true;
      applyVolume();
    }
    await resumeAudio();
    await video.play().catch((reason: unknown) => {
      const name = reason instanceof DOMException ? reason.name : '';
      if (name === 'NotAllowedError') setNeedsTap(true); // no press on this page yet
      else if (name !== 'AbortError') setError(String(reason)); // (aborted: another film took its place)
    });
  }, [applyVolume]);

  // A live stream: attach it and start playing (the click that opened the
  // share usually allows sound; if the browser still refuses, offer a tap).
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    void play().then(() => setNeedsTap(video.paused && video.srcObject === stream));
    return () => {
      if (video.srcObject === stream) video.srcObject = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-attach only when the stream changes
  }, [stream]);

  // My own copy of a film somebody shows is started in time with theirs, and
  // whoever does that is not told of a refusal: nothing was pressed since the
  // page was loaded, theirs runs, and mine stays where it is.
  const refused = Boolean(url) && active && metadataLoaded && !playing && (locked || hasRemote) && props.remote?.playing === true;
  useEffect(() => {
    if (!refused) return;
    const timer = window.setTimeout(() => {
      if (navigator.userActivation?.hasBeenActive === false) setNeedsTap(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [refused]);

  const shownTime = props.remote && (stream || locked || remoteControl) ? props.remote.time : time;
  // A big, obvious Play button whenever a ready video is sitting paused — no
  // autoplay. Covers a freshly opened file (controls auto-hide on mobile) and
  // a stream the browser refused to start without a tap.
  const status = filmStatus({
    active: active !== false,
    stream: Boolean(stream),
    failed: error !== null,
    opening: probing,
    hasSource: Boolean(url || stream),
    loaded: metadataLoaded,
    buffering,
    playing,
    needsTap,
    remote: hasRemote,
  });
  const follows = props.sharerName !== undefined && (Boolean(stream) || locked || hasRemote);
  const start = () => {
    setNeedsTap(false);
    void play().then(() => setNeedsTap(Boolean(videoRef.current?.paused)));
  };
  const shownDuration = props.remote && (stream || locked || remoteControl) ? (props.remote.duration ?? Number.NaN) : duration;
  const shownPlaying = props.remote && (stream || remoteControl) ? props.remote.playing : playing;

  const toggle = useCallback(() => {
    const video = videoRef.current;
    if (remoteControl) {
      remoteControl({ type: shownPlaying ? 'pause' : 'play' });
      return;
    }
    if (!video || locked) return;
    if (video.paused) void play();
    else video.pause();
  }, [locked, play, remoteControl, shownPlaying]);

  const seekBy = useCallback(
    (delta: number) => {
      if (remoteControl) {
        remoteControl({ type: 'seek', t: Math.max(0, shownTime + delta) });
        return;
      }
      const video = videoRef.current;
      if (!video || locked) return;
      video.currentTime = Math.max(0, Math.min(video.duration || Infinity, video.currentTime + delta));
    },
    [locked, remoteControl, shownTime],
  );

  // ── controls visibility ───────────────────────────────────────────────
  const showControls = useCallback(() => {
    setControlsShown(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setControlsShown(false), HIDE_AFTER_MS);
  }, []);
  const controlsVisible = chromeVisible({ awake: controlsShown, playing, menuOpen: settingsOpen, kept: props.keepChrome ?? false, handed });
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);
  const onChromeChangeRef = useRef(props.onChromeChange);
  onChromeChangeRef.current = props.onChromeChange;
  useEffect(() => {
    if (active) onChromeChangeRef.current?.(controlsVisible);
  }, [active, controlsVisible]);

  // Settings left open in a tab that is no longer shown are closed.
  const setSettingsOpen = settings.setOpen;
  useEffect(() => {
    if (!active) setSettingsOpen(false);
    return () => setSettingsOpen(false);
  }, [active, setSettingsOpen]);

  // The bar's real height (a finger's bar is taller, a notch adds to it).
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const observer = new ResizeObserver(() => setBarHeight(bar.offsetHeight));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  const rise = subtitleRise(props.subtitleLift, { visible: controlsVisible, height: barHeight });

  // ── fullscreen ────────────────────────────────────────────────────────
  const toggleFullscreen = useCallback(async () => {
    const target = fullscreenElement();
    if (!target) return;
    if (isFullscreen(target, videoRef.current)) {
      enteredByRotation.current = false;
      await exitFullscreen(videoRef.current);
    } else {
      setOfferFullscreen(false);
      await enterFullscreen(target, videoRef.current);
    }
  }, []);

  useEffect(() => {
    const update = () => setFullscreen(isFullscreen(fullscreenElement(), videoRef.current));
    update();
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, [props.fullscreenTarget]);

  // Rotate to landscape while playing → fullscreen; back to portrait → exit
  // (only a fullscreen the rotation itself started).
  useEffect(() => {
    if (!active || !fullscreenOnRotate || typeof matchMedia !== 'function') return;
    const query = matchMedia('(orientation: landscape)');
    const onChange = async () => {
      const target = fullscreenElement();
      if (!target) return;
      if (isLandscape() && playing && !isFullscreen(target, videoRef.current)) {
        const entered = await enterFullscreen(target, videoRef.current);
        enteredByRotation.current = entered;
        setOfferFullscreen(!entered);
      } else if (!isLandscape()) {
        setOfferFullscreen(false);
        if (enteredByRotation.current) {
          enteredByRotation.current = false;
          await exitFullscreen(videoRef.current);
        }
      }
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [active, fullscreenOnRotate, playing]);

  // ── keyboard (visible player only, never while typing) ────────────────
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.closest('input, textarea, select, [contenteditable="true"]') || target.closest('[role="tree"], [role="tablist"], [role="menu"]'))) return;
      const action = playerKey(event);
      if (!action) return;
      if (action.type === 'toggle' || action.type === 'seek') event.preventDefault();
      if (action.type === 'toggle') toggle();
      else if (action.type === 'seek') seekBy(action.by);
      else if (action.type === 'mute') onVolumeChange(volume, !muted);
      else void toggleFullscreen();
      showControls();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // A stream's element clock is not the file's: native cues are shifted by
  // (true time − element time), re-measured every second and re-applied when
  // it moves by more than a quarter second.
  const mediaTimeRef = useRef(props.mediaTime);
  mediaTimeRef.current = props.mediaTime;
  const following = props.mediaTime !== undefined;
  const [cueShift, setCueShift] = useState(0);
  useEffect(() => {
    if (!following) {
      setCueShift(0);
      return;
    }
    const measure = () => {
      const video = videoRef.current;
      const truth = mediaTimeRef.current?.();
      if (!video || truth === null || truth === undefined) return;
      const shift = truth - video.currentTime;
      setCueShift((current) => (Math.abs(current - shift) > 0.25 ? shift : current));
    };
    measure();
    const timer = window.setInterval(measure, 1000);
    return () => window.clearInterval(timer);
  }, [following]);

  // ── subtitles → native text tracks ────────────────────────────────────
  const [cueTrack, setCueTrack] = useState<TextTrack | null>(null);
  const riseRef = useRef(rise);
  riseRef.current = rise;
  const chosenText = allTracks.find((track) => track.id === captions) ?? null;
  const textId = chosenText?.id ?? null;
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    for (const track of Array.from(video.textTracks)) track.mode = 'disabled';
    if (!chosenText) return;
    const track = video.addTextTrack('subtitles', chosenText.label, chosenText.language ?? '');
    track.mode = 'showing';
    setCueTrack(track);
    return () => {
      track.mode = 'disabled';
      setCueTrack(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a track that grows is still the same track
  }, [textId, videoElement]);
  // Its lines: only what changed is touched, so a line on show stays put
  // while more of the file is read.
  useEffect(() => {
    if (!cueTrack || !chosenText) return;
    const here = Array.from(cueTrack.cues ?? []) as VTTCue[];
    const { gone, fresh } = cueChanges(here, chosenText.cues, cueShift);
    for (const index of gone) cueTrack.removeCue(here[index]);
    for (const { start, end, text } of fresh) {
      const cue = new VTTCue(start, end, text);
      if (CUES_MOVE_BY_LINE) cue.line = cueLine(riseRef.current, videoRef.current?.clientHeight ?? 0, text);
      cueTrack.addCue(cue);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tracks change by identity of the lists
  }, [cueTrack, props.subtitles, loadedTracks, embedded.revision, props.remoteSubtitles, cueShift]);

  useEffect(() => {
    if (!CUES_MOVE_BY_LINE || !cueTrack) return;
    for (const cue of Array.from(cueTrack.cues ?? []) as VTTCue[]) cue.line = cueLine(rise, videoRef.current?.clientHeight ?? 0, cue.text);
  }, [cueTrack, rise]);

  const loadSubtitleFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.srt,.vtt,text/vtt';
    input.addEventListener('change', async () => {
      const chosen = input.files?.[0];
      if (!chosen) return;
      const cues = parseSubtitleText(await chosen.text());
      if (cues.length === 0) {
        setError(`No subtitles found in “${chosen.name}”.`);
        return;
      }
      const id = `loaded:${chosen.name}:${chosen.size}`;
      setLoadedTracks((tracks) => [...tracks.filter((track) => track.id !== id), { id, label: chosen.name, cues }]);
      setCaptions(id);
    });
    input.click();
  };

  // ── pointer: mouse clicks vs touch taps ───────────────────────────────
  const onSurfacePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') return; // mouse uses click / dblclick below
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const tap: Tap = { at: performance.now(), x };
    if (isDoubleTap(lastTap.current, tap)) {
      window.clearTimeout(singleTapTimer.current);
      lastTap.current = null;
      const side = tapSide(x);
      if (side === 'center') toggle();
      else seekBy(side === 'left' ? -10 : 10);
      setRipple({ side, key: tap.at });
      showControls();
      return;
    }
    lastTap.current = tap;
    singleTapTimer.current = window.setTimeout(() => {
      // A single tap only shows or hides the controls.
      if (tapOnFilm({ visible: controlsVisible, playing }) === 'hide') {
        window.clearTimeout(hideTimer.current);
        setHanded(false);
        setControlsShown(false);
      } else showControls();
      onTapRef.current?.();
    }, DOUBLE_TAP_MS);
  };

  const onNext = locked || remoteControl ? undefined : props.onNext;

  const setRotatePreference = (value: boolean) => {
    setFullscreenOnRotate(value);
    writePreference('fullscreenOnRotate', value);
  };

  return (
    <div
      ref={mountContainer}
      className='wt-film relative h-full min-h-0 select-none overflow-hidden bg-black'
      style={{ '--wt-sub-rise': `${rise}px` } as CSSProperties}
      hidden={!active}
      data-player={resumeKey}
      data-wt='player'
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse') showControls();
      }}
    >
      {/* Video surface: owns taps/clicks; the controls sit above it. */}
      <div
        data-wt='player-surface'
        className='absolute inset-0 flex items-center justify-center'
        onPointerDown={(event) => {
          if (event.pointerType === 'touch') lastTouchAt.current = performance.now();
        }}
        onPointerUp={onSurfacePointerUp}
        onClick={() => {
          if (fromTouch()) return;
          toggle();
        }}
        onDoubleClick={() => {
          if (fromTouch()) return;
          void toggleFullscreen();
        }}
      >
        {(url || stream) && (
          <video
            ref={setVideo}
            src={url ?? undefined}
            playsInline
            // Load eagerly: without this, mobile browsers left a freshly
            // opened file at 00:00 / --:-- (metadata never fetched).
            preload='auto'
            // Fill the player, keeping the aspect ratio: a 480p file or a
            // stream still ramping up (it starts small) must not sit in a
            // little box in the middle.
            className='h-full w-full object-contain'
            onPlay={() => {
              setPlaying(true);
              setNeedsTap(false);
              showControls();
            }}
            onPause={() => setPlaying(false)}
            // Buffering state for the "Seeking…" spinner: a seek/stall sets it,
            // and it clears once the new position has data to play.
            onSeeking={() => setBuffering(true)}
            onWaiting={() => setBuffering(true)}
            onSeeked={() => setBuffering(false)}
            onPlaying={() => setBuffering(false)}
            onCanPlay={() => setBuffering(false)}
            onTimeUpdate={(event) => {
              setTime(event.currentTarget.currentTime);
              if (buffering) setBuffering(false);
            }}
            onDurationChange={(event) => setDuration(event.currentTarget.duration)}
            onRateChange={(event) => setSpeed(event.currentTarget.playbackRate)}
            onLoadedMetadata={(event) => {
              setMetadataLoaded(true);
              setDuration(event.currentTarget.duration);
              if (!resumeKey) return;
              const saved = resumePosition(resumeKey);
              if (saved !== null && saved < event.currentTarget.duration - 30) {
                event.currentTarget.currentTime = saved;
                setResumedAt(saved);
              }
            }}
            onError={(event) => {
              const code = event.currentTarget.error?.code;
              setError(
                code === 4
                  ? 'This browser cannot play this file (its video or audio codec is not supported).'
                  : 'The video could not be read.',
              );
            }}
            onEnded={() => {
              if (!locked && !remoteControl) props.onNext?.();
            }}
          />
        )}
        {status?.kind === 'loading' && <WaitingPlate text={status.text} detail={loadDiag ?? engineNote} />}
        {status?.kind === 'waiting' && <WaitingPlate text={status.text} />}
        <AssLayer video={videoElement} script={assScript} fonts={assFonts} timeSource={props.mediaTime} lift={rise} />
        {ripple && <Ripple key={ripple.key} side={ripple.side} playing={playing} onDone={() => setRipple(null)} />}
      </div>

      {status?.kind === 'start' &&
        (follows ? <RejoinCard sharer={props.sharerName!} onPlay={start} /> : <PlayDisc label={props.startLabel} onPlay={start} />)}
      {resumedAt !== null && !playing && (
        <ResumedPlate
          at={resumedAt}
          onStartOver={() => {
            if (videoRef.current) videoRef.current.currentTime = 0;
            setResumedAt(null);
          }}
        />
      )}
      {error && <ErrorPlate text={error} onDismiss={() => setError(null)} />}
      {offerFullscreen && <FullscreenOffer onAccept={() => void toggleFullscreen()} />}

      <PlayerBar
        barRef={barRef}
        visible={controlsVisible}
        fullscreen={fullscreen}
        time={shownTime}
        duration={shownDuration}
        playing={shownPlaying}
        lockedBy={locked ? (props.sharerName ?? 'The sharer') : null}
        live={Boolean(stream)}
        volume={volume}
        muted={muted}
        subtitlesOn={pickerTracks.length > 0 ? captions !== null : null}
        settingsRef={settingsButton}
        settingsProps={popoverAnchorProps(settingsId, settingsOpen)}
        slots={props.barSlots}
        onWake={showControls}
        onSeek={(target) => {
          if (remoteControl) remoteControl({ type: 'seek', t: target });
          else if (videoRef.current) videoRef.current.currentTime = target;
        }}
        onSeekBy={seekBy}
        onToggle={toggle}
        onVolume={onVolumeChange}
        onSubtitles={() => setCaptions((current) => (current ? null : (pickerTracks[0]?.id ?? null)))}
        onSettings={settings.toggle}
        onNext={onNext}
        onFullscreen={() => void toggleFullscreen()}
      />
      <PlayerSettings
        id={settingsId}
        open={settingsOpen}
        onClose={closeSettings}
        anchor={settingsButton}
        bar={barRef}
        host={props.fullscreenTarget ?? container}
        speed={speed}
        onSpeed={(rate) => {
          if (remoteControl) remoteControl({ type: 'rate', rate });
          else if (videoRef.current) videoRef.current.playbackRate = rate;
        }}
        locked={locked}
        stream={Boolean(stream)}
        sharer={props.sharerName ?? (locked || hasRemote ? 'the sharer' : null)}
        tracks={pickerTracks}
        track={captions}
        onTrack={setCaptions}
        onLoadTrack={loadSubtitleFile}
        reading={embedded.status === 'scanning' ? embedded.progress : null}
        volume={volume}
        muted={muted}
        onVolume={onVolumeChange}
        fullscreenOnRotate={fullscreenOnRotate}
        onFullscreenOnRotate={setRotatePreference}
        onNext={onNext}
      />
    </div>
  );
}

export { formatTime, VideoPlayer };
export type { PlayerCommand, SubtitlePayload, SubtitleTrackInput, VideoPlayerProps };
