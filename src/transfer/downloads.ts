/**
 * "Save a copy" of someone's shared video: ask them, and it is sent.
 *
 *   viewer ── download request ──► sharer: "Asha wants a copy (1.4 GB) [Send]"
 *          ◄── answer {name, size} ──
 *   both open a NEGOTIATED data channel with the agreed id on their existing
 *   RTCPeerConnection (it cannot clobber Trystero's own channel),
 *   then fileTransfer.ts moves the bytes, verified block by block.
 *
 * The copy goes into the viewer's LIBRARY: the linked folder (upgraded to
 * read & write on first use) or, without a folder, the in-browser
 * library (OPFS-backed for videos). It is written as `<name>.part` (hidden by
 * the app's policy) and renamed when complete, so a half-finished copy never
 * looks like a video. A copy that stops half-way is thrown away: asking again
 * starts from the beginning.
 *
 * An ask stands for COPY_WAIT_MS on both sides. The viewer's page then takes it
 * back; the sharer's page says no to a page that would otherwise wait for ever.
 */
import { z } from 'zod';
import type { FileLibrary, Workspace } from '@theclearsky/easy-folder-management-ui';
import type { MediaRoom as TrysteroRoom, RoomSession, TransportRoom } from '@theclearsky/easy-peer-room';
import type { ShareController } from '../share/shareController';
import type { ByteSink, ChannelLike } from './fileTransfer';
import { receiveFile, sendFile } from './fileTransfer';

type TransferView = {
  id: string;
  direction: 'in' | 'out';
  shareId: string;
  /** The member on the other side. */
  peer: string;
  peerName: string;
  name: string;
  size: number;
  done: number;
  /** Bytes per second, smoothed. */
  rate: number;
  /** When it was asked for (while asking), and when it last changed status. */
  since: number;
  status: 'asking' | 'transferring' | 'saving' | 'done' | 'failed' | 'declined' | 'unanswered' | 'cancelled';
  /** Cancelled: was it the other side? */
  byThem: boolean;
  error: string | null;
  /** The saved copy's library id (incoming, done). */
  fileId: string | null;
};

const messageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('request'), id: z.string().max(24), shareId: z.string().max(24), channelId: z.number().int().min(1000).max(65000) }),
  z.object({ t: z.literal('answer'), id: z.string().max(24), accept: z.boolean(), name: z.string().max(300).optional(), size: z.number().nonnegative().optional() }),
  z.object({ t: z.literal('cancel'), id: z.string().max(24) }),
]);

/** An ask for a copy with no answer for this long is over. */
const COPY_WAIT_MS = 60_000;

const PROGRESS_MS = 400;

/** While the same viewer also watches the stream, leave room for the video. */
const SHARED_LINK_LIMIT = 6 * 1024 * 1024;

/**
 * The ids our channels use. Older Chromium (Chrome 147, for one) takes ids only
 * up to 1023, and a page of an earlier version of this app only from 1000 to
 * 65000: so 1000 to 1023, and higher ones only while all of those are in use.
 */
const LOW_IDS = { from: 1000, count: 24 };
const HIGH_IDS = { from: 1024, count: 63_000 };

function newId(): string {
  return Math.random().toString(36).slice(2, 12);
}

function openChannel(media: TrysteroRoom | null, peerId: string, channelId: number): RTCDataChannel | null {
  const connection = media?.getPeers()[peerId];
  if (!connection) return null;
  try {
    return connection.createDataChannel(`wt-file-${channelId}`, { negotiated: true, id: channelId, ordered: true });
  } catch {
    return null; // closed just now
  }
}

/** A ByteSink that feeds a ReadableStream (the library writes from it). */
function pipeSink(): { sink: ByteSink; readable: ReadableStream<Uint8Array> } {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  return {
    readable,
    sink: { write: (chunk) => writer.write(chunk), close: () => writer.close(), abort: (reason) => writer.abort(reason) },
  };
}

