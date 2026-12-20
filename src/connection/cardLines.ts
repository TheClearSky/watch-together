/**
 * What the Connection page prints about the room: one line per thing this
 * browser has seen for itself. Pure: the same facts always print the same
 * words, and what is not known is called not known.
 */
type Mark = 'ok' | 'dash' | 'bad';
type CardLine = { id: string; mark: Mark; text: string; detail?: string };

/** The way to somebody, as the open connection itself tells it (`linked`: it does not say which way it goes). */
type Way = 'linked' | 'direct' | 'my-relay' | 'their-relay' | 'messages' | 'none';

type PersonFacts = {
  id: string;
  name: string;
  way: Way;
  /** Their connection was there and broke off. */
  dropped: boolean;
  /** How far a direct link is, where there is none. */
  link: { state: 'waiting' | 'trying' | 'linked' | 'failed'; feasible?: boolean; nextTryAt?: number } | null;
};

type RoomFacts =
  | { kind: 'none' }
  | { kind: 'entering' }
  /** At the door: who has answered my knock, and who was found but not reached. */
  | { kind: 'door'; heard: number; unreachable: number }
  | { kind: 'in'; people: readonly PersonFacts[] };

type RelayFacts = {
  /** The saved server's address, fit to print. */
  saved: string | null;
  /** The setting this room was entered with. */
  inUse: 'none' | 'saved' | 'another';
  /** Why the browser could not use the saved one. */
  problem: string | null;
};

type CardFacts = { room: RoomFacts; relay: RelayFacts; now: number };

const line = (id: string, mark: Mark, text: string, detail?: string): CardLine => (detail ? { id, mark, text, detail } : { id, mark, text });

function roomLine(room: RoomFacts): CardLine {
  switch (room.kind) {
    case 'none':
      return line('room', 'dash', 'You are not in a room', 'In a room, this says who you reach and how.');
    case 'entering':
      return line('room', 'dash', 'Going to the room');
    case 'door':
      if (room.heard > 0) return line('room', 'ok', 'Room reachable', 'Somebody there has heard your knock.');
      if (room.unreachable > 0) return line('room', 'bad', 'Found the room, but no way in', 'No direct link opened. The same Wi-Fi, one phone’s hotspot, or a relay server of your own can help.');
      return line('room', 'dash', 'Nobody in the room has answered yet');
    case 'in': {
      if (room.people.length === 0) return line('room', 'dash', 'Nobody else is in the room', 'There is nobody to reach yet.');
      if (room.people.some(({ way }) => way !== 'none')) return line('room', 'ok', 'Room reachable');
      return line('room', 'bad', 'Nobody in the room answers', room.people.some(({ dropped }) => dropped) ? 'The connections broke off. They come back by themselves.' : undefined);
    }
  }
}

/** "in 40 s", "in 3 min": when the next try is due. */
function until(at: number, now: number): string {
  const seconds = Math.ceil((at - now) / 1000);
  if (seconds <= 1) return 'now';
  return seconds < 90 ? `in ${seconds} s` : `in ${Math.round(seconds / 60)} min`;
}

function linkDetail({ link }: PersonFacts, relay: RelayFacts, now: number): string | undefined {
  if (!link || link.state === 'linked') return undefined;
  const next = link.state === 'failed' && link.nextTryAt !== undefined ? ` Next try ${until(link.nextTryAt, now)}.` : '';
  if (link.feasible === false)
    return `Between your two networks, as they are now, a direct link can’t work. What helps: the same Wi-Fi, one phone’s hotspot${relay.inUse === 'none' ? ', or a relay server of your own' : ''}.${next}`;
  if (link.state === 'failed') return `The last try at a direct link did not work.${next}`;
  return link.state === 'trying' ? 'A direct link is being tried.' : 'A direct link is tried next.';
}

function personLine(person: PersonFacts, relay: RelayFacts, now: number): CardLine {
  const { id, name, way, dropped } = person;
  switch (way) {
    case 'linked':
      return line(id, 'ok', `Connected to ${name}`);
    case 'direct':
      return line(id, 'ok', `Direct link to ${name}`);
    case 'my-relay':
      return line(id, 'ok', `${name}: through your relay server`, 'There is no direct link between your networks; the relay carries the film.');
    case 'their-relay':
      return line(id, 'ok', `${name}: through a relay server`, `There is no direct link between your networks; a relay on ${name}’s side carries the film.`);
    case 'messages':
      return line(id, person.link?.feasible === false ? 'bad' : 'dash', `${name}: messages only, through the public relays (no stream)`, linkDetail(person, relay, now));
    case 'none':
      return dropped ? line(id, 'bad', `${name} can’t be reached`, 'The connection broke off. It comes back by itself if they do.') : line(id, 'dash', `${name} is not here`);
  }
}

function relayLine({ saved, inUse, problem }: RelayFacts, inside: boolean): CardLine {
  if (saved === null) return line('relay', 'dash', 'No relay server set', inside && inUse !== 'none' ? 'This room still uses the one you removed, until you rejoin.' : undefined);
  const text = `Your relay server: ${saved}`;
  if (problem) return line('relay', 'bad', text, problem);
  if (!inside) return line('relay', 'ok', text, 'Used from the next room you go to.');
  if (inUse === 'saved') return line('relay', 'ok', text);
  return line('relay', 'dash', text, inUse === 'none' ? 'This room does not use it yet. Rejoin to use it.' : 'This room still uses the one before. Rejoin to use this one.');
}

function testCard({ room, relay, now }: CardFacts): CardLine[] {
  const inside = room.kind !== 'none';
  const people = room.kind === 'in' ? room.people.map((person) => personLine(person, relay, now)) : [];
  return [roomLine(room), ...people, relayLine(relay, inside)];
}

export { testCard };
export type { CardFacts, CardLine, Mark, PersonFacts, RelayFacts, RoomFacts, Way };
