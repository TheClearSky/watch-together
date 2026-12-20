import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { RoomState } from '@theclearsky/easy-peer-room';
import type { Ask } from '../../requests/model';
import { aboutPerson, capsName, castOf, leaveNote, myPart, namesOf, ownerQuestion, removeQuestion, roleOf, stoppedByRule, tooLate } from '../peopleModel';
import { PeopleTab } from '../PeopleTab';
import { SHEET_TABS, underMore } from '../tabs';

type Setup = { names?: string[]; owner?: string; me?: string; approvers?: string[]; rules?: RoomState['shareRules']; shareDefault?: 'everyone' | 'nobody'; here?: string[] };
function roomOf({ names = ['Dev', 'Asha', 'Ravi'], owner = 'Dev', me = 'Dev', approvers = [], rules = {}, shareDefault = 'everyone', here = names }: Setup = {}) {
  const members = Object.fromEntries(names.map((name, at) => [name, { id: name, name, admittedAt: at }]));
  const room: RoomState = { code: 'plucky-cedar-5059', owner, epoch: 1, version: 1, members, approvers, shareDefault, shareRules: rules, pending: {}, banned: [] };
  return { status: { kind: 'in-room' }, me: { memberId: me, name: me }, code: room.code, link: 'https://example.net/#/room/plucky-cedar-5059', room, online: new Set(here), requests: [], notice: null, departed: new Map() } as const;
}
const person = (setup: Setup, name: string) => castOf(roomOf(setup)).find(({ id }) => id === name)!;
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

describe('the people of a room', () => {
  it('prints the owner first, then as they came in', () => {
    expect(castOf(roomOf({ owner: 'Ravi' })).map(({ id }) => id)).toEqual(['Ravi', 'Dev', 'Asha']);
    expect(castOf({ ...roomOf(), room: null })).toEqual([]);
  });
  it('names each one’s part in a line', () => {
    const setup: Setup = { names: ['Dev', 'Asha', 'Ravi', 'Meera', 'Nila'], approvers: ['Asha'], rules: { Ravi: 'allow', Meera: 'deny', Asha: 'deny' } };
    expect(castOf(roomOf(setup)).map(roleOf)).toEqual(['Owner · you', 'Lets people in', 'May show films', 'Can’t show films', 'Room’s rule']);
    expect(castOf(roomOf({ ...setup, me: 'Nila' })).map(roleOf)).toEqual(['Owner', 'Lets people in', 'May show films', 'Can’t show films', 'You']);
  });
  it('counts names that do not fit a sentence', () => {
    expect(namesOf([])).toBe('');
    expect(namesOf(['A', 'B'])).toBe('A and B');
    expect(namesOf(['A', 'B', 'C'])).toBe('A, B and C');
    expect(namesOf(['A', 'B', 'C', 'D', 'E'])).toBe('A, B and 3 others');
  });
});

describe('what somebody may do, in words', () => {
  it('follows the room’s rule and the owner’s word', () => {
    const say = (setup: Setup, name: string) => aboutPerson(person(setup, name), roomOf(setup).room);
    expect(say({ me: 'Ravi', approvers: ['Asha'] }, 'Asha')).toEqual(['Asha may show films to the room, like everyone here.', 'Asha may let people in.']);
    expect(say({ me: 'Ravi', shareDefault: 'nobody' }, 'Asha')).toEqual(['Asha can’t show films here: only people Dev allows can.', 'Asha can’t let people in.']);
    expect(say({ me: 'Ravi', rules: { Asha: 'deny' }, here: ['Dev', 'Ravi'] }, 'Asha')).toEqual(['Asha can’t show films here: Dev said no.', 'Asha can’t let people in.', 'Asha is away: the connection is gone, the place in the room is kept.']);
    expect(say({ approvers: ['Ravi'] }, 'Dev')).toEqual(['The room is yours. You decide who comes in, who shows films and who has to go.', 'If you leave, Ravi becomes the owner.']);
    expect(say({ names: ['Dev'] }, 'Dev')[1]).toBe('You are the only one in it.');
  });
  it('tells me exactly what I may do where the room is not mine', () => {
    const part = (setup: Setup) => myPart(person({ me: 'Asha', ...setup }, 'Asha'), roomOf({ me: 'Asha', ...setup }).room);
    expect(part({})).toMatchObject({ show: { may: true, why: 'Everyone here can.' }, letIn: { may: false, text: 'You can’t let people in.', why: 'Dev can.' } });
    expect(part({ approvers: ['Asha', 'Ravi'], shareDefault: 'nobody' })).toMatchObject({ show: { may: false, text: 'You can’t show films here.', why: 'Only people Dev allows can.' }, letIn: { may: true, text: 'You can let people in.' } });
    expect(part({ approvers: ['Ravi', 'Dev'] }).letIn.why).toBe('Dev and Ravi can.');
    expect(part({ shareDefault: 'nobody', rules: { Asha: 'allow' } }).show).toEqual({ may: true, text: 'You can show films to the room.', why: 'Dev allowed it.' });
  });
});

