/**
 * Watching together: sharing a tab, watching someone's share, keeping time.
 * Framework-free (subscribe / getSnapshot); rides on the room session's
 * connections.
 *
 * SHARER. `startShare` announces the tab to the room and broadcasts its
 * playback state on every change plus a 1 s heartbeat. Media goes ONLY to
 * viewers who chose stream mode (`subscribe`): video from
 * `video.captureStream()`, audio from the Web Audio split (audioRouting.ts),
 * so the sharer's own volume never reaches anyone (spike S2). A new file in
 * the shared tab swaps tracks with `replaceTrack` (S2 T8 / R2 R9). Quality per
 * viewer (R2 R10/R11): 720p30 ≈ 2.5 Mbps by default, full resolution ≈ 5 Mbps
 * for ≤ 3 stream viewers; `contentHint = 'motion'`.
 *
 * VIEWER. Sees every share it may (receivers re-check the room's Q5 rules),
 * subscribes for the stream or plays its own copy kept in time with
 * `clockSync` + `driftController`. A viewer can ask for control; the sharer
 * grants or revokes it and stays the authority (commands are applied to the
 * sharer's own player, which re-broadcasts the state).
 */
import type { MediaRoom as TrysteroRoom } from '@theclearsky/easy-peer-room';
import type { Fingerprint } from '../media/fingerprint';
import { fingerprintOf } from '../media/fingerprint';
import { audioRouteFor } from '../player/audioRouting';
import { debugLog } from '../debuglog/log';
import type { RoomSession, TransportRoom } from '@theclearsky/easy-peer-room';
import { canShare, ClockEstimate, clockSample } from '@theclearsky/easy-peer-room';
import type { ControlCommand, Playback, ShareMessage } from './protocol';
import { clockMessageSchema, shareMessageSchema } from './protocol';

type ShareView = {
  shareId: string;
  sharer: string;
  sharerName: string;
  title: string;
  fingerprint: Fingerprint | null;
  duration: number | null;
  streamable: boolean;
  /** Who besides the sharer may drive playback. */
  controller: string | null;
  state: Playback | null;
  /** The sharer's connection dropped; the share may come back. */
  lost: boolean;
  ended: boolean;
};

type HostedShare = {
  shareId: string;
  tabId: string;
  title: string;
  element: HTMLVideoElement | null;
  file: File | null;
  fingerprint: Fingerprint | null;
  duration: number | null;
  streamable: boolean;
  stream: MediaStream | null;
  videoTrack: MediaStreamTrack | null;
  audioTrack: MediaStreamTrack | null;
  subscribers: Set<string>;
  /** The stream object each viewer was sent (its own, holding the share's
   *  tracks): Trystero caches a remote stream per object, so sending the same
   *  object again after removing it would hand the viewer its old, empty one. */
  viewerStreams: Map<string, MediaStream>;
  controller: string | null;
  controlRequests: Map<string, string>;
  seq: number;
  /** Control changes so far (sent as `cseq`). */
  controlSeq: number;
  cleanup: (() => void) | null;
};

type MyShareView = {
  shareId: string;
  tabId: string;
  title: string;
  streamViewers: number;
  controller: string | null;
  /** Who asks for the remote, and since when (each stands CONTROL_WAIT_MS). */
  controlRequests: { memberId: string; name: string; since: number }[];
};

/** How my last ask for control ended, or how I lost it. */
type ControlEnd = {
  /**
   * refused: the sharer said no, or gave it to someone else;
   * unreachable: nobody to ask, the sharer could not be reached at all;
   * lost: the sharer went away while I was waiting;
   * returned: I had it, and no longer do.
   */
  why: 'refused' | 'unanswered' | 'unreachable' | 'lost' | 'returned';
  at: number;
};

type ShareSnapshot = {
  /** Shares by OTHER people that I may see. */
  shares: readonly ShareView[];
  /** My own shares. */
  mine: readonly MyShareView[];
  /** Streams I receive, by share id. */
  streams: ReadonlyMap<string, MediaStream>;
  /** Shares I asked control for and am waiting on: share id → when I asked. */
  controlPending: ReadonlyMap<string, number>;
  /** Why I do not have control of a share I asked for (or had), by share id. */
  controlEnds: ReadonlyMap<string, ControlEnd>;
  /** The same as a sentence, for the ends of a request. */
  controlNotes: ReadonlyMap<string, string>;
};

const HEARTBEAT_MS = 1000;
const LOST_GRACE_MS = 30_000;
/** No state from a sharer for this long: the share shows as lost. */
const STALE_MS = 6_000;
/** A stream viewer without a stream asks again this often (direct path only). */
const RESUBSCRIBE_MS = 4_000;
/** At most one "tell me about this share" per share this often. */
const QUERY_MS = 3_000;
/** A control request with no answer for this long is withdrawn. */
const CONTROL_WAIT_MS = 45_000;
/** The same ask over a second path arrives this soon after the first. */
const SAME_ASK_MS = 5_000;
/** A controller unreachable for this long loses control (one who left the
 *  room loses it at once). */
const CONTROLLER_GRACE_MS = 20_000;

function controlNote(why: ControlEnd['why'], sharer: string): string | null {
  switch (why) {
    case 'refused':
      return `${sharer} didn’t give you control.`;
    case 'unanswered':
      return `No answer from ${sharer} — ask again?`;
    case 'unreachable':
      return `Can’t reach ${sharer} right now — try again in a moment.`;
    case 'lost':
      return `Lost contact with ${sharer} — ask again when they’re back.`;
    case 'returned':
      return null;
  }
}

