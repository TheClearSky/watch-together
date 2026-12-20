/**
 * Room chat: plain text, to everyone in the room, never stored anywhere (it
 * lives in each open page). The sender is whoever the connection's handshake
 * proved it to be: a message cannot claim another name.
 *
 * Between the messages stand the room's own lines (`chat/news.ts`). Each page
 * writes them for itself; only messages are ever sent.
 */
import type { RoomSession, TransportRoom } from '@theclearsky/easy-peer-room';
import { isNews, MAX_TEXT, NO_CHAT, saneTime } from '../chat/model';
import type { ChatDesk, ChatLine } from '../chat/model';
import { createNews } from '../chat/news';
import { Outbox } from '../chat/outbox';
import type { ShareController } from '../share/shareController';
import { chatMessageSchema } from '../share/protocol';

const MAX_LINES = 300;

const newId = () => Math.random().toString(36).slice(2, 12);

class RoomChat implements ChatDesk {
  private lines: ChatLine[] = [];
  private transport: TransportRoom | null = null;
  private unread = 0;
  private seen = false;
  private room: string | null = null;
  private earlierGone = false;
  private readonly news = createNews();
  private readonly outbox: Outbox;
  private readonly listeners = new Set<() => void>();
  private snapshot = NO_CHAT;
  draft = '';

  constructor(
    private readonly session: RoomSession,
    /** Who has the remote of what is being shown. */
    private readonly shares?: Pick<ShareController, 'subscribe' | 'getSnapshot'>,
  ) {
    this.outbox = new Outbox(
      {
        members: () => this.others(),
        here: () => this.others().filter((id) => session.getSnapshot().online.has(id)),
        reach: (id) => (session.isDirect(id) ? 'direct' : session.routeTo(id).length > 0 ? 'relay' : null),
        send: async (message, to) => {
          if (!this.transport) throw new Error('not connected');
          await this.transport.send('chat', message, to === undefined ? undefined : session.routeTo(to));
        },
      },
      (id, out) => {
        this.lines = this.lines.map((line) => (!isNews(line) && line.mine && line.id === id ? { ...line, unsent: !out } : line));
        this.emit();
      },
    );
    session.listen({
      transport: (room) => this.attach(room),
      peerActive: (_peerId, memberId) => this.outbox.reached(memberId),
    });
    session.subscribe(() => this.follow());
    shares?.subscribe(() => this.follow());
    this.follow();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;

  private emit() {
    this.snapshot = { lines: this.lines, unread: this.unread, connected: this.transport !== null, earlierGone: this.earlierGone };
    for (const listener of this.listeners) listener();
  }

  private others(): string[] {
    const { room, me } = this.session.getSnapshot();
    return Object.keys(room?.members ?? {}).filter((id) => id !== me.memberId);
  }

  /** The room went up, down, or moved to other connections (then nothing said is lost). */
  private attach(room: TransportRoom | null) {
    this.transport = room;
    if (room) {
      room.on('chat', (data, peerId) => this.receive(data, peerId));
      this.follow();
    } else {
      this.lines = [];
      this.unread = 0;
      this.draft = '';
      this.room = null;
      this.news.forget();
      this.outbox.clear();
    }
    this.emit();
  }

  /** Looks at the room again, and writes down what is new in it. */
  private follow() {
    const { status, room, code, requests, me } = this.session.getSnapshot();
    if (status.kind !== 'in-room' || !room || !code) return;
    if (this.room !== code) {
      this.room = code;
      // A room nothing has happened in yet was opened by this very page.
      const earlier = room.version > 0 || room.epoch > 1;
      if (earlier !== this.earlierGone) {
        this.earlierGone = earlier;
        this.emit();
      }
    }
    if (!this.transport) return;
    const { shares, mine } = this.shares?.getSnapshot() ?? { shares: [], mine: [] };
    const news = this.news.read({
      code,
      owner: room.owner,
      members: room.members,
      atDoor: requests,
      remotes: [
        ...shares.map(({ shareId, sharer, controller }) => ({ shareId, sharer, holder: controller })),
        ...mine.map(({ shareId, controller }) => ({ shareId, sharer: me.memberId, holder: controller })),
      ],
    });
    if (news.length > 0) this.add(...news.map((item) => ({ id: newId(), news: item })));
  }

  private add(...lines: ChatLine[]) {
    const all = [...this.lines, ...lines];
    if (all.length > MAX_LINES) this.earlierGone = true;
    this.lines = all.slice(-MAX_LINES);
    this.emit();
  }

  private has(id: string, from: string): boolean {
    return this.lines.some((line) => !isNews(line) && line.id === id && line.from === from);
  }

  private receive(data: unknown, peerId: string) {
    const parsed = chatMessageSchema.safeParse(data);
    const from = this.session.memberOfPeer(peerId);
    if (!parsed.success || !from || this.has(parsed.data.id, from)) return;
    const { id, text, at } = parsed.data;
    if (!this.seen) this.unread += 1;
    this.add({ id, from, name: this.session.nameOf(from), text, at: saneTime(at, Date.now()), mine: false });
  }

  /** False when not connected at all (the caller keeps the text). */
  send(text: string): boolean {
    const clean = text.trim().slice(0, MAX_TEXT).trim();
    if (!clean) return true;
    if (!this.transport) return false;
    const message = { id: newId(), text: clean, at: Date.now() };
    const { me } = this.session.getSnapshot();
    const unsent = !this.outbox.post(message);
    this.add({ ...message, from: me.memberId, name: me.name, mine: true, ...(unsent ? { unsent } : {}) });
    return true;
  }

  look(seen: boolean) {
    this.seen = seen;
    if (!seen || this.unread === 0) return;
    this.unread = 0;
    this.emit();
  }
}

export { RoomChat };
