/**
 * From a picked film to a room that shows it, in the order that keeps every
 * step honest: can this browser play it, then the room, then the film on
 * screen and shown to the room (paused), then the invitation.
 *
 * `filmFirstStep` is the whole rule, as a pure function. `createFilmFirst`
 * runs it: it calls the ports in turn and ignores whatever an older film
 * still answers. The film itself is never dropped by a failure: every failed
 * state still carries it.
 */

/** A film that was picked, dropped or chosen from the recent ones. */
type PickedFilm = {
  /** The tab it opens in. */
  tabId: string;
  /** Its file name. */
  name: string;
  read(): Promise<File>;
};

/** Where it was picked: the start page, an open room with no film on, or the film that is already playing. */
type FilmOrigin = 'start' | 'room' | 'film';

type FilmFailure =
  /** The browser has no decoder for it, or only for its sound. */
  | { kind: 'unplayable'; soundOnly: boolean }
  /** The file could not be read (moved, or access taken back). */
  | { kind: 'unreadable'; message: string }
  | { kind: 'room'; message: string }
  /** In someone's room, and not allowed to show films there. */
  | { kind: 'not-allowed' }
  /** The film is open but never came on screen. */
  | { kind: 'not-shown' };

type FilmFirstState =
  | { step: 'idle' }
  | { step: 'checking' | 'opening' | 'sharing'; film: PickedFilm; origin: FilmOrigin; slow: boolean }
  /** `streams` false: this browser cannot stream it, friends need their own copy. */
  | { step: 'shown'; film: PickedFilm; origin: FilmOrigin; streams: boolean }
  | { step: 'failed'; film: PickedFilm; origin: FilmOrigin; why: FilmFailure };

type FilmFirstEvent =
  | { type: 'picked'; film: PickedFilm; origin: FilmOrigin }
  | { type: 'playable' }
  | { type: 'room-open' }
  | { type: 'shown'; streams: boolean }
  | { type: 'slow' }
  | { type: 'failed'; why: FilmFailure }
  | { type: 'retry' }
  | { type: 'clear' };

const IDLE: FilmFirstState = { step: 'idle' };

/** A film that is already playing needs no check. */
const firstStep = (origin: FilmOrigin) => (origin === 'film' ? 'opening' : 'checking');

/** The next state; the same object when the event does not belong to the step. */
function filmFirstStep(state: FilmFirstState, event: FilmFirstEvent): FilmFirstState {
  switch (event.type) {
    case 'picked':
      return { step: firstStep(event.origin), film: event.film, origin: event.origin, slow: false };
    case 'playable':
      return state.step === 'checking' ? { ...state, step: 'opening', slow: false } : state;
    case 'room-open':
      return state.step === 'opening' ? { ...state, step: 'sharing', slow: false } : state;
    case 'shown':
      return state.step === 'sharing' ? { step: 'shown', film: state.film, origin: state.origin, streams: event.streams } : state;
    case 'slow':
      return (state.step === 'checking' || state.step === 'opening') && !state.slow ? { ...state, slow: true } : state;
    case 'failed':
      return isUnderWay(state) ? { step: 'failed', film: state.film, origin: state.origin, why: event.why } : state;
    case 'retry':
      return state.step === 'failed' ? { step: firstStep(state.origin), film: state.film, origin: state.origin, slow: false } : state;
    case 'clear':
      return state.step === 'idle' ? state : IDLE;
  }
}

/** It is on its way: nothing has failed and the film is not shown yet. */
function isUnderWay(state: FilmFirstState): state is Extract<FilmFirstState, { slow: boolean }> {
  return state.step === 'checking' || state.step === 'opening' || state.step === 'sharing';
}

type FilmFirstPorts = {
  /** Resolves to null when this browser can play it, else says why not. */
  check(film: PickedFilm, origin: FilmOrigin): Promise<FilmFailure | null>;
  /** Resolves once I am in a room (at once when I already am); rejects with words to show. */
  openRoom(): Promise<'made' | 'already'>;
  /** Undoes a room that was opened for a film nobody wants to show any more. */
  closeRoom(): void;
  /** Opens its tab. */
  openFilm(film: PickedFilm): Promise<void>;
  /** Shows it to the room, paused as it stands. Resolves once its player is there. */
  share(film: PickedFilm): Promise<{ streams: boolean } | FilmFailure>;
};