/** `writing`: what the library said, when it was the one that gave up. */
function whyFailed(error: unknown, writing?: unknown): string {
  if ([error, writing].some((one) => one instanceof Error && one.name === 'QuotaExceededError')) return 'There is not enough space for it here.';
  return error instanceof Error ? error.message : String(error);
}

class Downloads {
  private transport: TransportRoom | null = null;
  private readonly transfers = new Map<string, TransferView & { channel?: RTCDataChannel; abort?: AbortController; peerId?: string; channelId?: number }>();
  private readonly listeners = new Set<() => void>();
  private snapshot: readonly TransferView[] = [];
  private readonly unlisten: () => void;
  private readonly unwatch: () => void;
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Where the search for the next channel id starts: an id just used is tried last. */
  private nextChannel = 0;
  /**
   * Channels of asks that came to nothing, by connection, for a later ask.
   * Not closed: Chromium 147 never gives back the id of a channel that only
   * one side had opened.
   */
  private readonly spare = new WeakMap<object, Map<number, RTCDataChannel>>();

  constructor(
    private readonly session: RoomSession,
    private readonly shares: ShareController,
    private readonly library: FileLibrary,
    private readonly workspace: Workspace<unknown, never> | { setFolderAccess(access: 'read' | 'readwrite'): Promise<boolean> },
    /** Tests shorten this. */
    private readonly waitMs = COPY_WAIT_MS,
  ) {
    this.unlisten = session.listen({
      transport: (room) => {
        this.transport = room;
        if (room) room.on('download', (data, peerId) => this.onMessage(data, peerId));
        else {
          // Out of the room: asks are over, and a copy on its way stops as it
          // does whenever its connection closes.
          for (const transfer of [...this.transfers.values()]) {
            transfer.channel?.close();
            if (transfer.status === 'asking') this.forget(transfer.id);
          }
        }
      },
      // An ask is bound to the connection it was made on. (A copy on its way
      // notices by itself: its channel closes.)
      peerGone: (peerId) => {
        for (const transfer of [...this.transfers.values()]) {
          if (transfer.peerId !== peerId || transfer.status !== 'asking') continue;
          transfer.channel?.close();
          if (transfer.direction === 'out') this.forget(transfer.id);
          else this.update(transfer.id, { status: 'failed', error: `Lost contact with ${transfer.peerName}.` });
        }
      },
    });
    this.unwatch = shares.subscribe(() => this.checkShares());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;

  private emit() {
    this.snapshot = [...this.transfers.values()].map(({ channel: _c, abort: _a, peerId: _p, channelId: _i, ...view }) => view);
    for (const listener of this.listeners) listener();
  }

  private update(id: string, patch: Partial<TransferView>) {
    const transfer = this.transfers.get(id);
    if (!transfer) return;
    if (patch.status && patch.status !== transfer.status) {
      this.stopWaiting(id);
      transfer.since = Date.now();
    }
    Object.assign(transfer, patch);
    this.emit();
  }

  /** Told a few times a second, not once for every piece. */
  private progressOf(id: string) {
    let last = { at: performance.now(), done: 0 };
    return (done: number) => {
      const now = performance.now();
      if (now - last.at < PROGRESS_MS) return;
      const rate = ((done - last.done) / (now - last.at)) * 1000;
      last = { at: now, done };
      this.update(id, { done, rate });
    };
  }

  private forget(id: string) {
    this.stopWaiting(id);
    if (this.transfers.delete(id)) this.emit();
  }

  private stopWaiting(id: string) {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
  }

  /** Nobody answered in time. */
  private waitForAnswer(id: string) {
    this.timers.set(
      id,
      setTimeout(() => {
        const transfer = this.transfers.get(id);
        if (transfer?.status !== 'asking') return;
        if (transfer.direction === 'out') {
          void this.transport?.send('download', { t: 'answer', id, accept: false }, transfer.peerId);
          this.forget(id);
          return;
        }
        void this.transport?.send('download', { t: 'cancel', id }, transfer.peerId);
        this.keepChannel(transfer);
        this.update(id, { status: 'unanswered' });
      }, this.waitMs),
    );
  }

  /** An ask ends with the showing it was about. (A copy on its way goes on.) */
  private checkShares() {
    for (const transfer of [...this.transfers.values()]) {
      if (transfer.status !== 'asking') continue;
      if (transfer.direction === 'out') {
        if (!this.shares.fileForShare(transfer.shareId)) this.decline(transfer.id);
      } else if (this.shares.view(transfer.shareId)?.ended !== false) {
        this.keepChannel(transfer);
        this.update(transfer.id, { status: 'failed', error: `${transfer.peerName} stopped showing the film.` });
      }
    }
  }

  private get media(): TrysteroRoom | null {
    return (this.transport?.media as TrysteroRoom | null) ?? null;
  }

  dismiss(id: string) {
    const transfer = this.transfers.get(id);
    if (!transfer || transfer.status === 'transferring' || transfer.status === 'saving' || transfer.status === 'asking') return;
    this.forget(id);
  }

  // ── viewer ──────────────────────────────────────────────────────────────

  /** Can the library take a copy right now (writable, or upgradable)? */
  canSave(): boolean {
    const kind = this.library.mode.kind;
    return kind === 'memory' || kind === 'folder';
  }

  /**
   * Ask the sharer for a copy. Call from a click: a read-only linked folder
   * is upgraded to read & write first, and the browser's prompt needs the
   * click.
   */
  async request(shareId: string): Promise<void> {
    const view = this.shares.view(shareId);
    if (!view || view.ended || !this.canSave()) return;
    // One ask at a time; what became of the last one is old news now.
    for (const other of [...this.transfers.values()]) {
      if (other.direction !== 'in' || other.shareId !== shareId) continue;
      if (other.status === 'asking' || other.status === 'transferring' || other.status === 'saving') return;
      this.transfers.delete(other.id);
    }
    const fail = (error: string) => {
      const id = newId();
      this.transfers.set(id, { ...this.blank(id, 'in', shareId, view.sharer, view.sharerName, view.title, view.fingerprint?.size ?? 0, 'failed'), error });
      this.emit();
    };
    if (this.library.mode.kind === 'folder' && !this.library.writable) {
      const ok = await this.workspace.setFolderAccess('readwrite');
      if (!ok || !this.library.writable) return fail('Saving needs permission to write to your linked folder.');
    }
    // The file needs a direct connection; messages through the relays do not.
    const direct = this.media?.getPeers() ?? {};
    const peerId = this.session.routeTo(view.sharer).find((peer) => peer in direct);
    const id = newId();
    const opened = peerId ? this.openFreeChannel(peerId, view.sharer) : null;
    if (!peerId || !opened) return fail(`A copy needs a direct connection to ${view.sharerName}, and there is none right now.`);
    this.transfers.set(id, {
      ...this.blank(id, 'in', shareId, view.sharer, view.sharerName, view.title, view.fingerprint?.size ?? 0, 'asking'),
      ...opened,
      peerId,
    });
    this.waitForAnswer(id);
    this.emit();
    void this.transport?.send('download', { t: 'request', id, shareId, channelId: opened.channelId }, peerId);
  }

  /**
   * A channel for my ask. An id is refused while the connection still uses it.
   * Two people may ask each other at the same moment, so one of them takes even
   * ids and the other odd ones.
   */
  private openFreeChannel(peerId: string, member: string): { channel: RTCDataChannel; channelId: number } | null {
    const odd = this.session.me < member ? 0 : 1;
    const half = LOW_IDS.count / 2;
    for (let tried = 0; tried < half; tried += 1) {
      const channelId = LOW_IDS.from + 2 * (this.nextChannel++ % half) + odd;
      const channel = this.takeSpare(peerId, channelId) ?? openChannel(this.media, peerId, channelId);
      if (channel) return { channel, channelId };
    }
    const channelId = HIGH_IDS.from + 2 * Math.floor(Math.random() * (HIGH_IDS.count / 2)) + odd;
    const channel = openChannel(this.media, peerId, channelId);
    return channel && { channel, channelId };
  }

  private takeSpare(peerId: string, channelId: number): RTCDataChannel | null {
    const connection = this.media?.getPeers()[peerId];
    const kept = connection && this.spare.get(connection);
    const channel = kept?.get(channelId);
    if (!kept || !channel) return null;
    kept.delete(channelId);
    // Closed: they had said yes just as I took the ask back.
    return channel.readyState === 'open' || channel.readyState === 'connecting' ? channel : null;
  }

  /** My ask came to nothing: its channel is kept for a later one. */
  private keepChannel({ channel, peerId, channelId }: { channel?: RTCDataChannel; peerId?: string; channelId?: number }) {
    if (!channel || !peerId || channelId === undefined) return;
    const connection = this.media?.getPeers()[peerId];
    if (!connection) return channel.close();
    if (!this.spare.has(connection)) this.spare.set(connection, new Map());
    this.spare.get(connection)!.set(channelId, channel);
  }

  private blank(
    id: string,
    direction: 'in' | 'out',
    shareId: string,
    peer: string,
    peerName: string,
    name: string,
    size: number,
    status: TransferView['status'],
  ): TransferView {
    return { id, direction, shareId, peer, peerName, name, size, done: 0, rate: 0, since: Date.now(), status, byThem: false, error: null, fileId: null };
  }

  private async receive(id: string, name: string, size: number) {
    const transfer = this.transfers.get(id);
    if (!transfer?.channel) return;
    const abort = new AbortController();
    transfer.abort = abort;
    this.update(id, { status: 'transferring', name, size });
    const { sink, readable } = pipeSink();
    const parentId = this.library.tree.rootId;
    let partId: string | null = null;
    const saving = this.library.createFile(parentId, `${name}.part`, readable).then((created) => (partId = created));
    let unsaved: unknown = null;
    saving.catch((error: unknown) => (unsaved = error));
    try {
      await receiveFile(transfer.channel as unknown as ChannelLike, sink, {
        size,
        signal: abort.signal,
        onProgress: this.progressOf(id),
      });
      await saving;
      this.update(id, { status: 'saving' });
      // Complete and verified: give it its real name (made unique if taken).
      const finalName = await this.freeName(parentId, name);
      await this.library.rename(partId!, finalName);
      this.update(id, { status: 'done', fileId: partId });
    } catch (error) {
      await saving.catch(() => {});
      if (partId) await this.library.remove([partId]).catch(() => {});
      // Asked last: their word that they stopped it can come after the channel has closed.
      const cancelled = abort.signal.aborted;
      this.update(id, {
        status: cancelled ? 'cancelled' : 'failed',
        error: cancelled ? null : whyFailed(error, unsaved),
      });
    } finally {
      transfer.channel?.close();
    }
  }

  private async freeName(parentId: string, desired: string): Promise<string> {
    const taken = new Set(
      (this.library.tree.children[parentId] ?? []).map((childId) => this.library.tree.nodes[childId]?.name.toLowerCase()),
    );
    if (!taken.has(desired.toLowerCase())) return desired;
    const dot = desired.lastIndexOf('.');
    const stem = dot > 0 ? desired.slice(0, dot) : desired;
    const extension = dot > 0 ? desired.slice(dot) : '';
    for (let counter = 2; ; counter += 1) {
      const candidate = `${stem} (${counter})${extension}`;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
  }

  // ── sharer ──────────────────────────────────────────────────────────────

  accept(id: string) {
    const transfer = this.transfers.get(id);
    if (!transfer || transfer.direction !== 'out' || transfer.status !== 'asking' || !transfer.peerId || !transfer.channelId) return;
    const file = this.shares.fileForShare(transfer.shareId);
    if (!file) {
      this.decline(id);
      return;
    }
    const channel = openChannel(this.media, transfer.peerId, transfer.channelId);
    if (!channel) {
      void this.transport?.send('download', { t: 'answer', id, accept: false }, transfer.peerId);
      this.update(id, { status: 'failed', error: `There is no direct connection to ${transfer.peerName} right now.` });
      return;
    }
    transfer.channel = channel;
    const abort = new AbortController();
    transfer.abort = abort;
    this.update(id, { status: 'transferring', name: file.name, size: file.size });
    void this.transport?.send('download', { t: 'answer', id, accept: true, name: file.name, size: file.size }, transfer.peerId);
    const peerId = transfer.peerId;
    void sendFile(file, channel as unknown as ChannelLike, {
      signal: abort.signal,
      maxBytesPerSecond: () => (this.shares.isStreamingTo(transfer.shareId, peerId) ? SHARED_LINK_LIMIT : null),
      onProgress: this.progressOf(id),
    }).then(
      () => this.update(id, { status: 'done' }),
      (error) =>
        this.update(id, {
          status: abort.signal.aborted ? 'cancelled' : 'failed',
          error: abort.signal.aborted ? null : whyFailed(error),
        }),
    );
  }

  decline(id: string) {
    const transfer = this.transfers.get(id);
    if (!transfer || transfer.direction !== 'out' || !transfer.peerId) return;
    void this.transport?.send('download', { t: 'answer', id, accept: false }, transfer.peerId);
    this.forget(id);
  }

  /** Take back my ask, or stop a copy on its way (either side). */
  cancel(id: string) {
    const transfer = this.transfers.get(id);
    if (!transfer || (transfer.status !== 'asking' && transfer.status !== 'transferring')) return;
    if (transfer.direction === 'out' && transfer.status === 'asking') return this.decline(id);
    void this.transport?.send('download', { t: 'cancel', id }, transfer.peerId);
    if (transfer.status === 'asking') {
      this.keepChannel(transfer);
      return this.forget(id);
    }
    transfer.abort?.abort();
    transfer.channel?.close();
  }

  // ── messages ────────────────────────────────────────────────────────────

  private onMessage(data: unknown, peerId: string) {
    const parsed = messageSchema.safeParse(data);
    if (!parsed.success) return;
    const message = parsed.data;
    if (message.t === 'request') {
      if (this.transfers.has(message.id)) return;
      const file = this.shares.fileForShare(message.shareId);
      const from = this.session.memberOfPeer(peerId);
      if (!file || !from) {
        void this.transport?.send('download', { t: 'answer', id: message.id, accept: false }, peerId);
        return;
      }
      this.transfers.set(message.id, {
        ...this.blank(message.id, 'out', message.shareId, from, this.session.nameOf(from), file.name, file.size, 'asking'),
        peerId,
        channelId: message.channelId,
      });
      this.waitForAnswer(message.id);
      this.emit();
      return;
    }
    const transfer = this.transfers.get(message.id);
    if (!transfer || transfer.peerId !== peerId) return;
    if (message.t === 'answer') {
      // Too late: it was taken back, or its time had run out.
      if (transfer.status !== 'asking' || transfer.direction !== 'in') return;
      if (!message.accept) {
        this.keepChannel(transfer);
        // Past its time it is the other page's clock that said no.
        this.update(message.id, { status: Date.now() - transfer.since >= this.waitMs ? 'unanswered' : 'declined' });
      } else {
        void this.receive(message.id, message.name ?? transfer.name, message.size ?? transfer.size);
      }
    } else {
      if (transfer.direction === 'out' && transfer.status === 'asking') return this.forget(message.id);
      transfer.byThem = true;
      transfer.abort?.abort();
      transfer.channel?.close();
      // Their end of the channel may have closed before this message came; or
      // all of it was sent, but had not arrived.
      if (transfer.status !== 'transferring' && transfer.status !== 'cancelled') this.update(message.id, { status: 'cancelled', error: null });
    }
  }

  dispose() {
    this.unlisten();
    this.unwatch();
    for (const id of [...this.timers.keys()]) this.stopWaiting(id);
  }
}

export { COPY_WAIT_MS, Downloads };
export type { TransferView };
