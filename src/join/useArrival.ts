import { useEffect, useRef, useState } from 'react';
import type { RoomStatus } from '@theclearsky/easy-peer-room';

/** With nothing to open, the slip waits this long for news of a film. */
const NEWS_MS = 2500;
const SLIP_MS = 6000;
/** Then its words stand in the band's small line for as long as this. */
const FOLDED_MS = 12_000;

/** The room whose film has been opened for me already, or where I opened something myself: kept over a reload. */
const KEY = 'watch-together.settled-in';
const settledIn = () => {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const settle = (code: string | null) => {
  try {
    if (code === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, code);
  } catch {
    // Not kept: after a reload the film may open once more.
  }
};

type Offer = { shareId: string; ended: boolean; lost: boolean };
type ArrivalFacts = {
  inRoom: boolean;
  owner: boolean;
  /** The film has been opened, or I chose something else. */
  settled: boolean;
  /** Nothing is on my screen but the empty stage, and nothing of mine is on its way to it. */
  atRest: boolean;
  shares: readonly Offer[];
};

/** What to do with the room's film: it opens by itself once, and only for somebody who has done nothing yet. */
function arrivalStep({ inRoom, owner, settled, atRest, shares }: ArrivalFacts): { open: string } | 'settle' | null {
  if (!inRoom || owner || settled) return null;
  if (!atRest) return 'settle';
  const film = shares.find((share) => !share.ended && !share.lost);
  return film ? { open: film.shareId } : null;
}

type ArrivalInput = Omit<ArrivalFacts, 'inRoom' | 'settled'> & {
  status: RoomStatus['kind'];
  code: string | null;
  /** Their film is on my screen. */
  watching: boolean;
  onOpen(shareId: string): void;
  /** The slip is out: the band it lies on should be up for this long. */
  onSlip(ms: number): void;
};

/** Just let in: the room's film opens, and a slip says what I came into. */
function useArrival({ status, code, owner, atRest, shares, watching, onOpen, onSlip }: ArrivalInput) {
  const [slip, setSlip] = useState<'coming' | 'out' | 'folded' | null>(null);
  const before = useRef(status);
  useEffect(() => {
    const from = before.current;
    before.current = status;
    if (status === 'waiting') settle(null);
    if (status !== 'in-room') setSlip(null);
    else if (from === 'waiting' && !owner) setSlip('coming');
  }, [status, owner]);

  const act = useRef({ onOpen, onSlip });
  act.current = { onOpen, onSlip };
  const step = arrivalStep({ inRoom: status === 'in-room', owner, settled: false, atRest, shares });
  const film = step !== null && step !== 'settle' ? step.open : null;
  const settling = step !== null;
  const [opened, setOpened] = useState<string | null>(null);
  useEffect(() => {
    if (!settling || code === null || settledIn() === code) return;
    settle(code);
    if (film === null) return;
    setOpened(film);
    act.current.onOpen(film);
  }, [settling, film, code]);

  useEffect(() => {
    if (slip === null) return;
    if (slip === 'coming' && watching) return setSlip('out');
    if (slip === 'out') act.current.onSlip(SLIP_MS);
    const [ms, next] = ({ coming: [NEWS_MS, 'out'], out: [SLIP_MS, 'folded'], folded: [FOLDED_MS, null] } as const)[slip];
    const timer = window.setTimeout(() => setSlip(next), ms);
    return () => window.clearTimeout(timer);
  }, [slip, slip === 'coming' && watching]); // eslint-disable-line react-hooks/exhaustive-deps -- watching matters only until the slip is out

  return {
    slip,
    /** The film that opens, or has opened, by itself: nobody needs telling that it is on. */
    opens: opened ?? (film !== null && settledIn() !== code ? film : null),
  };
}

export { arrivalStep, useArrival };
