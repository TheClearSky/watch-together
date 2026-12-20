import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { canApprove, isMember } from '@theclearsky/easy-peer-room';
import { ASK_WORDS, knock, namesAre } from './kinds';
import type { Ask, Desk } from './model';
import { EMPTY_DESK, markAnswered, nextExpiry, putAside, splitDesk, syncDesk } from './model';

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
  /** Someone else said yes ("Meera is in"). */
  onSettled(text: string): void;
};

/** The requests waiting for me. Whoever may not decide has none. */
function useRequests({ session, snapshot, onSettled }: RequestsInput): RequestDesk {
  const room = snapshot?.status.kind === 'in-room' ? snapshot.room : null;
  const mayDecide = room !== null && canApprove(room, snapshot!.me.memberId);
  const knocks = snapshot?.requests;
  const asks = useMemo(() => (mayDecide && knocks ? knocks.map(knock) : []), [mayDecide, knocks]);

  const [desk, setDesk] = useState<Desk>(EMPTY_DESK);
  const latest = useRef(desk);
  const change = useCallback((next: Desk) => {
    latest.current = next;
    setDesk(next);
  }, []);
  const [spoken, setSpoken] = useState('');

  useEffect(() => {
    if (!room) return change(EMPTY_DESK);
    const { desk: next, arrived, settled } = syncDesk(latest.current, asks, (ask) => isMember(room, ask.from), Date.now());
    change(next);
    if (arrived.length > 0) setSpoken(ASK_WORDS[arrived[0].kind].arrived(namesAre(arrived.map((ask) => ask.name))));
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

  const { shown, waiting } = splitDesk(desk, Date.now());
  return {
    all: desk.open,
    shown,
    waiting,
    answer: (ask, yes) => {
      change(markAnswered(latest.current, ask));
      void (yes ? session?.approve(ask.from) : session?.reject(ask.from));
    },
    later: (ask) => change(putAside(latest.current, ask)),
    spoken,
  };
}

export { useRequests };
export type { RequestDesk };