function newShareId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => (byte % 36).toString(36)).join('');
}

type CapturableVideo = HTMLVideoElement & {
  captureStream?(): MediaStream;
  mozCaptureStream?(): MediaStream;
};

function captureVideoTrack(element: HTMLVideoElement): MediaStreamTrack | null {
  const video = element as CapturableVideo;
  const stream = video.captureStream?.() ?? video.mozCaptureStream?.();
  const track = stream?.getVideoTracks()[0] ?? null;
  if (track) track.contentHint = 'motion';
  return track;
}

/** Whether this browser can stream a film on to others (an iPhone's cannot). */
function canCapture(element: HTMLVideoElement | null): boolean {
  const video = element as CapturableVideo | null;
  return Boolean(video && (video.captureStream || video.mozCaptureStream));
}

class ShareController {
  private transport: TransportRoom | null = null;
  private readonly hosted = new Map<string, HostedShare>();
  private readonly views = new Map<string, ShareView>();
  private readonly streams = new Map<string, MediaStream>();
  private readonly subscribed = new Set<string>();
  /** Share id → when I asked for control. */
  private readonly controlPending = new Map<string, number>();
  private readonly controlEnds = new Map<string, ControlEnd>();
  /** Hosted share id + member id → when that member asked for control. */
  private readonly requestAt = new Map<string, number>();
  /** Hosted share id → since when its controller has been unreachable. */
  private readonly controllerGoneSince = new Map<string, number>();
  /** The newest state seq seen per viewed share (older ones are dropped). */
  private readonly lastSeq = new Map<string, number>();
  /** The newest control seq seen per viewed share. */
  private readonly lastCseq = new Map<string, number>();
  private readonly clocks = new Map<string, ClockEstimate>();
  private readonly lostTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly pingTimers = new Map<string, ReturnType<typeof setInterval>>();
  /** When each viewed share's last state arrived. */
  private readonly lastStateAt = new Map<string, number>();
  /** Views ended because the sharer went quiet (a state brings them back). */
  private readonly endedByLoss = new Set<string>();
  private readonly subscribedAt = new Map<string, number>();
  /** Re-subscribes since the last stream arrived (backs the retry off). */
  private readonly retries = new Map<string, number>();
  private readonly queriedAt = new Map<string, number>();
  private heartbeat: ReturnType<typeof setInterval> | undefined;
  private readonly listeners = new Set<() => void>();
  private snapshot: ShareSnapshot = { shares: [], mine: [], streams: new Map(), controlPending: new Map(), controlEnds: new Map(), controlNotes: new Map() };
  private readonly unlisten: () => void;
  private readonly unsubscribeRoom: () => void;
  /** Called on the sharer when an allowed viewer sends a command. */
  onControlCommand: ((shareId: string, command: ControlCommand) => void) | null = null;
  /** Called when a viewer asks for control. */
  onControlRequest: ((shareId: string, memberId: string, name: string) => void) | null = null;
  /** Called when a request is no longer open (answered, withdrawn, expired,
   *  or the asker went away). */
  onControlRequestClosed: ((shareId: string, memberId: string) => void) | null = null;

  private readonly staleMs: number;
  private readonly resubscribeMs: number;
  private readonly lostGraceMs: number;
  private readonly controlWaitMs: number;
  private readonly controllerGraceMs: number;

