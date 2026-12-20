/**
 * The page was loaded again: in the middle of a room, a knock or a film. All of
 * them come back by themselves, but none at once. What was there is remembered
 * for this browser tab, so that the start page, the invitation or "this showing
 * has ended" are not put up for a moment in between.
 */
import { useEffect, useRef, useState } from 'react';
import type { RoomStatus } from '@theclearsky/easy-peer-room';
import { tabStorage } from '../room/peerConfig';

/** A room that has not come back by then is not waited for any more. */
const ROOM_MS = 8000;
/** Films are on this device. */
const FILM_MS = 2000;
/** Once I am back, whoever shows the film says so within seconds. */
const SHARE_MS = 15_000;

const KEY = 'watch-together.film-on';

/** The film that was on screen: somebody's, or (without an id) one of mine. */
type LastFilm = { shareId: string | null; title: string };

type Return = {
  /** The room this tab was in or knocking at, until it has come back. */
  room: { code: string; inside: boolean } | null;
  /** What is on screen is not what was there: better nothing for a moment. */
  settling: boolean;
  /** The film somebody was showing me, until it is on again. */
  finding: string | null;
  /** It has been found, and opens now. */
  opens: string | null;
};

function readRoom(): Return['room'] {
  const stored = tabStorage.load();
  return stored && { code: stored.code, inside: Boolean(stored.envelope) };
}
function readFilm(): LastFilm | null {
  try {
    const film: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    if (typeof film !== 'object' || film === null) return null;
    const { shareId, title } = film as Partial<LastFilm>;
    return typeof title === 'string' ? { title, shareId: typeof shareId === 'string' ? shareId : null } : null;
  } catch {
    return null;
  }
}
function keepFilm(shareId: string | null, title: string | null) {
  try {
    if (title === null) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify({ shareId, title } satisfies LastFilm));
  } catch {
    // Only the page's first moment is different.
  }
}

/** False once `ms` have gone by since `from` became true, or since the page was loaded. */
function useWithin(ms: number, from = true): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!from) return;
    const timer = window.setTimeout(() => setOver(true), ms);
    return () => window.clearTimeout(timer);
  }, [from, ms]);
  return !over;
}

type ReturnInput = {
  status: RoomStatus['kind'];
  /** The films of last time are known again. */
  booted: boolean;
  /** The film on screen; its title is null on a page without one. */
  film: { shareId: string | null; title: string | null };
  /** What is being shown in the room. */
  shares: readonly { shareId: string; ended: boolean }[];
  onOpen(shareId: string): void;
};

function useReturn({ status, booted, film, shares, onOpen }: ReturnInput): Return {
  const [last] = useState(() => ({ room: readRoom(), film: readFilm() }));
  const [came, setCame] = useState(false);
  useEffect(() => {
    if (status !== 'idle') setCame(true);
    if (status === 'kicked') tabStorage.save(null); // or a reload would show the room once more, until it says no
  }, [status]);

  const roomWait = useWithin(ROOM_MS);
  const filmWait = useWithin(FILM_MS);
  const shareWait = useWithin(SHARE_MS, came);
  const room = last.room && !came && status === 'idle' && roomWait ? last.room : null;

  // Their film comes back with the first word from whoever shows it, unless I
  // have opened something else by then, or am in another room.
  const { shareId, title } = film;
  const [found, setFound] = useState(false);
  const theirs = last.room?.inside && last.film?.shareId ? last.film : null;
  const waited = theirs !== null && !found && title === null && shareWait && (room !== null || status === 'in-room');
  const back = waited && booted && shares.some((share) => share.shareId === theirs.shareId && !share.ended) ? theirs.shareId : null;
  const open = useRef(onOpen);
  open.current = onOpen;
  useEffect(() => {
    if (back !== null) open.current(back);
  }, [back]);
  useEffect(() => {
    if (booted && title !== null) setFound(true);
  }, [booted, title]);

  useEffect(() => {
    if (booted && !waited) keepFilm(shareId, title);
  }, [booted, waited, shareId, title]);

  return {
    room,
    settling: (last.film !== null && !booted && filmWait) || room?.inside === true,
    finding: waited ? theirs.title : null,
    opens: back,
  };
}

export { useReturn };