describe('before something that cannot be undone', () => {
  const film = { title: 'Spirited Evening.mp4' };
  it('says what handing the room over costs me', () => {
    const asks = (setup: Setup, films = [film]) => ownerQuestion(person(setup, 'Asha'), roomOf(setup).room, films).lines.join(' ');
    expect(asks({})).toMatch(/You lose the owner’s controls.*Only Asha can make you the owner again/);
    expect(asks({})).not.toMatch(/can’t show films|away/);
    expect(asks({ shareDefault: 'nobody' })).toContain('You can’t show films any more until Asha allows it, and Spirited Evening stops for everyone.');
    expect(asks({ shareDefault: 'nobody' }, [])).toContain('until Asha allows it.');
    expect(asks({ here: ['Dev'] })).toContain('Asha is away. Until Asha is back, nobody can change anything here.');
  });
  it('says whether somebody removed can come back, and what stops', () => {
    const { title, lines } = removeQuestion(person({}, 'Ravi'), [{ title: 'Lantern Walk.mkv' }], [film]);
    expect(title).toBe('Remove Ravi from the room?');
    expect(lines[0]).toMatch(/can’t knock here again.*From another one they could knock as somebody new/);
    expect(lines.join(' ')).toContain('Lantern Walk, shown by Ravi, stops for everyone. The remote of Spirited Evening comes back to you.');
  });
  it('does nothing to somebody who has left, or once the room is not mine', () => {
    const ravi = { id: 'Ravi', name: 'Ravi' };
    expect(tooLate(roomOf(), ravi)).toBeNull();
    expect(tooLate(roomOf({ names: ['Dev', 'Asha'] }), ravi)).toBe('Ravi has already left the room. Nothing was changed.');
    expect(tooLate(roomOf({ owner: 'Asha' }), ravi)).toMatch(/not the owner any more/);
    expect(tooLate({ ...roomOf(), room: null }, ravi)).toMatch(/Nothing was changed/);
  });
  it('knows which films a stricter rule stops', () => {
    const shown = [{ title: 'A', sharer: 'Dev' }, { title: 'B', sharer: 'Asha' }, { title: 'C', sharer: 'Ravi' }];
    expect(stoppedByRule(castOf(roomOf({ rules: { Ravi: 'allow' } })), shown).map(({ title }) => title)).toEqual(['B']);
  });
  it('notes beside the way out what it does to the others', () => {
    const films = [{ title: 'Spirited Evening.mp4', onStream: 1 }];
    expect(leaveNote({ others: 2, films, heir: 'Asha' })).toBe('Asks first: Spirited Evening stops for 1 on stream, and Asha becomes the owner.');
    expect(leaveNote({ others: 2, films: [{ ...films[0], onStream: 0 }], heir: null })).toBe('Asks first: Spirited Evening stops.');
    expect(leaveNote({ others: 2, films: [], heir: null })).toMatch(/you knock/);
    expect(leaveNote({ others: 0, films, heir: null })).toBe('Nobody else is here right now.');
  });
});

describe('the page', () => {
  const draw = (setup: Setup, asks: Ask[] = []) => {
    const snapshot = roomOf(setup);
    const session = { getSnapshot: () => snapshot, setShareRule: vi.fn(), setApprover: vi.fn(), setShareDefault: vi.fn(), transferOwnership: vi.fn(), kick: vi.fn(), leave: vi.fn() };
    return renderToStaticMarkup(
      <PeopleTab session={session} snapshot={snapshot} holder='Asha' mine={[]} others={[]} asks={asks} onAnswer={vi.fn()} onGrant={vi.fn()} onAsk={vi.fn()} onNotice={vi.fn()} leaving={{ others: 2, films: [], heir: null }} confirmLeave={vi.fn()} invite={{ code: snapshot.code, link: snapshot.link }} />,
    );
  };
  it('lets the owner decide, and only the owner', () => {
    expect(text(draw({}))).toMatch(/The room’s rule.*Everyone.*Only people I allow/);
    const asha = draw({ me: 'Asha', approvers: ['Asha'] });
    expect(asha).not.toContain('role="radio"');
    expect(text(asha)).toMatch(/What you may do here You can show films to the room\. Everyone here can\. You can let people in\./);
    expect(text(draw({ me: 'Ravi' }))).toMatch(/You can’t let people in\. Dev can\./);
  });
  it('marks the holder, who is away, and who is at the door', () => {
    const html = draw({ here: ['Dev', 'Asha'] }, [{ kind: 'door', from: 'm', name: 'Meera', since: Date.now() - 23_000, windowMs: 150_000 }]);
    expect(html.match(/data-remote-holder/g)).toHaveLength(1);
    expect(html.match(/data-wt="offline"/g)).toHaveLength(1);
    expect(text(html)).toMatch(/Meera At the door · 2:0[67]/);
  });
  it('keeps names whose letters join out of spaced capitals', () => {
    expect(['Asha', 'Zoë 2', 'Дмитрий', '李'].map(capsName)).toEqual([true, true, true, false]);
    expect(['मीनाक्षी', 'ليلى', 'Asha मीना'].map(capsName)).toEqual([false, false, false]);
  });
  it('closes every card at first', () => {
    expect(draw({})).not.toContain('person-open');
  });
});

it('every page but the named ones is under MORE', () => {
  expect(SHEET_TABS.map(({ label }) => label)).toEqual(['People', 'Films', 'Connection', 'Help', 'About', 'Debug']);
  expect(SHEET_TABS.filter(({ id }) => underMore(id)).map(({ id }) => id)).toEqual(['connection', 'about', 'debug']);
});