  constructor(
    private readonly session: RoomSession,
    private readonly now: () => number = Date.now,
    /** Tests shorten these. */
    timing: { staleMs?: number; resubscribeMs?: number; lostGraceMs?: number; controlWaitMs?: number; controllerGraceMs?: number } = {},
  ) {
    this.controlWaitMs = timing.controlWaitMs ?? CONTROL_WAIT_MS;
    this.controllerGraceMs = timing.controllerGraceMs ?? CONTROLLER_GRACE_MS;
    this.staleMs = timing.staleMs ?? STALE_MS;
    this.resubscribeMs = timing.resubscribeMs ?? RESUBSCRIBE_MS;
    this.lostGraceMs = timing.lostGraceMs ?? LOST_GRACE_MS;
    this.unlisten = session.listen({
      transport: (room) => this.attach(room),
      peerActive: (peerId) => this.onPeerActive(peerId),
      peerGone: (peerId, memberId) => this.onPeerGone(peerId, memberId),
      // Leaving on purpose: tell viewers my shares ended (the review's
      // SYNC-11 — without it they waited 30 s on a frozen frame).
      leaving: () => {
        for (const share of this.hosted.values()) this.send({ t: 'end', shareId: share.shareId });
      },
    });
    // Permission changes (Q5) take effect live, both ways.
    this.unsubscribeRoom = session.subscribe(() => this.enforcePermissions());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;

  private emit() {
    const room = this.session.getSnapshot().room;
    this.snapshot = {
      shares: [...this.views.values()].filter((view) => !view.ended && (!room || canShare(room, view.sharer))),
      mine: [...this.hosted.values()].map((share) => ({
        shareId: share.shareId,
        tabId: share.tabId,
        title: share.title,
        streamViewers: share.subscribers.size,
        controller: share.controller,
        controlRequests: [...share.controlRequests].map(([memberId, name]) => ({
          memberId,
          name,
          since: this.requestAt.get(`${share.shareId}:${memberId}`) ?? this.now(),
        })),
      })),
      streams: new Map(this.streams),
      controlPending: new Map(this.controlPending),
      controlEnds: new Map(this.controlEnds),
      controlNotes: new Map(
        [...this.controlEnds].flatMap(([shareId, end]) => {
          const note = controlNote(end.why, this.views.get(shareId)?.sharerName ?? 'the sharer');
          return note === null ? [] : [[shareId, note] as const];
        }),
      ),
    };
    for (const listener of this.listeners) listener();
  }

  dispose() {
    this.unlisten();
    this.unsubscribeRoom();
    for (const shareId of [...this.hosted.keys()]) this.stopShare(shareId);
    clearInterval(this.heartbeat);
    for (const timer of this.pingTimers.values()) clearInterval(timer);
  }

  // ── wiring ──────────────────────────────────────────────────────────────

  private get media(): TrysteroRoom | null {
    return (this.transport?.media as TrysteroRoom | null) ?? null;
  }

  private attach(room: TransportRoom | null) {
    this.transport = room;
    if (!room) {
      // Left the room: my shares end, everything I watched is gone.
      for (const shareId of [...this.hosted.keys()]) this.stopShare(shareId, { silent: true });
      this.views.clear();
      this.streams.clear();
      this.subscribed.clear();
      this.controlPending.clear();
      this.controlEnds.clear();
      this.requestAt.clear();
      this.controllerGoneSince.clear();
      this.lastSeq.clear();
      this.lastCseq.clear();
      for (const timer of this.pingTimers.values()) clearInterval(timer);
      this.pingTimers.clear();
      this.emit();
      return;
    }
    room.on('share', (data, peerId) => this.onShareMessage(data, peerId));
    room.on('clock', (data, peerId) => this.onClockMessage(data, peerId));
    const media = this.media;
    if (media) {
      media.onPeerStream = (stream, _peerId, metadata) => {
        const shareId = (metadata as { shareId?: string } | undefined)?.shareId;
        debugLog('share', 'stream arrived', { shareId, from: _peerId.slice(0, 6), tracks: stream.getTracks().length, wanted: !!shareId && this.subscribed.has(shareId) });
        if (!shareId || !this.subscribed.has(shareId)) return;
        this.streams.set(shareId, stream);
        this.retries.delete(shareId);
        // A track that ends (the sharer's connection dropped) leaves no stream,
        // so the retry in the heartbeat asks again.
        for (const track of stream.getTracks()) {
          track.addEventListener('ended', () => {
            if (this.streams.get(shareId) !== stream) return;
            debugLog('share', 'stream track ended', { shareId, kind: track.kind });
            this.streams.delete(shareId);
            this.emit();
          });
        }
        this.emit();
      };
    }
    this.heartbeat ??= setInterval(() => {
      for (const share of this.hosted.values()) this.broadcastState(share);
      this.checkViews();
      this.checkControl();
    }, HEARTBEAT_MS);
  }

  private send(message: ShareMessage, target?: string | string[]) {
    void this.transport?.send('share', message, target);
  }

  private onPeerActive(peerId: string) {
    // A newcomer (or a reconnection) learns about my shares.
    for (const share of this.hosted.values()) {
      this.send(this.announcement(share), peerId);
      this.broadcastState(share, peerId);
    }
  }

  private onPeerGone(peerId: string, memberId: string | undefined) {
    const reachable = !!memberId && this.session.routeTo(memberId).length > 0;
    for (const share of this.hosted.values()) {
      if (share.subscribers.delete(peerId)) {
        this.dropViewerStream(share, peerId);
        this.emit();
      }
      if (memberId && !reachable && share.controlRequests.delete(memberId)) {
        this.closeRequest(share.shareId, memberId);
        this.emit();
      }
    }
    if (!memberId) return;
    // A stream rides a direct path only: with none left it is dead (the
    // heartbeat re-subscribes when a direct path is back).
    if (!this.session.isDirect(memberId)) {
      for (const view of this.views.values()) {
        if (view.sharer === memberId && this.streams.delete(view.shareId)) {
          debugLog('share', 'stream dropped: no direct path to the sharer', { shareId: view.shareId });
          this.emit();
        }
      }
    }
    if (reachable) return;
    for (const view of this.views.values()) {
      if (view.sharer !== memberId || view.ended) continue;
      this.markLost(view);
      if (this.controlPending.delete(view.shareId)) this.endControl(view.shareId, 'lost');
    }
    this.emit();
  }

  private markLost(view: ShareView) {
    if (view.lost) return;
    view.lost = true;
    this.streams.delete(view.shareId);
    clearTimeout(this.lostTimers.get(view.shareId));
    this.lostTimers.set(
      view.shareId,
      setTimeout(() => {
        view.ended = true;
        this.endedByLoss.add(view.shareId);
        this.emit();
      }, this.lostGraceMs),
    );
  }

  /** Viewer upkeep, every heartbeat: quiet sharers show as lost, and a stream
   *  viewer with no stream asks again once a direct path exists. */
  private checkViews() {
    const now = this.now();
    let changed = false;
    for (const view of this.views.values()) {
      if (view.ended) continue;
      const last = this.lastStateAt.get(view.shareId);
      if (!view.lost && last !== undefined && now - last > this.staleMs) {
        this.markLost(view);
        changed = true;
      }
      if (this.subscribed.has(view.shareId) && !this.streams.has(view.shareId) && this.session.isDirect(view.sharer)) {
        const tries = this.retries.get(view.shareId) ?? 0;
        if (now - (this.subscribedAt.get(view.shareId) ?? 0) > Math.min(30_000, this.resubscribeMs * 2 ** tries)) {
          this.subscribedAt.set(view.shareId, now);
          this.retries.set(view.shareId, tries + 1);
          debugLog('share', 'asking for the stream again', { shareId: view.shareId, attempt: tries + 1, to: this.session.routeTo(view.sharer).map((p) => p.slice(0, 6)) });
          this.send({ t: 'subscribe', shareId: view.shareId }, this.session.routeTo(view.sharer));
        }
      }
    }
    if (changed) this.emit();
  }

  /** Control housekeeping, every heartbeat (the review's UI-6 / SYNC-10). */
  private checkControl() {
    const now = this.now();
    let changed = false;
    // Viewer: a request nobody answered is withdrawn.
    for (const [shareId, at] of this.controlPending) {
      if (now - at <= this.controlWaitMs) continue;
      this.controlPending.delete(shareId);
      this.send({ t: 'control-cancel', shareId }, this.sharerPeers(shareId));
      this.endControl(shareId, 'unanswered');
      changed = true;
    }
    // Sharer: requests expire too, and a controller who left (or stays
    // unreachable) loses control.
    const room = this.session.getSnapshot().room;
    for (const share of this.hosted.values()) {
      for (const memberId of [...share.controlRequests.keys()]) {
        if (now - (this.requestAt.get(`${share.shareId}:${memberId}`) ?? now) <= this.controlWaitMs) continue;
        share.controlRequests.delete(memberId);
        this.closeRequest(share.shareId, memberId);
        changed = true;
      }
      const controller = share.controller;
      if (!controller) {
        this.controllerGoneSince.delete(share.shareId);
        continue;
      }
      const member = !room || controller in room.members;
      if (member && this.session.routeTo(controller).length > 0) {
        this.controllerGoneSince.delete(share.shareId);
        continue;
      }
      const since = this.controllerGoneSince.get(share.shareId) ?? now;
      this.controllerGoneSince.set(share.shareId, since);
      if (!member || now - since > this.controllerGraceMs) {
        debugLog('share', 'controller gone: taking control back', { shareId: share.shareId, left: !member });
        this.controllerGoneSince.delete(share.shareId);
        this.grantControl(share.shareId, null);
      }
    }
    if (changed) this.emit();
  }

  /** Is this control info (announce / 'control') at least as new as what I
   *  have? Records it when it is. */
  private freshControl(shareId: string, cseq: number | undefined): boolean {
    if (cseq === undefined) return true;
    const last = this.lastCseq.get(shareId);
    if (last !== undefined && cseq < last) return false;
    this.lastCseq.set(shareId, cseq);
    return true;
  }

  private endControl(shareId: string, why: ControlEnd['why']) {
    this.controlEnds.set(shareId, { why, at: this.now() });
  }

  /** Control of a share I watch went from one person to another. */
  private controlMoved(shareId: string, from: string | null, to: string | null) {
    if (to === this.session.me) this.controlEnds.delete(shareId);
    else if (from === this.session.me) this.endControl(shareId, 'returned');
  }

  private closeRequest(shareId: string, memberId: string) {
    this.requestAt.delete(`${shareId}:${memberId}`);
    this.onControlRequestClosed?.(shareId, memberId);
  }

  private enforcePermissions() {
    const room = this.session.getSnapshot().room;
    if (!room) return;
    for (const share of [...this.hosted.values()]) {
      if (!canShare(room, this.session.me)) this.stopShare(share.shareId);
    }
    // A sharer who is no longer in the room (left, removed) has no shares —
    // ended the way a quiet sharer's are, so a later state (an admission
    // that reached me after their announce) still brings it back.
    for (const view of this.views.values()) {
      if (view.ended || view.sharer in room.members) continue;
      view.ended = true;
      this.endedByLoss.add(view.shareId);
      this.streams.delete(view.shareId);
      clearTimeout(this.lostTimers.get(view.shareId));
      this.lostTimers.delete(view.shareId);
      this.controlPending.delete(view.shareId);
    }
    this.emit();
  }

  // ── sharing (host) ──────────────────────────────────────────────────────

  /** Whether I can receive THIS share's live stream: the sharer's browser can
   *  stream AND I have a direct WebRTC path to them (not only the relay bus).
   *  Over the bus only "My copy" works. */
  canStreamFrom(shareId: string): boolean {
    const view = this.view(shareId);
    return !!view && view.streamable && this.session.isDirect(view.sharer);
  }

  /** The file behind one of MY shares (for "save a copy" requests). */
  fileForShare(shareId: string): File | null {
    return this.hosted.get(shareId)?.file ?? null;
  }

  /** Is this peer receiving my stream of this share right now? */
  isStreamingTo(shareId: string, peerId: string): boolean {
    return this.hosted.get(shareId)?.subscribers.has(peerId) ?? false;
  }

  /** My member id. */
  get myId(): string {
    return this.session.me;
  }

  canShareNow(): boolean {
    const snapshot = this.session.getSnapshot();
    return snapshot.status.kind === 'in-room' && !!snapshot.room && canShare(snapshot.room, this.session.me);
  }

  isSharing(tabId: string): string | null {
    for (const share of this.hosted.values()) if (share.tabId === tabId) return share.shareId;
    return null;
  }

  /**
   * Share a tab. Call from a click (the audio route may need to start its
   * AudioContext). Resolves to the share id, or null when not allowed.
   */
  startShare(input: { tabId: string; title: string; element: HTMLVideoElement | null; file: File | null }): string | null {
    if (!this.canShareNow()) return null;
    const existing = this.isSharing(input.tabId);
    if (existing) return existing;
    const share: HostedShare = {
      shareId: newShareId(),
      tabId: input.tabId,
      title: input.title,
      element: null,
      file: null,
      fingerprint: null,
      duration: null,
      streamable: false,
      stream: null,
      videoTrack: null,
      audioTrack: null,
      subscribers: new Set(),
      viewerStreams: new Map(),
      controller: null,
      controlRequests: new Map(),
      seq: 0,
      controlSeq: 0,
      cleanup: null,
    };
    this.hosted.set(share.shareId, share);
    this.setSource(share, input.element, input.file, input.title);
    this.emit();
    return share.shareId;
  }

  /** The share continues in another tab (the sharer moved to the next file). */
  retargetShare(shareId: string, tabId: string) {
    const share = this.hosted.get(shareId);
    if (!share) return;
    share.tabId = tabId;
    this.emit();
  }

  /** The shared tab's player was re-created, or moved to another file. */
  updateSource(shareId: string, element: HTMLVideoElement | null, file: File | null, title: string) {
    const share = this.hosted.get(shareId);
    if (share) this.setSource(share, element, file, title);
  }

  private setSource(share: HostedShare, element: HTMLVideoElement | null, file: File | null, title: string) {
    const fileChanged = file !== share.file;
    const newSound = share.stream !== null && element !== share.element;
    share.cleanup?.();
    share.cleanup = null;
    share.element = element;
    share.file = file;
    share.title = title;
    if (fileChanged) {
      share.fingerprint = null;
      share.duration = null;
      if (file) {
        void fingerprintOf(file).then((fingerprint) => {
          if (share.file !== file || !this.hosted.has(share.shareId)) return;
          share.fingerprint = fingerprint;
          this.send(this.announcement(share));
        });
      }
    }
    share.streamable = canCapture(element);
    if (element) {
      // Audio for the room comes from the Web Audio split (never muted by
      // the sharer's own volume); created once per element.
      if (share.streamable) audioRouteFor(element).streamTrack();
      const videoTrack = share.streamable ? captureVideoTrack(element) : null;
      if (share.stream && share.videoTrack && videoTrack) {
        void Promise.all(this.media?.replaceTrack(share.videoTrack, videoTrack) ?? []).catch(() => {});
        for (const stream of [share.stream, ...share.viewerStreams.values()]) {
          stream.removeTrack(share.videoTrack);
          stream.addTrack(videoTrack);
        }
        share.videoTrack = videoTrack;
      } else if (videoTrack) this.openStream(share, element, videoTrack);
      if (newSound) this.swapAudio(share, element);
      const onChange = () => this.broadcastState(share);
      const onMetadata = () => {
        share.duration = Number.isFinite(element.duration) ? element.duration : null;
        // Shown before its header was read: there was no picture to capture yet.
        const first = share.streamable && !share.stream ? captureVideoTrack(element) : null;
        if (first) this.openStream(share, element, first);
        // A fresh source needs a fresh captured track (S2 T8).
        else this.recapture(share, element, false);
        this.send(this.announcement(share));
        this.broadcastState(share);
      };
      // Chrome stops every captured track when the element fires 'ended' and
      // makes new ones only on the next loadedmetadata: a seek or play after
      // the end would keep streaming a dead track (viewers freeze on the last
      // frame). Re-capture as soon as playback moves again.
      const onRevive = () => this.recapture(share, element, true);
      const events = ['play', 'pause', 'seeked', 'ratechange', 'playing', 'waiting', 'ended'] as const;
      const revive = ['seeking', 'play'] as const;
      for (const name of events) element.addEventListener(name, onChange);
      for (const name of revive) element.addEventListener(name, onRevive);
      element.addEventListener('loadedmetadata', onMetadata);
      share.cleanup = () => {
        for (const name of events) element.removeEventListener(name, onChange);
        for (const name of revive) element.removeEventListener(name, onRevive);
        element.removeEventListener('loadedmetadata', onMetadata);
      };
      if (element.readyState >= 1) share.duration = Number.isFinite(element.duration) ? element.duration : null;
    }
    this.send(this.announcement(share));
    this.broadcastState(share);
    this.emit();
  }

  private openStream(share: HostedShare, element: HTMLVideoElement, videoTrack: MediaStreamTrack) {
    const audioTrack = audioRouteFor(element).streamTrack();
    if (!audioTrack) return;
    share.stream = new MediaStream([videoTrack, audioTrack]);
    share.videoTrack = videoTrack;
    share.audioTrack = audioTrack;
  }

  /** Every player has a sound of its own: whoever is watching gets the new one's. */
  private swapAudio(share: HostedShare, element: HTMLVideoElement) {
    const old = share.audioTrack;
    if (!share.streamable || !share.stream || !old) return;
    const fresh = audioRouteFor(element).streamTrack();
    if (!fresh || fresh === old) return;
    for (const stream of [share.stream, ...share.viewerStreams.values()]) {
      stream.removeTrack(old);
      stream.addTrack(fresh);
    }
    share.audioTrack = fresh;
    void Promise.all(this.media?.replaceTrack(old, fresh) ?? []).catch(() => {});
  }

  /**
   * Swap in a freshly captured video track (always, or only when the current
   * one has ended). Senders still point at the old track, so replaceTrack
   * finds them; quality is re-tuned once the swap has landed.
   */
  private recapture(share: HostedShare, element: HTMLVideoElement, onlyIfEnded: boolean) {
    const old = share.videoTrack;
    if (!share.streamable || !share.stream || !old || share.element !== element) return;
    if (onlyIfEnded && old.readyState !== 'ended') return;
    const fresh = captureVideoTrack(element);
    if (!fresh || fresh === old) return;
    for (const stream of [share.stream, ...share.viewerStreams.values()]) {
      stream.removeTrack(old);
      stream.addTrack(fresh);
    }
    share.videoTrack = fresh;
    old.stop();
    void Promise.all(this.media?.replaceTrack(old, fresh) ?? [])
      .then(() => this.tuneQuality(share))
      .catch(() => {});
  }

  private announcement(share: HostedShare): ShareMessage {
    return {
      t: 'announce',
      shareId: share.shareId,
      title: share.title,
      fingerprint: share.fingerprint,
      duration: share.duration,
      streamable: share.streamable,
      controller: share.controller,
      cseq: share.controlSeq,
    };
  }

  private playbackOf(share: HostedShare): Playback {
    const element = share.element;
    if (!element) return { playing: false, t: 0, rate: 1, at: this.now() };
    const stalled = element.readyState < 3 && !element.paused;
    return {
      playing: !element.paused && !element.ended && !stalled,
      t: Math.max(0, element.currentTime || 0),
      rate: element.playbackRate || 1,
      at: this.now(),
    };
  }

  private broadcastState(share: HostedShare, target?: string) {
    share.seq += 1;
    this.send({ t: 'state', shareId: share.shareId, seq: share.seq, state: this.playbackOf(share) }, target);
  }

  stopShare(shareId: string, options: { silent?: boolean } = {}) {
    const share = this.hosted.get(shareId);
    if (!share) return;
    share.cleanup?.();
    if (share.stream) {
      for (const peerId of share.subscribers) this.dropViewerStream(share, peerId);
      share.videoTrack?.stop();
    }
    this.hosted.delete(shareId);
    if (!options.silent) this.send({ t: 'end', shareId });
    this.emit();
  }

  private addViewer(share: HostedShare, peerId: string) {
    debugLog('share', 'viewer subscribes', { shareId: share.shareId, peer: peerId.slice(0, 6), hasStream: !!share.stream, already: share.subscribers.has(peerId) });
    if (!share.stream || share.subscribers.has(peerId)) return;
    // Never hand a late joiner a track that died at the end of the video.
    if (share.element) this.recapture(share, share.element, true);
    share.subscribers.add(peerId);
    const viewerStream = new MediaStream(share.stream.getTracks());
    share.viewerStreams.set(peerId, viewerStream);
    const sends = this.media?.addStream(viewerStream, { target: peerId, metadata: { shareId: share.shareId } }) ?? [];
    void Promise.all(sends).then(() => this.tuneQuality(share)).catch(() => {});
    this.emit();
  }

  private dropViewerStream(share: HostedShare, peerId: string) {
    const stream = share.viewerStreams.get(peerId);
    share.viewerStreams.delete(peerId);
    if (!stream) return;
    try {
      this.media?.removeStream(stream, { target: peerId });
    } catch {
      // the peer may already be gone
    }
  }

  /** Bitrate / resolution per viewer, from how many stream viewers there are. */
  private tuneQuality(share: HostedShare) {
    const media = this.media;
    if (!media || !share.videoTrack) return;
    const viewers = Math.max(1, share.subscribers.size);
    const height = share.element?.videoHeight || 720;
    const fullQuality = viewers <= 3;
    const scaleResolutionDownBy = fullQuality ? 1 : Math.max(1, height / 720);
    const maxBitrate = fullQuality ? 5_000_000 : 2_500_000;
    const peers = media.getPeers();
    for (const peerId of share.subscribers) {
      const sender = peers[peerId]?.getSenders().find((candidate) => candidate.track === share.videoTrack);
      if (!sender) continue;
      const parameters = sender.getParameters();
      if (!parameters.encodings?.length) parameters.encodings = [{}];
      for (const encoding of parameters.encodings) {
        encoding.maxBitrate = maxBitrate;
        encoding.maxFramerate = 30;
        encoding.scaleResolutionDownBy = scaleResolutionDownBy;
      }
      (parameters as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference = 'maintain-framerate';
      void sender.setParameters(parameters).catch(() => {});
    }
  }

  grantControl(shareId: string, memberId: string | null) {
    const share = this.hosted.get(shareId);
    if (!share) return;
    share.controller = memberId;
    share.controlSeq += 1;
    // Everyone who asked hears who has it now, and stops waiting: their
    // requests are over here too, not only the one that was granted.
    for (const asker of [...share.controlRequests.keys()]) {
      share.controlRequests.delete(asker);
      this.closeRequest(shareId, asker);
    }
    this.send({ t: 'control', shareId, controller: memberId, cseq: share.controlSeq });
    this.emit();
  }

  denyControl(shareId: string, memberId: string) {
    const share = this.hosted.get(shareId);
    if (!share?.controlRequests.delete(memberId)) return;
    this.closeRequest(shareId, memberId);
    this.send({ t: 'control', shareId, controller: share.controller, cseq: share.controlSeq }, this.session.routeTo(memberId));
    this.emit();
  }

  // ── watching (viewer) ──────────────────────────────────────────────────

  private sharerPeers(shareId: string): string[] {
    const view = this.views.get(shareId);
    return view ? this.session.routeTo(view.sharer) : [];
  }

  /** Receive the sharer's stream (stream mode). */
  watchStream(shareId: string) {
    this.subscribed.add(shareId);
    this.startClock(shareId);
    this.subscribedAt.set(shareId, this.now());
    this.send({ t: 'subscribe', shareId }, this.sharerPeers(shareId));
  }

  /** Drop the current stream and ask the sharer for a fresh one. */
  reconnectStream(shareId: string) {
    if (!this.subscribed.has(shareId)) return this.watchStream(shareId);
    this.streams.delete(shareId);
    this.retries.delete(shareId);
    this.subscribedAt.set(shareId, this.now());
    this.send({ t: 'subscribe', shareId }, this.sharerPeers(shareId));
    this.emit();
  }

  /** Stop receiving the stream (closing the tab, or switching to my copy). */
  stopStream(shareId: string) {
    if (!this.subscribed.delete(shareId)) return;
    this.streams.delete(shareId);
    this.send({ t: 'unsubscribe', shareId }, this.sharerPeers(shareId));
    this.emit();
  }

  /** Keep a clock for a share (local-copy mode needs it; cheap otherwise). */
  startClock(shareId: string) {
    if (this.pingTimers.has(shareId)) return;
    let count = 0;
    const ping = () => {
      count += 1;
      void this.transport?.send('clock', { t: 'ping', t0: this.now() }, this.sharerPeers(shareId));
      // Quick samples first, then every 2 s.
      if (count === 5) {
        clearInterval(this.pingTimers.get(shareId));
        this.pingTimers.set(shareId, setInterval(ping, 2000));
      }
    };
    this.pingTimers.set(shareId, setInterval(ping, 300));
    ping();
  }

  stopClock(shareId: string) {
    clearInterval(this.pingTimers.get(shareId));
    this.pingTimers.delete(shareId);
  }

  clock(shareId: string): ClockEstimate {
    let clock = this.clocks.get(shareId);
    if (!clock) {
      clock = new ClockEstimate();
      this.clocks.set(shareId, clock);
    }
    return clock;
  }

  requestControl(shareId: string) {
    const view = this.views.get(shareId);
    if (!view) return;
    const peers = this.sharerPeers(shareId);
    if (peers.length === 0) {
      this.endControl(shareId, 'unreachable');
      this.emit();
      return;
    }
    this.controlEnds.delete(shareId);
    this.controlPending.set(shareId, this.now());
    this.send({ t: 'control-request', shareId }, peers);
    this.emit();
  }

  /** Withdraw my open control request. */
  cancelControlRequest(shareId: string) {
    if (!this.controlPending.delete(shareId)) return;
    this.send({ t: 'control-cancel', shareId }, this.sharerPeers(shareId));
    this.emit();
  }

  /** Forget how my last control request ended (the user read it). */
  clearControlNote(shareId: string) {
    if (this.controlEnds.delete(shareId)) this.emit();
  }

  hasControl(shareId: string): boolean {
    return this.views.get(shareId)?.controller === this.session.me;
  }

  sendControl(shareId: string, cmd: ControlCommand) {
    if (!this.hasControl(shareId)) {
      debugLog('share', 'control command not sent: no control', { shareId, type: cmd.type });
      return;
    }
    debugLog('share', 'control command sent', { shareId, cmd });
    this.send({ t: 'control-cmd', shareId, cmd }, this.sharerPeers(shareId));
  }

  view(shareId: string): ShareView | undefined {
    return this.views.get(shareId);
  }

  // ── incoming ────────────────────────────────────────────────────────────

  private onShareMessage(data: unknown, peerId: string) {
    const parsed = shareMessageSchema.safeParse(data);
    const from = this.session.memberOfPeer(peerId);
    if (!parsed.success || !from) return;
    const message = parsed.data;
    const room = this.session.getSnapshot().room;
    switch (message.t) {
      case 'announce': {
        if (room && !canShare(room, from)) return; // Q5, enforced by every receiver
        const previous = this.views.get(message.shareId);
        if (previous && previous.sharer !== from) return; // someone else's id
        if (previous?.ended && !this.endedByLoss.has(message.shareId)) return; // it really ended
        clearTimeout(this.lostTimers.get(message.shareId));
        this.endedByLoss.delete(message.shareId);
        this.lastStateAt.set(message.shareId, this.now());
        this.views.set(message.shareId, {
          shareId: message.shareId,
          sharer: from,
          sharerName: this.session.nameOf(from),
          title: message.title,
          fingerprint: message.fingerprint,
          duration: message.duration,
          streamable: message.streamable,
          controller: this.freshControl(message.shareId, message.cseq) ? message.controller : (previous?.controller ?? message.controller),
          state: previous?.state ?? null,
          lost: false,
          ended: false,
        });
        const controller = this.views.get(message.shareId)!.controller;
        if (previous && previous.controller !== controller) {
          this.controlPending.delete(message.shareId);
          this.controlMoved(message.shareId, previous.controller, controller);
        }
        // (A stream viewer without a stream re-subscribes from the heartbeat.)
        this.emit();
        return;
      }
      case 'state': {
        const view = this.views.get(message.shareId);
        if (!view) {
          // A share we never heard announced (that message was lost): ask.
          if (this.now() - (this.queriedAt.get(message.shareId) ?? 0) > QUERY_MS) {
            this.queriedAt.set(message.shareId, this.now());
            this.send({ t: 'query', shareId: message.shareId }, peerId);
          }
          return;
        }
        if (view.sharer !== from) return;
        if (view.ended && !this.endedByLoss.has(message.shareId)) return;
        // Out of order (the relays deliver in any order): an older state
        // would roll playback back (the review's SYNC-7).
        const lastSeq = this.lastSeq.get(message.shareId);
        if (lastSeq !== undefined && message.seq <= lastSeq) return;
        this.lastSeq.set(message.shareId, message.seq);
        this.lastStateAt.set(message.shareId, this.now());
        if (view.lost || view.ended) {
          view.lost = false;
          view.ended = false;
          this.endedByLoss.delete(message.shareId);
          clearTimeout(this.lostTimers.get(message.shareId));
          this.lostTimers.delete(message.shareId);
        }
        view.state = message.state;
        this.emit();
        return;
      }
      case 'query': {
        const share = this.hosted.get(message.shareId);
        if (!share) return;
        this.send(this.announcement(share), peerId);
        this.broadcastState(share, peerId);
        return;
      }
      case 'end': {
        const view = this.views.get(message.shareId);
        if (!view || view.sharer !== from) return;
        view.ended = true;
        this.endedByLoss.delete(message.shareId);
        clearTimeout(this.lostTimers.get(message.shareId));
        this.streams.delete(message.shareId);
        this.subscribed.delete(message.shareId);
        this.stopClock(message.shareId);
        this.controlPending.delete(message.shareId);
        this.controlEnds.delete(message.shareId);
        this.emit();
        return;
      }
      case 'control': {
        const view = this.views.get(message.shareId);
        if (!view || view.sharer !== from) return;
        if (!this.freshControl(message.shareId, message.cseq)) return;
        const before = view.controller;
        view.controller = message.controller;
        if (this.controlPending.delete(message.shareId)) this.endControl(message.shareId, 'refused');
        this.controlMoved(message.shareId, before, message.controller);
        this.emit();
        return;
      }
      case 'subscribe': {
        const share = this.hosted.get(message.shareId);
        // A stream needs a direct path; over the relay bus there is none.
        if (!share || peerId.startsWith('bus:')) return;
        // Asked again: the viewer has no working stream, so send a fresh one.
        if (share.subscribers.delete(peerId)) this.dropViewerStream(share, peerId);
        this.addViewer(share, peerId);
        return;
      }
      case 'unsubscribe': {
        const share = this.hosted.get(message.shareId);
        if (!share?.subscribers.delete(peerId)) return;
        this.dropViewerStream(share, peerId);
        this.emit();
        return;
      }
      case 'control-request': {
        const share = this.hosted.get(message.shareId);
        if (!share || share.controller === from) return;
        const name = this.session.nameOf(from);
        const repeat = share.controlRequests.has(from);
        share.controlRequests.set(from, name);
        // The same ask over a second path keeps its time; asked again later,
        // it runs from then.
        const key = `${share.shareId}:${from}`;
        if (this.now() - (this.requestAt.get(key) ?? -Infinity) > SAME_ASK_MS) this.requestAt.set(key, this.now());
        if (!repeat) this.onControlRequest?.(share.shareId, from, name);
        this.emit();
        return;
      }
      case 'control-cancel': {
        const share = this.hosted.get(message.shareId);
        if (!share?.controlRequests.delete(from)) return;
        this.closeRequest(share.shareId, from);
        this.emit();
        return;
      }
      case 'control-cmd': {
        const share = this.hosted.get(message.shareId);
        debugLog('share', 'control command', { shareId: message.shareId, cmd: message.cmd, from: from.slice(0, 6), accepted: !!share && share.controller === from });
        if (!share || share.controller !== from) return;
        this.onControlCommand?.(share.shareId, message.cmd);
        const element = share.element;
        if (!element) return;
        if (message.cmd.type === 'play') void element.play().catch(() => {});
        else if (message.cmd.type === 'pause') element.pause();
        else if (message.cmd.type === 'seek') element.currentTime = message.cmd.t;
        else element.playbackRate = message.cmd.rate;
        return;
      }
    }
  }

  private onClockMessage(data: unknown, peerId: string) {
    const parsed = clockMessageSchema.safeParse(data);
    if (!parsed.success) return;
    if (parsed.data.t === 'ping') {
      void this.transport?.send('clock', { t: 'pong', t0: parsed.data.t0, t1: this.now() }, peerId);
      return;
    }
    const from = this.session.memberOfPeer(peerId);
    const sample = clockSample(parsed.data.t0, parsed.data.t1, this.now());
    for (const view of this.views.values()) {
      if (view.sharer === from) this.clock(view.shareId).add(sample);
    }
  }
}

export { canCapture, CONTROL_WAIT_MS, ShareController };
export type { ControlEnd, MyShareView, ShareSnapshot, ShareView };
