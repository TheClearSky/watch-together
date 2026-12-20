import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { canApprove, isMember } from '@theclearsky/easy-peer-room';
import { ASK_WORDS, knock } from './kinds';
import type { Ask, AskKind, Desk } from './model';
import { EMPTY_DESK, markAnswered, nextExpiry, putAside, splitDesk, stands, syncDesk } from './model';

/** The spoken line is taken away again, so the same words can be said twice. */
const SPOKEN_MS = 5_000;

type RequestDesk = {
  /** Everyone still waiting, the oldest first. */
  all: readonly Ask[];
  /** Asking now. */
  shown: readonly Ask[];
  /** Put aside, or past their time. */
  waiting: readonly Ask[];
  answer(ask: Ask, yes: boolean): void;
  later(ask: Ask): void;
  /** For screen readers: who has just come. */
  spoken: string;
};

type RequestsInput = {
  session: RoomSession | null;
  snapshot: RoomSnapshot | null;
  /** What is asked of me besides the door (the remote, a copy), and how I answer that. */
  others: readonly Ask[];
  onAnswer(ask: Ask, yes: boolean): void;
  /** Someone else said yes ("Meera is in"). */
  onSettled(text: string): void;
};

/** One sentence for each kind that came. */
function arrivals(asks: readonly Ask[]): string {
  const kinds = [...new Set<AskKind>(asks.map((ask) => ask.kind))];
  return kinds.map((kind) => ASK_WORDS[kind].arrived(asks.filter((ask) => ask.kind === kind).map((ask) => ask.name))).join('. ');
}

/** The requests waiting for me. Whoever may not let people in hears of no knock. */
function useRequests({ session, snapshot, others, onAnswer, onSettled }: RequestsInput): RequestDesk {
  const room = snapshot?.status.kind === 'in-room' ? snapshot.room : null;
  const mayDecide = room !== null && canApprove(room, snapshot!.me.memberId);
  const knocks = snapshot?.requests;
  const asks = useMemo(() => [...(mayDecide && knocks ? knocks.map(knock) : []), ...others], [mayDecide, knocks, others]);

  const [desk, setDesk] = useState<Desk>(EMPTY_DESK);
  const latest = useRef(desk);
  const change = useCallback((next: Desk) => {
    latest.current = next;
    setDesk(next);
  }, []);
  const [spoken, setSpoken] = useState('');

  useEffect(() => {
    if (!room) return change(EMPTY_DESK);
    const { desk: next, arrived, settled } = syncDesk(latest.current, asks, (ask) => ask.kind === 'door' && isMember(room, ask.from), Date.now());
    change(next);
    if (arrived.length > 0) setSpoken(arrivals(arrived));
    for (const ask of settled) onSettled(ASK_WORDS[ask.kind].settled(ask.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the room's news runs this
  }, [room, asks, change]);

  useEffect(() => {
    if (!spoken) return;
    const timer = window.setTimeout(() => setSpoken(''), SPOKEN_MS);
    return () => window.clearTimeout(timer);
  }, [spoken]);

  // Look again when the next one runs out.
  const [looked, look] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    const wait = nextExpiry(desk, Date.now());
    if (wait === null) return;
    const timer = window.setTimeout(look, wait + 20);
    return () => window.clearTimeout(timer);
  }, [desk, looked]);

  const now = Date.now();
  const { shown, waiting } = splitDesk(desk, now);
  return {
    all: desk.open.filter((ask) => stands(ask, now)),
    shown,
    waiting,
    answer: (ask, yes) => {
      change(markAnswered(latest.current, ask));
      if (ask.kind !== 'door') onAnswer(ask, yes);
      else void (yes ? session?.approve(ask.from) : session?.reject(ask.from));
    },
    later: (ask) => change(putAside(latest.current, ask)),
    spoken,
  };
}

export { useRequests };
export type { RequestDesk };
