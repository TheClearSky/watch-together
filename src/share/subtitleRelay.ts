/**
 * Subtitles travel with a share. A stream viewer has no file to read
 * embedded tracks from, so the sharer sends them, while the file is still
 * being read (`subtitles/feed.ts`: a text that only grows):
 *
 *   viewer ── get {live: which feed, how far I am} ──► sharer
 *          ◄── feed {feed, at, data} ────────────────  what comes after that,
 *          ◄── feed … ───────────────────────────────  and more as it is found
 *          ◄── font {feed, chunk} ───────────────────  between them, often MBs
 *
 * Each viewer is sent every piece once. A piece that does not follow on
 * from what is here makes the viewer ask again from where they are, and so
 * does silence before the end. When the share moves to another film, a feed
 * with another name begins at 0, and replaces this one.
 *
 * Versions before this one know neither `live` nor those two messages: they
 * ignore them, and are sent everything in one go once the file was read:
 *
 *   viewer ── get ──────────────────────────────► sharer
 *          ◄── manifest {rev, track keys, fonts} ──
 *          ◄── chunks (≤48 KiB each, paced) ───────  tracks first, then fonts
 *
 * Asked by us, an older sharer answers that way too, so both are understood.
 * Fonts are SHA-256-verified against what was announced.
 */
import { z } from 'zod';
import type { SubtitlePayload } from '../player/VideoPlayer';
import type { RoomSession, TransportRoom } from '@theclearsky/easy-peer-room';
import { FeedReader, FeedWriter, wholeTracks } from '../subtitles/feed';
import type { SubtitleSource } from '../subtitles/feed';
import {
  createChunkAssembler,
  fontChunks,
  fontManifest,
  fontManifestSchema,
  MAX_CHUNK_BYTES,
  parseSerializedTrack,
  payloadChunkSchema,
  splitPayload,
  trackChunks,
  verifiedFont,
} from '../subtitles/serialize';
import type { FontManifestEntry, PayloadChunk, SerializedSubtitleTrack } from '../subtitles/serialize';
import type { ShareController } from './shareController';

const shareId = z.string().min(1).max(24);
const feedName = z.string().min(1).max(40);
const relayMessageSchema = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('get'),
    shareId,
    /** I can follow a feed; this is what I have of it. */
    live: z
      .object({ feed: feedName.optional(), at: z.number().int().nonnegative(), fonts: z.array(z.string().max(64)).max(200) })
      .optional(),
  }),
  z.object({ t: z.literal('feed'), shareId, feed: feedName, at: z.number().int().nonnegative(), data: z.string().max(MAX_CHUNK_BYTES) }),
  z.object({ t: z.literal('font'), shareId, feed: feedName, chunk: payloadChunkSchema }),
  z.object({
    t: z.literal('manifest'),
    shareId,
    rev: z.number().int(),
    tracks: z.array(z.string().max(80)).max(64),
    fonts: fontManifestSchema,
  }),
  z.object({ t: z.literal('chunk'), shareId, rev: z.number().int(), chunk: payloadChunkSchema }),
]);
type RelayMessage = z.infer<typeof relayMessageSchema>;
type JsonObject = Extract<Parameters<TransportRoom['send']>[1], Record<string, unknown>>;

/** Fonts beyond this (total) are not sent; ASS falls back to the default font. */
const MAX_FONT_BYTES = 30 * 1024 * 1024;
/** Pause between chunks so subtitles never crowd out playback messages. */
const CHUNK_GAP_MS = 15;
/** New lines are gathered this long while the file is being read. */
const GATHER_MS = 500;
/** A missing piece is asked for again at most this often. */
const ASK_AGAIN_MS = 1000;
/** Nothing new for this long, and it is not all here: ask again … */
const QUIET_MS = 8000;
/** … this many times before waiting for something to change. */
const QUIET_ASKS = 5;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The feed of a film nothing has been read of (yet). */
const NO_FEED = 'none';

/** Sharer: what one of my player tabs has read of its file. */
type TabFeed = {
  /** What viewers know this text by. */
  name: string;
  /** Which file; another one in the same tab is another feed. */
  file: string;
  writer: FeedWriter;
  source: SubtitleSource;
  /** Announced fonts; `at` is how much text says so. */
  fonts: { entry: FontManifestEntry; data: ArrayBuffer; at: number }[];
  /** Fonts taken in so far, and their bytes. */
  taken: number;
  bytes: number;
  /** Hashing the fonts, one offer after the other. */
  work: Promise<void>;
};

