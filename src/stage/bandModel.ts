/** What the band says, from what the room and the film are doing. */
import { roomTitle } from '../join/roomTitle';
import { filmLabel } from '../start/filmLabel';

type BandFacts = {
  /** The room I am in; null without one. */
  room: string | null;
  /** Where a room I asked to join has got to, while I watch something of my own. */
  door: { state: 'waiting' | 'closed'; code: string } | null;
  /** The film on screen, by its file name; null when none is. */
  film: string | null;
  /** Who shows the film on screen to the room; null: nobody, it is only mine. */
  shownBy: string | null;
  /** The film on screen was someone else's showing, and that has ended. */
  over: boolean;
  /** Others who are showing something I am not watching. */
  others: readonly string[];
  /** A film of mine is showing behind this page. */
  mineShowing: boolean;
};

const NOW = 'Now showing';

type BandWords = { kicker: string[]; title: string };

function bandWords({ room, door, film, shownBy, over, others, mineShowing }: BandFacts): BandWords {
  const title = film !== null ? filmLabel(film).title : room ? roomTitle(room) : 'Watch Together';
  if (over) return { title, kicker: room ? [room, 'This showing has ended'] : ['This showing has ended'] };
  if (!room) return { title, kicker: [door === null ? 'Just you' : door.state === 'waiting' ? `Asking to join ${door.code}` : `The doors of ${door.code} are closed`] };
  if (film !== null) return { title, kicker: shownBy ? [room, NOW, `Shown by ${shownBy}`] : [room, 'Only you see this film'] };
  if (mineShowing) return { title, kicker: [room, 'Your film is still showing'] };
  if (others.length === 0) return { title, kicker: [room, 'Nothing showing yet'] };
  return { title, kicker: [room, others.length === 1 ? `${others[0]} is showing a film` : `${others.length} films are showing`] };
}

/** Where the line over the title is short: that it is shown by somebody says that it is showing. */
const shortKicker = (kicker: readonly string[]) => (kicker.length > 2 ? kicker.filter((part) => part !== NOW) : kicker);

type Person = { id: string; name: string; seed: number; owner: boolean; me: boolean; admittedAt: number };

/** The line of names: whoever opened the room, then in the order they came in. */
function lineOfNames<T extends Person>(people: readonly T[]): T[] {
  return [...people].sort((a, b) => Number(b.owner) - Number(a.owner) || a.admittedAt - b.admittedAt);
}

/** `SHOWING · 1 ON STREAM`, on my own film while the room sees it. */
function showingPlate(viewers: number): string {
  return `Showing · ${viewers > 0 ? `${viewers} on stream` : 'nobody yet'}`;
}

export { bandWords, lineOfNames, shortKicker, showingPlate };
export type { BandFacts, BandWords, Person };
