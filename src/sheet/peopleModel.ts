/**
 * The people of a room as the card prints them, and what is said about them.
 * Pure. Who may do what is decided by the room itself (easy-peer-room); this
 * only reads it, and puts it in words.
 */
import type { RoomSnapshot, RoomState } from '@theclearsky/easy-peer-room';
import { canShare, isMember, shareRuleOf, successorOf } from '@theclearsky/easy-peer-room';
import type { Question } from '../share/consequences';
import { filmLabel } from '../start/filmLabel';

type Person = {
  id: string;
  name: string;
  /** Their stamp's pattern, when they chose one. */
  avatar?: number;
  me: boolean;
  owner: boolean;
  /** Connected right now. */
  here: boolean;
  letsIn: boolean;
  /** The owner's word on showing films; `inherit`: the room's rule. */
  rule: 'allow' | 'deny' | 'inherit';
  mayShow: boolean;
};

/** The owner first, then as they came in. */
function castOf({ room, me, online }: Pick<RoomSnapshot, 'room' | 'me' | 'online'>): Person[] {
  if (!room) return [];
  return Object.values(room.members)
    .sort((a, b) => Number(b.id === room.owner) - Number(a.id === room.owner) || a.admittedAt - b.admittedAt)
    .map(({ id, name, avatar }) => ({
      id,
      name,
      avatar,
      me: id === me.memberId,
      owner: id === room.owner,
      here: online.has(id),
      letsIn: id === room.owner || room.approvers.includes(id),
      rule: shareRuleOf(room, id),
      mayShow: canShare(room, id),
    }));
}

/** One short line under the name. */
function roleOf({ owner, me, letsIn, rule }: Person): string {
  if (owner) return me ? 'Owner · you' : 'Owner';
  if (me) return 'You';
  if (letsIn) return 'Lets people in';
  return rule === 'allow' ? 'May show films' : rule === 'deny' ? 'Can’t show films' : 'Room’s rule';
}

/** "Asha", "Asha and Ravi", "Asha, Ravi and 3 others". */
function namesOf(names: readonly string[], most = 3): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= most) return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  const rest = names.length - most + 1;
  return `${names.slice(0, most - 1).join(', ')} and ${rest} others`;
}

/** Can the name stand in spaced capitals? Scripts whose letters join (Devanagari, Arabic) would fall apart. */
const capsName = (name: string) => !/[^\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]/u.test(name);

const RULE = { everyone: 'Everyone', nobody: 'Only people I allow' } as const;
/** "As the room (everyone)". */
const ruleInherited = (rule: RoomState['shareDefault']) => `As the room (${rule === 'everyone' ? 'everyone' : 'not allowed'})`;

/** What somebody may do, for the people who cannot change it. */
function aboutPerson(person: Person, room: RoomState): string[] {
  const { name, me } = person;
  const owner = room.members[room.owner]?.name ?? 'The owner';
  const away = person.here || me ? [] : [`${name} is away: the connection is gone, the place in the room is kept.`];
  if (person.owner) {
    if (!me) return [`${name} owns the room, and decides who comes in, who shows films and who has to go.`, ...away];
    const heir = successorOf(room);
    return ['The room is yours. You decide who comes in, who shows films and who has to go.', heir ? `If you leave, ${room.members[heir].name} becomes the owner.` : 'You are the only one in it.'];
  }
  const who = me ? 'You' : name;
  const show = {
    allow: `${who} may show films to the room: ${owner} allowed it.`,
    deny: `${who} can’t show films here: ${owner} said no.`,
    inherit: room.shareDefault === 'everyone' ? `${who} may show films to the room, like everyone here.` : `${who} can’t show films here: only people ${owner} allows can.`,
  }[person.rule];
  return [show, person.letsIn ? `${who} may let people in.` : `${who} can’t let people in.`, ...away];
}

type Allowed = { may: boolean; text: string; why: string };