type FilmFirstTiming = {
  /** A step that takes longer than this says so and offers a way on. */
  slowMs: number;
  /** A second press on the same button within this is the same double click. */
  doubleClickMs: number;
  now(): number;
};

const TIMING: FilmFirstTiming = { slowMs: 6000, doubleClickMs: 700, now: () => Date.now() };

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function createFilmFirst(ports: FilmFirstPorts, timing: Partial<FilmFirstTiming> = {}) {
  const { slowMs, doubleClickMs, now } = { ...TIMING, ...timing };
  let state = IDLE;
  /** Counts the films taken up; whatever an older one still answers is ignored. */
  let run = 0;
  let pickedAt = Number.NEGATIVE_INFINITY;
  const listeners = new Set<() => void>();

  const send = (event: FilmFirstEvent) => {
    const next = filmFirstStep(state, event);
    if (next === state) return;
    state = next;
    for (const listener of [...listeners]) listener();
  };

  /** Waits for one step; a step that drags on is said to. */
  const step = async <T>(mine: number, work: Promise<T>): Promise<T> => {
    const timer = setTimeout(() => {
      if (mine === run) send({ type: 'slow' });
    }, slowMs);
    try {
      return await work;
    } finally {
      clearTimeout(timer);
    }
  };

  const carryOn = async (mine: number, film: PickedFilm, origin: FilmOrigin) => {
    const stale = () => mine !== run;
    const fail = (why: FilmFailure) => {
      if (!stale()) send({ type: 'failed', why });
    };
    if (origin !== 'film') {
      const why = await step(mine, ports.check(film, origin)).catch((error): FilmFailure => ({ kind: 'unreadable', message: messageOf(error) }));
      if (why) return fail(why);
      if (stale()) return;
      send({ type: 'playable' });
    }
    try {
      await step(mine, ports.openRoom());
    } catch (error) {
      return fail({ kind: 'room', message: messageOf(error) });
    }
    if (stale()) return;
    send({ type: 'room-open' });
    try {
      await ports.openFilm(film);
      if (stale()) return;
      const how = await ports.share(film);
      if ('kind' in how) return fail(how);
      if (!stale()) send({ type: 'shown', streams: how.streams });
    } catch (error) {
      fail({ kind: 'unreadable', message: messageOf(error) });
    }
  };

  const take = (film: PickedFilm, origin: FilmOrigin) => {
    run += 1;
    send({ type: 'picked', film, origin });
    void carryOn(run, film, origin);
  };

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /**
     * `choose` opens the browser's picker: call this straight from the click.
     * A cancelled picker changes nothing, and a film already on its way goes
     * on until another one is really picked.
     */
    async pick(origin: FilmOrigin, choose: () => Promise<PickedFilm | null>): Promise<void> {
      if (now() - pickedAt < doubleClickMs) return;
      pickedAt = now();
      let film: PickedFilm | null;
      try {
        film = await choose();
      } finally {
        // The picker is closed: the next press is a new one, however soon.
        pickedAt = Number.NEGATIVE_INFINITY;
      }
      if (film) take(film, origin);
    },
    /** A film already in hand: dropped, a recent one, or the one on screen. */
    show(film: PickedFilm, origin: FilmOrigin) {
      // The same film again while it is on its way: a double click.
      if (isUnderWay(state) && state.film.tabId === film.tabId && state.origin === origin) return;
      take(film, origin);
    },
    retry() {
      if (state.step !== 'failed') return;
      const { film, origin } = state;
      run += 1;
      send({ type: 'retry' });
      void carryOn(run, film, origin);
    },
    /** Stops where it is. A room still being opened for this film is given up; the film stays with the caller. */
    cancel() {
      if (state.step === 'idle') return;
      const undo = state.step === 'opening';
      run += 1;
      send({ type: 'clear' });
      if (undo) ports.closeRoom();
    },
  };
}

type FilmFirst = ReturnType<typeof createFilmFirst>;

export { createFilmFirst, filmFirstStep, IDLE, isUnderWay };
export type { FilmFailure, FilmFirst, FilmFirstEvent, FilmFirstPorts, FilmFirstState, FilmOrigin, PickedFilm };
