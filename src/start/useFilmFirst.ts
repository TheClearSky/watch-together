import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { RoomSession } from '@theclearsky/easy-peer-room';
import type { PlayerSource } from '../app/usePlayerSources';
import { canCapture } from '../share/shareController';
import { prefersReducedMotion } from '../ui/motion';
import { resumePosition } from '../storage';
import { seenFilmBox } from './filmBox';
import type { Size } from './filmBox';
import { checkFilm } from './filmCheck';
import type { CheckedFilm } from './filmCheck';
import { createFilmFirst, isUnderWay } from './filmFirst';
import type { FilmFailure, FilmOrigin, PickedFilm } from './filmFirst';
import type { RoomWeave } from './stage3d/roomWeave';

/** A picked film as the app knows it: also where its position is remembered. */
type AppFilm = PickedFilm & {
  resumeKey: string;
  /** Picked together with it: opened behind it. */
  behind?: readonly string[];
};

type FilmFirstInput = {
  session(): Promise<RoomSession>;
  /** Creates the room, under the name and code on the start card. */
  createRoom(): Promise<void>;
  openFilm(film: AppFilm): Promise<void>;
  /** The film on screen, if its player is up. */
  activeSource: PlayerSource | null;
  elementOf(tabId: string): HTMLVideoElement | null;
  /** Shows it to the room; null when I may not. */
  share(source: PlayerSource): string | null;
  /** On the start page (or on a page without a film). */
  onFilm: boolean;
  inRoom: boolean;
  /** The heights of what covers the film's foot once the room is open. */
  paper: { strip: number; band: number; bar: number };
};

/** The film's player is there within this, or something is wrong. */
const PLAYER_WAIT_MS = 15_000;
/** The start page waits this long for its thread once the room is open; then the room is shown without it. */
const WEAVE_WAIT_MS = 2000;
/** Longer than the whole weave: whatever happens to it, the room is shown. */
const WEAVE_MOST_MS = 6000;

/** Into the file dialog, so that it opens first. */
const WARM_AFTER_MS = 400;
let warm = false;
/**
 * What takes a browser long the first time, done while the file dialog is
 * open: its first peer connection (it can hold the page for seconds; this one
 * has no servers and no peer, and is closed at once, so nothing is contacted)
 * and the weave's drawing programs.
 */
function warmUp(paper: FilmFirstInput['paper']) {
  if (warm) return;
  warm = true;
  window.setTimeout(() => {
    try {
      new RTCPeerConnection().close();
    } catch {
      // No WebRTC here: opening the room says so.
    }
    const blank = document.createElement('canvas');
    void weave(blank, { width: blank.width, height: blank.height }, paper, { room() {}, end() {} })
      .then((made) => made?.dispose())
      .catch(() => {}); // it says so when it matters
  }, WARM_AFTER_MS);
}

const pause = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms));