/** What I may do here when the room is not mine. */
function myPart(person: Person, room: RoomState): { show: Allowed; letIn: Allowed; change: string } {
  const owner = room.members[room.owner]?.name ?? 'the owner';
  // (an owner may have been let to answer before the room was theirs)
  const doormen = [...new Set([room.owner, ...room.approvers])].flatMap((id) => (id === person.id ? [] : (room.members[id]?.name ?? [])));
  const why = {
    allow: `${owner} allowed it.`,
    deny: `${owner} said no.`,
    inherit: room.shareDefault === 'everyone' ? 'Everyone here can.' : `Only people ${owner} allows can.`,
  }[person.rule];
  return {
    show: { may: person.mayShow, text: person.mayShow ? 'You can show films to the room.' : 'You can’t show films here.', why },
    letIn: person.letsIn
      ? { may: true, text: 'You can let people in.', why: 'Whoever knocks is printed at the foot of this card.' }
      : { may: false, text: 'You can’t let people in.', why: `${namesOf(doormen)} can.` },
    change: `Only ${owner}, the owner, can change this, remove somebody, or make somebody else the owner.`,
  };
}

/** Why something decided about somebody cannot be done any more; null when it can. */
function tooLate({ room, me }: Pick<RoomSnapshot, 'room' | 'me'>, person: { id: string; name: string }): string | null {
  if (!room || room.owner !== me.memberId) return 'You are not the owner any more. Nothing was changed.';
  return isMember(room, person.id) ? null : `${person.name} has already left the room. Nothing was changed.`;
}

const titles = (films: readonly { title: string }[]) => namesOf(films.map(({ title }) => filmLabel(title).title));
const stop = (films: readonly unknown[]) => (films.length === 1 ? 'stops' : 'stop');
const NEXT_TIME = 'Holding the seal until its ring closes does the same, without asking.';

/** Before the room is handed over. `films`: the ones I am showing. */
function ownerQuestion(person: Person, room: RoomState, films: readonly { title: string }[]): Question {
  const { name } = person;
  // I stay, as anybody else: what the room's rule says about me then counts.
  const kept = canShare({ ...room, owner: person.id }, room.owner);
  return {
    title: `Make ${name} the owner?`,
    lines: [
      `You lose the owner’s controls: from then on ${name} decides who comes in, who shows films and who has to go.`,
      ...(kept ? [] : [`You can’t show films any more until ${name} allows it${films.length > 0 ? `, and ${titles(films)} ${stop(films)} for everyone` : ''}.`]),
      ...(person.here ? [] : [`${name} is away. Until ${name} is back, nobody can change anything here.`]),
      `You stay in the room. Only ${name} can make you the owner again.`,
      NEXT_TIME,
    ],
    yes: 'Make owner',
    no: 'Cancel',
  };
}

/** Before somebody is removed. `films`: theirs; `remotes`: films of mine they have the remote of. */
function removeQuestion(person: Person, films: readonly { title: string }[], remotes: readonly { title: string }[]): Question {
  const { name } = person;
  return {
    title: `Remove ${name} from the room?`,
    lines: [
      `${name} is out at once, and can’t come back: the browser they use now can’t knock here again. From another one they could knock as somebody new, and you would be asked.`,
      ...(films.length > 0 ? [`${titles(films)}, shown by ${name}, ${stop(films)} for everyone.`] : []),
      ...(remotes.length > 0 ? [`The remote of ${titles(remotes)} comes back to you.`] : []),
      NEXT_TIME,
    ],
    yes: 'Remove',
    no: 'Cancel',
  };
}

type Showing = { title: string; sharer: string };

/** Films that stop when the room's rule becomes "only people I allow". */
const stoppedByRule = (cast: readonly Person[], shown: readonly Showing[]) =>
  shown.filter(({ sharer }) => cast.some((person) => person.id === sharer && !person.owner && person.rule === 'inherit' && person.mayShow));

type Leaving = { others: number; films: readonly { title: string; onStream: number }[]; heir: string | null };

/** Beside "Leave the room…": what it means for the others. */
function leaveNote({ others, films, heir }: Leaving): string {
  if (others === 0) return 'Nobody else is here right now.';
  if (films.length === 0 && heir === null) return 'The room stays open for the others. To come back, you knock.';
  const watching = films.reduce((sum, film) => sum + film.onStream, 0);
  const film = films.length > 0 ? `${titles(films)} ${stop(films)}${watching > 0 ? ` for ${watching} on stream` : ''}` : null;
  return `Asks first: ${[film, heir && `${heir} becomes the owner`].filter(Boolean).join(', and ')}.`;
}

export { aboutPerson, capsName, castOf, leaveNote, myPart, namesOf, ownerQuestion, removeQuestion, roleOf, RULE, ruleInherited, stoppedByRule, titles, tooLate };
export type { Leaving, Person, Showing };
