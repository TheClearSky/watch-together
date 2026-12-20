/**
 * What is said at the door over the relays, beside what the room itself passes
 * on. The room misses three things:
 *
 *  - without a direct connection, a person who knocked and went again
 *    (cancelled, closed the page) says goodbye there, but the room goes on
 *    holding their knock;
 *  - without one, a "no" is sent to everybody, but whoever knocked is not told;
 *  - a knock counts as heard for good, also when everybody who heard it left.
 *
 * Every message is signed by who sent it, and is checked here like the room
 * checks it. Nothing is sent from here.
 */
import { canApprove, openSigned } from '@theclearsky/easy-peer-room';
import type { JoinBus, RoomSnapshot, Signed } from '@theclearsky/easy-peer-room';

type DoorNews = {
  /** Whose last word was goodbye. */
  gone: ReadonlySet<string>;
  /** Who said goodbye and came back, and when: a knock of theirs counts from then. */
  back: ReadonlyMap<string, number>;
  /** Who turned my knock down, and when I heard. */
  refused: { by: string; at: number } | null;
  /** Who has said they are in the room, gone or not. */
  inside: ReadonlySet<string>;
  /** Nobody in the room answers: they crashed, or their phone went to sleep. */
  silent: boolean;
};

/**
 * I say that I am here every eight seconds, and whoever is there answers. So
 * many times in a row without a word from anybody in the room, and nobody is.
 * (The relays send me my own words too: if those stop, it is me who is cut off.)
 */
const UNANSWERED = 4;

const NO_NEWS: DoorNews = { gone: new Set(), back: new Map(), refused: null, inside: new Set(), silent: false };

type BusMessage = Signed<{ room: string; action: string; data: unknown; at: number }>;
type Decision = Signed<{ kind: string; room: string; member: string }>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Listens in on the relays the room is joined through. */
function watchDoor(joinBus: JoinBus, me: string, now: () => number = Date.now) {
  let news = NO_NEWS;
  const listeners = new Set<() => void>();
  const change = (next: DoorNews) => {
    news = next;
    for (const listener of listeners) listener();
  };

  /** When each person was last heard, by their own clock: relays may hand over an older message later. */
  let heardAt = new Map<string, number>();

  /** How often I have spoken since somebody in the room did. */
  let unanswered = 0;
  const answered = () => {
    unanswered = 0;
    if (news.silent) change({ ...news, silent: false });
  };
  const spoke = () => {
    unanswered += 1;
    if (unanswered >= UNANSWERED && !news.silent) change({ ...news, silent: true });
  };

  async function read(plaintext: string, room: string) {
    const message = JSON.parse(plaintext) as BusMessage;
    const { payload, by } = message;
    if (!isObject(payload) || payload.room !== room) return;
    const { action, at, data } = payload;
    if (by === me) return void (action === 'bus-presence' && !(isObject(data) && data.reply) && spoke());
    if (action === 'decision') {
      const decision = isObject(data) ? (data.d as Decision | undefined) : undefined;
      if (!isObject(decision) || !isObject(decision.payload)) return;
      const { kind, member } = decision.payload;
      if (kind !== 'rejected' || member !== me || decision.payload.room !== room) return;
      if (await openSigned('wt-decision', decision)) change({ ...news, refused: { by: decision.by, at: now() } });
      return;
    }
    const leaving = action === 'bus-bye';
    const there = action === 'bus-presence' && isObject(data) && data.inRoom === true;
    const entered = there && !news.inside.has(by);
    if (typeof at !== 'number' || at < (heardAt.get(by) ?? 0)) return;
    if (there) answered();
    if (!entered && leaving === news.gone.has(by)) return void heardAt.set(by, at); // nothing new: not worth the check
    if (!(await openSigned('wt-bus', message))) return;
    heardAt.set(by, at);
    if (entered) change({ ...news, inside: new Set(news.inside).add(by) });
    if (leaving === news.gone.has(by)) return;
    const gone = new Set(news.gone);
    if (leaving) {
      gone.add(by);
      change({ ...news, gone });
    } else {
      gone.delete(by);
      change({ ...news, gone, back: new Map(news.back).set(by, now()) });
    }
  }

  const join: JoinBus = (room, code, handlers) => {
    heardAt = new Map();
    unanswered = 0;
    change(NO_NEWS);
    let queue = Promise.resolve(); // a goodbye and a new knock must not overtake each other
    return joinBus(room, code, {
      ...handlers,
      onMessage(plaintext) {
        handlers.onMessage(plaintext);
        queue = queue.then(() => read(plaintext, room)).catch(() => {}); // not a message of ours
      },
    });
  };

  return {
    join,
    /** Somebody in the room has heard my knock just now, whatever the relays have passed on. */
    answered,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getSnapshot: () => news,
  };
}

/** The room as it stands at the door, once the relays' news is added. */
function withDoorNews(snapshot: RoomSnapshot, { gone, back, refused, inside, silent }: DoorNews): RoomSnapshot {
  const { status, room } = snapshot;
  if (status.kind === 'waiting' && refused && refused.at >= status.since && room && canApprove(room, refused.by)) return { ...snapshot, status: { kind: 'rejected', reason: 'rejected' } };
  if (status.kind === 'waiting' && status.heard > 0 && (silent || (inside.size > 0 && [...inside].every((id) => gone.has(id))))) return { ...snapshot, status: { ...status, heard: 0 } };
  if (!snapshot.requests.some((request) => gone.has(request.memberId) || (back.get(request.memberId) ?? 0) > request.since)) return snapshot;
  return {
    ...snapshot,
    requests: snapshot.requests.filter((request) => !gone.has(request.memberId)).map((request) => ({ ...request, since: Math.max(request.since, back.get(request.memberId) ?? 0) })),
  };
}

export { NO_NEWS, watchDoor, withDoorNews };
export type { DoorNews };