/** Opens my room; resolves once I am in it. The library reports failures in its status, not by throwing. */
async function enterRoom(session: RoomSession, create: () => Promise<void>): Promise<'made' | 'already'> {
  if (session.getSnapshot().status.kind === 'in-room') return 'already';
  await new Promise<void>((resolve, reject) => {
    const look = () => {
      const { status } = session.getSnapshot();
      if (status.kind === 'in-room') resolve();
      else if (status.kind === 'error') reject(new Error(status.message));
      else return;
      stop();
    };
    const stop = session.subscribe(look);
    create().then(
      () => {
        look();
        reject(new Error('it closed again')); // (no effect once I am in)
      },
      (error: unknown) => {
        stop();
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  }).catch(async (error: unknown) => {
    // Back to the start card, where the reason and the film are.
    await session.leave().catch(() => {});
    throw error;
  });
  return 'made';
}

type WeaveEvents = { room(): void; end(): void };

/** The start card's thread, ready to be woven into this picture. Null where it has no place: the card is not in sight, or nothing should move. */
async function weave(picture: HTMLCanvasElement, size: Size, paper: FilmFirstInput['paper'], on: WeaveEvents): Promise<RoomWeave | null> {
  const page = document.querySelector<HTMLElement>('.st-page');
  const layer = page?.closest<HTMLElement>('.wt-stage');
  const card = page?.querySelector('.st-ticket > .wt-paper')?.getBoundingClientRect();
  if (!page || !layer || !card || card.bottom < 120 || document.hidden || prefersReducedMotion()) return null;
  const { prepareRoomWeave } = await import('./stage3d/roomWeave');
  const { frame, share } = seenFilmBox({ width: layer.clientWidth, height: layer.clientHeight }, paper, size);
  // Only the part that will be seen, so the cloth lies exactly on the film.
  const seen = document.createElement('canvas');
  seen.width = picture.width;
  seen.height = Math.round(picture.height * share);
  if (seen.height === 0 || !page.isConnected) return null;
  seen.getContext('2d')?.drawImage(picture, 0, 0);
  const origin = layer.getBoundingClientRect();
  return prepareRoomWeave({
    layer,
    page,
    frame: { ...frame, x: frame.x + origin.left, y: frame.y + origin.top },
    film: seen,
    filmSize: { width: seen.width, height: seen.height },
    still: false,
    onRoom: on.room,
    onEnd: on.end,
  });
}

/** The same for a checked film, which it takes over and closes. Never throws: the room is then shown without it. */
async function weaveFor(film: AppFilm, checked: CheckedFilm, paper: FilmFirstInput['paper'], on: WeaveEvents): Promise<RoomWeave | null> {
  try {
    const picture = prefersReducedMotion() ? null : await checked.picture(resumePosition(film.resumeKey) ?? 0);
    return picture && (await weave(picture, checked.size, paper, on));
  } catch (error) {
    console.warn('[start] the room opens without its weave:', error);
    return null;
  } finally {
    checked.dispose();
  }
}

/** Film first: the sequencer on the app's own parts, and the start page kept over the room while its thread is woven. */
function useFilmFirst(input: FilmFirstInput) {
  const latest = useRef(input);
  latest.current = input;
  const woven = useRef<{ film: PickedFilm; ready: Promise<RoomWeave | null> } | null>(null);
  const running = useRef<RoomWeave | null>(null);
  // The start page has let go of the screen for this film.
  const [revealed, setRevealed] = useState<PickedFilm | null>(null);

  const [machine] = useState(() =>
    createFilmFirst({
      async check(film, origin: FilmOrigin): Promise<FilmFailure | null> {
        const checked = await checkFilm(await film.read());
        if ('kind' in checked) return checked;
        if (origin !== 'start') checked.dispose();
        else
          woven.current = {
            film,
            ready: weaveFor(film as AppFilm, checked, latest.current.paper, {
              room: () => setRevealed(film),
              end: () => {
                running.current?.dispose();
                running.current = null;
              },
            }),
          };
        return null;
      },
      openRoom: async () => enterRoom(await latest.current.session(), () => latest.current.createRoom()),
      closeRoom: () => void latest.current.session().then((session) => session.leave()),
      openFilm: (film) => latest.current.openFilm(film as AppFilm),
      async share(film) {
        const end = Date.now() + PLAYER_WAIT_MS;
        for (;;) {
          const { activeSource, elementOf, share } = latest.current;
          const element = elementOf(film.tabId);
          if (activeSource?.tabId === film.tabId && element) return share(activeSource) ? { streams: canCapture(element) } : { kind: 'not-allowed' };
          if (Date.now() > end) return { kind: 'not-shown' };
          await pause(40);
        }
      },
    }),
  );
  const state = useSyncExternalStore(machine.subscribe, machine.getState);
  const film = state.step === 'idle' ? null : state.film;
  const fromStart = state.step !== 'idle' && state.origin === 'start';
  const { inRoom, onFilm } = input;

  // ── the start page over the room ──────────────────────────────────────
  // The room is open and works underneath; only the view of it waits. A
  // failure takes the page down at once: nothing may lie over its words.
  const wanted = inRoom && fromStart && (isUnderWay(state) || state.step === 'shown');
  const covered = wanted && (revealed !== film || (state.step !== 'shown' && !onFilm));
  useEffect(() => {
    if (!wanted || !film) return;
    const coming = woven.current?.film === film ? woven.current.ready : null;
    let over = false;
    let latestEnd = 0;
    void Promise.race([coming, pause(WEAVE_WAIT_MS)]).then((ready) => {
      if (over || !ready) {
        // Too late, or gone elsewhere meanwhile.
        void coming?.then((late) => late?.dispose());
        if (!over) setRevealed(film);
        return;
      }
      running.current = ready;
      latestEnd = window.setTimeout(() => setRevealed(film), WEAVE_MOST_MS);
      ready.start();
    });
    // Nobody has to wait for it: a press or a key goes to the room. (Once it
    // is drawn it listens itself.)
    const now = () => {
      if (running.current) return;
      over = true;
      setRevealed(film);
    };
    window.addEventListener('pointerdown', now);
    window.addEventListener('keydown', now);
    return () => {
      over = true;
      window.removeEventListener('pointerdown', now);
      window.removeEventListener('keydown', now);
      window.clearTimeout(latestEnd);
      running.current?.dispose();
      running.current = null;
    };
  }, [wanted, film]);

  // ── going elsewhere ───────────────────────────────────────────────────
  // A film opened from the library while this one is still looked at, or the
  // room left again: what was asked for last counts.
  const wasInRoom = useRef(inRoom);
  useEffect(() => {
    const left = wasInRoom.current && !inRoom;
    wasInRoom.current = inRoom;
    const { step } = machine.getState();
    if (left && (step === 'sharing' || step === 'shown')) machine.cancel();
  }, [inRoom, machine]);
  useEffect(() => {
    const now = machine.getState();
    if (onFilm && (now.step === 'checking' || (now.step === 'failed' && now.origin !== 'film'))) machine.cancel();
  }, [onFilm, machine]);

  const pick: typeof machine.pick = (origin, choose) => {
    if (origin === 'start') warmUp(latest.current.paper);
    return machine.pick(origin, choose);
  };

  return { state, covered, pick, show: machine.show, retry: machine.retry, cancel: machine.cancel };
}

type FilmFirstHandle = ReturnType<typeof useFilmFirst>;

export { useFilmFirst };
export type { AppFilm, FilmFirstHandle };
