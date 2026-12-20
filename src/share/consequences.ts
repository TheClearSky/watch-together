/**
 * Who loses what when a film stops being shown, or when I go: the words of
 * the questions asked before. Pure. No question is asked when nobody but me
 * would notice.
 */
import { filmLabel } from '../start/filmLabel';

type Question = {
  title: string;
  /** One consequence each. */
  lines: string[];
  /** What the button that goes through with it says. */
  yes: string;
  /** The way out, which is where the keyboard starts. */
  no: string;
};

type ShownFilm = { title: string; onStream: number };

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);
const titleOf = (film: ShownFilm) => filmLabel(film.title).title;

function stops(films: readonly ShownFilm[]): string {
  const what = films.map(titleOf).join(' and ');
  const watching = films.reduce((sum, film) => sum + film.onStream, 0);
  const verb = films.length === 1 ? 'stops' : 'stop';
  if (watching === 0) return `${what} ${verb} for anyone who follows with their own copy. Nobody is on your stream.`;
  return `${what} ${verb} for the ${people(watching)} on your stream, and for anyone who follows with their own copy.`;
}

type Company = {
  /** Others who are in the room right now. */
  others: number;
};

/** Before a film of mine stops being shown. `closing`: its tab goes too. */
function stopQuestion(film: ShownFilm, { others }: Company, closing = false): Question | null {
  if (others === 0) return null;
  return {
    title: `Stop showing ${titleOf(film)}?`,
    lines: [stops([film]), closing ? 'It closes here too. Your place in it is kept.' : 'It stays open here, at the same place, for you alone.'],
    yes: closing ? 'Stop and close' : 'Stop showing',
    no: 'Keep showing',
  };
}

type LeavingFacts = Company & {
  code: string;
  /** Films I am showing. */
  films: readonly ShownFilm[];
  /** When the room is mine: who gets it next (null: nobody is left to). */
  heir: { name: string; here: boolean } | null;
};

/** Before I leave a room where that changes something for the others. */
function leaveQuestion({ others, code, films, heir }: LeavingFacts): Question | null {
  if (others === 0 || (films.length === 0 && heir === null)) return null;
  const owner = heir && (heir.here ? `${heir.name} becomes the owner of the room.` : `${heir.name} becomes the owner of the room, but is not here right now.`);
  return {
    title: `Leave ${code}?`,
    lines: [...(films.length > 0 ? [stops(films)] : []), ...(owner ? [owner] : []), 'The room stays open for the others.'],
    yes: 'Leave the room',
    no: 'Stay',
  };
}

export { leaveQuestion, stopQuestion };
export type { Question, ShownFilm };
