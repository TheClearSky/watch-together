/**
 * A line about something of mine: what I asked for and wait for, what is on
 * its way to or from me, and what came of it. Printed in the same places as
 * the requests I have to answer, after them.
 */

type LineAction = {
  label: string;
  /** Spoken instead of the label, where the label alone says too little. */
  say?: string;
  /** The hook tests and tutorials find it by. */
  hook: string;
  run(): void;
};

type Line = {
  /** What it is about: the next line about the same thing takes its place. */
  topic: string;
  /** This one piece of news. */
  id: string;
  hook: string;
  kicker: string;
  /** Whom it concerns, when that is not the one who shows the film. */
  person?: { name: string; seed: number };
  /** The words: the first part is set strong. */
  strong?: string;
  text?: string;
  /** How long an answer may still take. */
  clock?: { since: number; windowMs: number };
  /** 0..1, for something on its way. */
  progress?: number;
  /** Printed after the progress rule. */
  after?: string;
  actions: readonly LineAction[];
  /** Read, and done with. */
  onDismiss?(): void;
  /** It goes by itself after a while; this makes it forgotten. */
  forget?(): void;
  /** Over a film that plays undisturbed (the band folded): stays, stays a while, or is not shown. */
  folded: 'stays' | 'a-while' | 'never';
  /** Only where the line of names, which says the same, is not on screen. */
  unlessNamed?: boolean;
  /** About the remote of the film on screen: a phone has a line for that under the film. */
  underFilm?: boolean;
  /** Read out when it comes. */
  spoken?: string;
};

/** Lines the open band has under the line of names; slips that stand over a film at a time. */
const BAND_LINES = 2;
const SLIPS = 2;

type Spot = {
  place: 'band' | 'slip' | 'sheet';
  folded: boolean;
  named: boolean;
  /** Something to read lies there, or the band never folds: what was read makes way. */
  yields?: boolean;
};

/** What is printed where, and how many more there are. News before what runs along by itself. */
function pickLines(lines: readonly Line[], quiet: ReadonlySet<string>, { place, folded, named, yields }: Spot, room: number): { printed: Line[]; more: number } {
  const here = lines.filter((line) => {
    if (line.unlessNamed && (place !== 'slip' || named)) return false;
    if (place !== 'slip' || !(folded || yields)) return true;
    if (line.folded === 'never') return !folded;
    return line.folded === 'stays' || !quiet.has(line.id);
  });
  const sorted = [...here.filter((line) => line.folded !== 'never'), ...here.filter((line) => line.folded === 'never')];
  const printed = sorted.slice(0, Math.max(0, room));
  return { printed, more: sorted.length - printed.length };
}

export { BAND_LINES, pickLines, SLIPS };
export type { Line, LineAction };
