/**
 * Everything people in the room are waiting for me to answer, as plain data.
 *
 * The room says who is asking right now; this remembers what I did about it
 * ("Not now", an answer) and works out what became of a request that went away
 * without me: answered by someone else, or simply gone.
 */

/** Add a kind here and in `kinds.ts` (its words), and the same places show it. */
type AskKind = 'door';

type Ask = {
  kind: AskKind;
  /** The member who asks. */
  from: string;
  name: string;
  /** When it was asked, and for how long it stands (ms). */
  since: number;
  windowMs: number;
};

/** One request. The same person asking again later is another one. */
const askId = (ask: Ask) => `${ask.kind}:${ask.from}:${ask.since}`;
const sameAsker = (a: Ask, b: Ask) => a.kind === b.kind && a.from === b.from;

type Desk = {
  /** Still unanswered, the oldest first. */
  open: readonly Ask[];
  /** "Not now": still open, out of the way. Nobody is told. */
  aside: ReadonlySet<string>;
  /** Answered by me, on their way out. */
  answered: ReadonlySet<string>;
  /** Went away without me; what became of them may take a moment to arrive. */
  gone: readonly { ask: Ask; at: number }[];
};

const EMPTY_DESK: Desk = { open: [], aside: new Set(), answered: new Set(), gone: [] };

/** How long after a request went away a "yes" from someone else may still come in. */
const OUTCOME_MS = 10_000;

const sameAsks = (a: readonly Ask[], b: readonly Ask[]) =>
  a.length === b.length && a.every((ask, index) => askId(ask) === askId(b[index]) && ask.name === b[index].name);

/**
 * The room's list as it is now. `granted` says whether that person has what
 * they asked for. Returns the same desk when nothing changed.
 */
function syncDesk(desk: Desk, asks: readonly Ask[], granted: (ask: Ask) => boolean, now: number): { desk: Desk; arrived: Ask[]; settled: Ask[] } {
  const open = [...asks].sort((a, b) => a.since - b.since);
  const before = new Set(desk.open.map(askId));
  const ids = new Set(open.map(askId));
  const left = desk.open.filter((ask) => !ids.has(askId(ask)) && !desk.answered.has(askId(ask))).map((ask) => ({ ask, at: now }));

  const settled: Ask[] = [];
  const gone = [...desk.gone, ...left].filter(({ ask, at }) => {
    if (granted(ask)) settled.push(ask);
    else if (now - at < OUTCOME_MS && !open.some((other) => sameAsker(other, ask))) return true;
    return false;
  });

  if (sameAsks(open, desk.open) && gone.length === 0 && desk.gone.length === 0) return { desk, arrived: [], settled };
  const kept = (set: ReadonlySet<string>) => new Set([...set].filter((id) => ids.has(id)));
  return {
    desk: { open, aside: kept(desk.aside), answered: kept(desk.answered), gone },
    arrived: open.filter((ask) => !before.has(askId(ask))),
    settled,
  };
}

/** "Not now": it stays open, and stays countable, but stops asking. */
const putAside = (desk: Desk, ask: Ask): Desk => ({ ...desk, aside: new Set(desk.aside).add(askId(ask)) });
const markAnswered = (desk: Desk, ask: Ask): Desk => ({ ...desk, answered: new Set(desk.answered).add(askId(ask)) });

const msLeft = (ask: Ask, now: number) => ask.since + ask.windowMs - now;

/**
 * What to show and what only to count. A request whose time is up is normally
 * taken back by the room itself. Where the room still holds it (somebody who
 * is reached through the relays only) it can still be answered, so it is
 * counted with the ones put aside, never dropped.
 */
function splitDesk(desk: Desk, now: number): { shown: Ask[]; waiting: Ask[] } {
  const shown: Ask[] = [];
  const waiting: Ask[] = [];
  for (const ask of desk.open) (desk.aside.has(askId(ask)) || msLeft(ask, now) <= 0 ? waiting : shown).push(ask);
  return { shown, waiting };
}

/** When the next shown request runs out, in ms from now; null when none will. */
function nextExpiry(desk: Desk, now: number): number | null {
  const left = splitDesk(desk, now).shown.map((ask) => msLeft(ask, now));
  return left.length === 0 ? null : Math.min(...left);
}

/** Lines the open band has under the line of names. */
const BAND_LINES = 2;

/** The requests printed in the band, and how many more one line says are waiting. */
function bandLines(shown: readonly Ask[], waiting: number): { printed: Ask[]; more: number } {
  const all = shown.length + waiting;
  const room = waiting > 0 || shown.length > BAND_LINES ? BAND_LINES - 1 : BAND_LINES;
  const printed = shown.slice(0, room);
  return { printed, more: all - printed.length };
}

export { askId, bandLines, EMPTY_DESK, markAnswered, msLeft, nextExpiry, OUTCOME_MS, putAside, splitDesk, syncDesk };
export type { Ask, AskKind, Desk };