/** Sharer: a viewer who follows a share's feed, and what they were sent. */
type Follower = {
  feed: string | null;
  at: number;
  fonts: Set<string>;
  /** What is left of the font on its way. */
  queue: PayloadChunk[];
  /** When they were last sent lines. */
  textAt: number;
  sending: boolean;
};

/** Viewer: a share's subtitles, as a feed or (from older versions) whole. */
type Incoming = { fontData: Map<string, ArrayBuffer>; assembler: ReturnType<typeof createChunkAssembler>; payload: SubtitlePayload | null } & (
  | { kind: 'feed'; feed: string; reader: FeedReader }
  | { kind: 'whole'; rev: number; trackKeys: string[]; fonts: FontManifestEntry[]; tracks: Map<string, SerializedSubtitleTrack> }
);

class SubtitleRelay {
  private transport: TransportRoom | null = null;
  /** Sharer: embedded subtitles per player tab. */
  private readonly byTab = new Map<string, TabFeed>();
  /** Sharer: who follows along, per share. */
  private readonly followers = new Map<string, Map<string, Follower>>();
  /** Sharer: who takes everything in one go, per share (re-sent when the video changes). */
  private readonly askers = new Map<string, Set<string>>();
  /** Sharer: which tab each share last sent them, and its revision. */
  private readonly sent = new Map<string, { tabId: string; rev: number }>();
  /** Viewer: what is arriving / arrived, per share. */
  private readonly incoming = new Map<string, Incoming>();
  /** Viewer: when I last asked, how often into silence, and the next look. */
  private readonly asked = new Map<string, { at: number; quiet: number; timer: ReturnType<typeof setTimeout> | undefined }>();
  private readonly listeners = new Set<() => void>();
  private version = 0;
  private readonly unlisten: Array<() => void> = [];
  private readonly timing: { gatherMs: number; askAgainMs: number; quietMs: number };

