import { easeCubic, ramp } from './curves';

/**
 * The run of the pick-to-room transition, without any drawing: what the page
 * and the cloth look like at each moment, when the room appears, and how it
 * ends. roomWeave.ts draws it.
 */

/** All 0 (not begun) to 1 (complete). */
type WeaveMoment = {
  /** The card's words, the rest of the start page, the card's paper: gone at 1. */
  words: number;
  rest: number;
  card: number;
  /** The card's printed rules unspool from both ends. */
  rules: number;
  /** The film is woven. */
  cloth: number;
  /** A shuttle of light crosses the finished cloth. */
  shuttle: number;
  /** The cloth fades off the room. */
  room: number;
};

/** A skipped weave fades to the room this fast, s. */
const SKIP_FADE = 0.25;
const ROOM_AT = 4.1;
const ROOM_AT_STILL = 1.2;

/** The weave `time` s after it began. `still`: no flight, the finished cloth is shown for a moment. */
function weaveAt(time: number, still: boolean): WeaveMoment {
  if (still) return { words: 1, rest: 1, card: 1, rules: 1, cloth: 1, shuttle: 0, room: ramp(time, ROOM_AT_STILL, 1.8) };
  return {
    words: ramp(time, 0, 0.35),
    rest: ramp(time, 0.1, 0.5),
    card: ramp(time, 0.5, 1),
    rules: easeCubic(ramp(time, 0, 1)),
    cloth: easeCubic(ramp(time, 0.1, 3)),
    shuttle: ramp(time, 3, 3.9),
    room: ramp(time, ROOM_AT, 4.8),
  };
}

type WeaveEnd = 'finished' | 'skipped';

type WeaveRunOptions = {
  still: boolean;
  draw(moment: WeaveMoment): void;
  /** The room should be there now, under the cloth. Called once. */
  onRoom(): void;
  /** Nothing is left to show. Called once, after onRoom. */
  onEnd(how: WeaveEnd): void;
};

type WeaveRun = {
  readonly state: 'ready' | 'running' | 'ended';
  /** Running, and the room is not there yet: a click or a key means "skip". */
  readonly covering: boolean;
  start(): void;
  /** Goes to the room now. Before the start it just shows the room. */
  skip(): void;
  /** Like skip, without the fade (nobody is looking, or it cannot be drawn). */
  cut(): void;
  advance(seconds: number): void;
  /** Stops without calling anything. */
  cancel(): void;
};

function createWeaveRun({ still, draw, onRoom, onEnd }: WeaveRunOptions): WeaveRun {
  let state: WeaveRun['state'] = 'ready';
  let time = 0;
  let skippedAt: number | null = null;
  let roomShown = false;

  const showRoom = () => {
    if (roomShown) return;
    roomShown = true;
    onRoom();
  };
  const end = () => {
    if (state === 'ended') return;
    state = 'ended';
    showRoom();
    onEnd(skippedAt === null ? 'finished' : 'skipped');
  };

  return {
    get state() {
      return state;
    },
    get covering() {
      return state === 'running' && !roomShown;
    },
    start() {
      if (state !== 'ready') return;
      state = 'running';
      draw(weaveAt(0, still));
    },
    skip() {
      if (state === 'ended' || skippedAt !== null) return;
      if (roomShown) return; // already fading to the room
      skippedAt = time;
      if (state === 'ready') end();
      else showRoom();
    },
    cut() {
      skippedAt ??= time;
      end();
    },
    advance(seconds) {
      if (state !== 'running') return;
      time += seconds;
      if (skippedAt !== null) {
        const room = ramp(time, skippedAt, skippedAt + SKIP_FADE);
        // the start page is gone at once; the cloth stays as far as it got
        draw({ ...weaveAt(skippedAt, still), words: 1, rest: 1, card: 1, rules: 1, room });
        if (room >= 1) end();
        return;
      }
      const moment = weaveAt(time, still);
      if (time >= (still ? ROOM_AT_STILL : ROOM_AT)) showRoom();
      if ((state as string) === 'ended') return; // the room's owner took the weave away
      draw(moment);
      if (moment.room >= 1) end();
    },
    cancel() {
      state = 'ended';
    },
  };
}

export { createWeaveRun, weaveAt };
export type { WeaveEnd, WeaveMoment, WeaveRun, WeaveRunOptions };