  constructor(
    private readonly session: RoomSession,
    private readonly shares: ShareController,
    timing: { gatherMs?: number; askAgainMs?: number; quietMs?: number } = {},
  ) {
    this.timing = { gatherMs: GATHER_MS, askAgainMs: ASK_AGAIN_MS, quietMs: QUIET_MS, ...timing };
    this.unlisten.push(
      session.listen({
        transport: (room) => {
          this.transport = room;
          if (room) room.on('subs', (data, peerId) => void this.onMessage(data, peerId));
        },
        peerGone: (peerId) => {
          for (const set of this.askers.values()) set.delete(peerId);
          for (const map of this.followers.values()) map.delete(peerId);
        },
      }),
      shares.subscribe(() => this.onSharesChanged()),
    );
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getVersion = () => this.version;

  private emit() {
    this.version += 1;
    for (const listener of this.listeners) listener();
  }

  // ── sharer ──────────────────────────────────────────────────────────────

  /** What a player tab has read of its file's embedded subtitles so far
   *  (called again and again while it reads). */
  setTabSubtitles(tabId: string, source: SubtitleSource) {
    const file = `${source.file.name}:${source.file.size}:${source.file.lastModified}`;
    let tab = this.byTab.get(tabId);
    if (!tab || tab.file !== file) {
      tab = { name: crypto.randomUUID(), file, writer: new FeedWriter(), source, fonts: [], taken: 0, bytes: 0, work: Promise.resolve() };
      this.byTab.set(tabId, tab);
    }
    const feed = tab;
    if (feed.writer.done) return; // the same file, read again
    feed.source = source;
    feed.writer.add(source);
    this.wakeTab(tabId);
    const fonts = source.fonts.slice(feed.taken);
    feed.taken += fonts.length;
    if (fonts.length === 0 && !source.done) return;
    feed.work = feed.work.then(async () => {
      const wanted = fonts.filter((font) => (feed.bytes += font.data.byteLength) <= MAX_FONT_BYTES);
      const manifest = await fontManifest(wanted);
      if (this.byTab.get(tabId) !== feed || feed.writer.done) return;
      feed.writer.addFonts(manifest);
      manifest.forEach((entry, index) => feed.fonts.push({ entry, data: wanted[index].data, at: feed.writer.text.length }));
      if (source.done) {
        feed.writer.finish();
        if (source.tracks.length > 0) {
          for (const share of this.shares.getSnapshot().mine) if (share.tabId === tabId) this.pushToAskers(share.shareId, tabId);
        }
      }
      this.wakeTab(tabId);
    });
  }

  forgetTab(tabId: string) {
    this.byTab.delete(tabId);
  }

  private onSharesChanged() {
    const mine = this.shares.getSnapshot().mine;
    for (const share of mine) {
      const last = this.sent.get(share.shareId);
      if (last && last.tabId !== share.tabId) this.pushToAskers(share.shareId, share.tabId);
      const feed = this.byTab.get(share.tabId)?.name ?? NO_FEED;
      for (const [peerId, follower] of this.followers.get(share.shareId) ?? []) {
        if (follower.feed !== feed) void this.serve(share.shareId, peerId, follower);
      }
    }
    for (const byShare of [this.askers, this.followers, this.sent]) {
      for (const id of [...byShare.keys()]) if (!mine.some((share) => share.shareId === id)) byShare.delete(id);
    }
  }

  private wakeTab(tabId: string) {
    for (const share of this.shares.getSnapshot().mine) {
      if (share.tabId !== tabId) continue;
      for (const [peerId, follower] of this.followers.get(share.shareId) ?? []) void this.serve(share.shareId, peerId, follower);
    }
  }

  /** Send one viewer what they do not have yet, piece by piece, until there
   *  is nothing left. Only one of these runs per viewer and share. */
  private async serve(id: string, peerId: string, follower: Follower) {
    if (follower.sending) return;
    follower.sending = true;
    try {
      while (this.transport && this.followers.get(id)?.get(peerId) === follower) {
        const share = this.shares.getSnapshot().mine.find((candidate) => candidate.shareId === id);
        if (!share) return;
        const next = this.nextFor(id, this.byTab.get(share.tabId) ?? null, follower);
        if (next === null) return;
        if (typeof next === 'number') {
          await pause(next);
          continue;
        }
        await this.transport.send('subs', next, peerId);
        await pause(CHUNK_GAP_MS);
      }
    } catch {
      // The line broke; they ask again from where they are.
    } finally {
      follower.sending = false;
    }
  }

  /** The next piece for a viewer, the ms until there may be one, or null.
   *  Lines go before fonts. */
  private nextFor(id: string, tab: TabFeed | null, follower: Follower): RelayMessage | number | null {
    const feed = tab?.name ?? NO_FEED;
    const moved = follower.feed !== feed;
    if (moved) Object.assign(follower, { feed, at: 0, fonts: new Set<string>(), queue: [] });
    const text = tab?.writer.text ?? '';
    const left = text.length - follower.at;
    const wait = follower.textAt + this.timing.gatherMs - Date.now();
    if (moved || (left > 0 && (wait <= 0 || left >= MAX_CHUNK_BYTES || tab?.writer.done))) {
      const at = follower.at;
      const [data] = splitPayload(text.slice(at, at + MAX_CHUNK_BYTES));
      follower.at += data.length;
      follower.textAt = Date.now();
      return { t: 'feed', shareId: id, feed, at, data };
    }
    if (follower.queue.length === 0) {
      const font = tab?.fonts.find(({ entry, at }) => at <= follower.at && !follower.fonts.has(entry.sha256));
      if (font) {
        follower.fonts.add(font.entry.sha256);
        follower.queue = fontChunks(font.entry, font.data);
      }
    }
    const chunk = follower.queue.shift();
    if (chunk) return { t: 'font', shareId: id, feed, chunk };
    return left > 0 ? wait : null;
  }

  private pushToAskers(id: string, tabId: string) {
    const targets = [...(this.askers.get(id) ?? [])];
    const rev = (this.sent.get(id)?.rev ?? 0) + 1;
    this.sent.set(id, { tabId, rev });
    if (targets.length > 0) void this.sendWhole(id, tabId, rev, targets);
  }

  /** Everything in one go, for versions that cannot follow a feed. */
  private async sendWhole(id: string, tabId: string, rev: number, targets: string[]) {
    const tab = this.byTab.get(tabId);
    const ready = tab?.writer.done ? tab : null;
    const tracks = ready ? wholeTracks(ready.source).map((track) => trackChunks(track)) : [];
    const fonts = ready?.fonts ?? [];
    const send = (message: RelayMessage) => this.transport?.send('subs', message, targets);
    await send({ t: 'manifest', shareId: id, rev, tracks: tracks.map((chunks) => chunks[0]?.key ?? ''), fonts: fonts.map(({ entry }) => entry) });
    const queue: PayloadChunk[] = [...tracks.flat(), ...fonts.flatMap(({ entry, data }) => fontChunks(entry, data))];
    for (const chunk of queue) {
      // A newer revision (the share moved on) supersedes this one.
      if (this.sent.get(id)?.rev !== rev) return;
      await send({ t: 'chunk', shareId: id, rev, chunk });
      await pause(CHUNK_GAP_MS);
    }
  }

  private onAsked(message: Extract<RelayMessage, { t: 'get' }>, peerId: string) {
    const share = this.shares.getSnapshot().mine.find((candidate) => candidate.shareId === message.shareId);
    if (!share) return;
    const id = share.shareId;
    if (message.live) {
      const { feed, at, fonts } = message.live;
      const tab = this.byTab.get(share.tabId);
      const goesOn = tab !== undefined && feed === tab.name && at <= tab.writer.text.length;
      // Always a fresh start: a send that hangs on a dead line ends nothing here.
      const follower: Follower = { feed: goesOn ? feed : null, at: goesOn ? at : 0, fonts: new Set(goesOn ? fonts : []), queue: [], textAt: 0, sending: false };
      if (!this.followers.has(id)) this.followers.set(id, new Map());
      this.followers.get(id)!.set(peerId, follower);
      void this.serve(id, peerId, follower);
      return;
    }
    if (!this.askers.has(id)) this.askers.set(id, new Set());
    this.askers.get(id)!.add(peerId);
    const last = this.sent.get(id);
    const rev = last?.tabId === share.tabId ? last.rev : (last?.rev ?? 0) + 1;
    this.sent.set(id, { tabId: share.tabId, rev });
    void this.sendWhole(id, share.tabId, rev, [peerId]);
  }

  // ── viewer ──────────────────────────────────────────────────────────────

  /** Ask the sharer for the subtitles of a share, from where I am with them
   *  (harmless to repeat). */
  request(id: string) {
    this.ask(id, 0);
  }

  private ask(id: string, quiet: number) {
    const view = this.shares.view(id);
    if (!view) return;
    const entry = this.incoming.get(id);
    const live: JsonObject =
      entry?.kind === 'feed' ? { feed: entry.feed, at: entry.reader.at, fonts: [...entry.fontData.keys()] } : { at: 0, fonts: [] };
    this.watch(id, quiet, Date.now());
    const peers = this.session.routeTo(view.sharer);
    if (peers.length > 0) void this.transport?.send('subs', { t: 'get', shareId: id, live }, peers)?.catch(() => {});
  }

  /** Look again after a silence: is it all here, or did something get lost? */
  private watch(id: string, quiet: number, at: number) {
    clearTimeout(this.asked.get(id)?.timer);
    const timer = setTimeout(() => {
      const view = this.shares.view(id);
      if (!view || view.ended || view.lost || this.isWhole(id) || quiet >= QUIET_ASKS) return;
      this.ask(id, quiet + 1);
    }, this.timing.quietMs);
    this.asked.set(id, { at, quiet, timer });
  }

  private isWhole(id: string): boolean {
    const entry = this.incoming.get(id);
    if (!entry) return false;
    // An older sharer sends the rest by itself.
    return entry.kind === 'whole' || (entry.reader.done && entry.reader.fonts.every((font) => entry.fontData.has(font.sha256)));
  }

  /** What arrived so far for a share (null: nothing / none). */
  subtitlesFor(id: string): SubtitlePayload | null {
    return this.incoming.get(id)?.payload ?? null;
  }

  // ── messages ────────────────────────────────────────────────────────────

  private async onMessage(data: unknown, peerId: string) {
    const parsed = relayMessageSchema.safeParse(data);
    if (!parsed.success) return;
    const message = parsed.data;
    if (message.t === 'get') {
      this.onAsked(message, peerId);
      return;
    }
    // Only the share's sharer may fill it.
    const id = message.shareId;
    const view = this.shares.view(id);
    if (!view || this.session.memberOfPeer(peerId) !== view.sharer) return;
    this.watch(id, 0, this.asked.get(id)?.at ?? 0);
    switch (message.t) {
      case 'feed':
        this.onFeed(message);
        return;
      case 'manifest':
        this.onManifest(message);
        return;
      case 'font': {
        const entry = this.incoming.get(id);
        if (entry?.kind === 'feed' && entry.feed === message.feed) await this.onFontChunk(id, entry, entry.reader.fonts, message.chunk);
        return;
      }
      case 'chunk': {
        const entry = this.incoming.get(id);
        if (entry?.kind !== 'whole' || entry.rev !== message.rev) return;
        if (message.chunk.key.startsWith('font:')) await this.onFontChunk(id, entry, entry.fonts, message.chunk);
        else this.onTrackChunk(entry, message.chunk);
      }
    }
  }

  private onFeed({ shareId: id, feed, at, data }: Extract<RelayMessage, { t: 'feed' }>) {
    let entry = this.incoming.get(id);
    if (entry?.kind !== 'feed' || entry.feed !== feed) {
      if (at > 0) return this.askAgain(id); // its beginning went missing
      entry = { kind: 'feed', feed, reader: new FeedReader(), fontData: new Map(), assembler: createChunkAssembler({ maxPending: 32 }), payload: null };
      const had = this.incoming.get(id)?.payload;
      this.incoming.set(id, entry);
      if (entry.reader.add(at, data) === 'more') this.show(entry);
      else if (had) this.emit();
      return;
    }
    const added = entry.reader.add(at, data);
    if (added === 'gap') this.askAgain(id);
    else if (added === 'more') this.show(entry);
  }

  private askAgain(id: string) {
    if (Date.now() - (this.asked.get(id)?.at ?? 0) >= this.timing.askAgainMs) this.ask(id, 0);
  }

  private onManifest(message: Extract<RelayMessage, { t: 'manifest' }>) {
    const before = this.incoming.get(message.shareId);
    const previous = before?.kind === 'whole' ? before : null;
    if (previous && previous.rev > message.rev) return;
    // The same once more (I asked again): what is here stays, and so does
    // what is on show.
    if (previous?.rev === message.rev) return;
    this.incoming.set(message.shareId, {
      kind: 'whole',
      rev: message.rev,
      trackKeys: message.tracks,
      fonts: message.fonts,
      tracks: new Map(),
      fontData: new Map(),
      assembler: createChunkAssembler({ maxPending: 32 }),
      payload: null,
    });
    this.emit();
  }

  private onTrackChunk(entry: Extract<Incoming, { kind: 'whole' }>, chunk: PayloadChunk) {
    if (!entry.trackKeys.includes(chunk.key) || entry.tracks.has(chunk.key)) return;
    const whole = entry.assembler.add(chunk);
    if (whole === null) return;
    let value: unknown = null;
    try {
      value = JSON.parse(whole);
    } catch {
      return;
    }
    const track = parseSerializedTrack(value);
    if (!track) return;
    entry.tracks.set(chunk.key, track);
    this.show(entry);
  }

  private async onFontChunk(id: string, entry: Incoming, announced: readonly FontManifestEntry[], chunk: PayloadChunk) {
    const font = announced.find((candidate) => `font:${candidate.sha256}` === chunk.key);
    if (!font || entry.fontData.has(font.sha256)) return;
    const whole = entry.assembler.add(chunk);
    if (whole === null) return;
    const bytes = await verifiedFont(font, whole);
    if (!bytes || this.incoming.get(id) !== entry) return;
    entry.fontData.set(font.sha256, bytes.slice().buffer);
    this.show(entry);
  }

  private show(entry: Incoming) {
    const tracks = entry.kind === 'feed' ? entry.reader.list() : entry.trackKeys.map((key) => entry.tracks.get(key)).filter((track) => track !== undefined);
    const fonts = (entry.kind === 'feed' ? entry.reader.fonts : entry.fonts).filter((font) => entry.fontData.has(font.sha256));
    entry.payload = tracks.length === 0 ? null : { tracks, fonts: fonts.map((font) => ({ name: font.name, data: entry.fontData.get(font.sha256)! })) };
    this.emit();
  }

  dispose() {
    for (const off of this.unlisten) off();
    for (const { timer } of this.asked.values()) clearTimeout(timer);
  }
}

export { SubtitleRelay };
