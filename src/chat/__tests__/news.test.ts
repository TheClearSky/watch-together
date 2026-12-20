import { describe, expect, it } from 'vitest';
import { createNews, newsWords } from '../news';
import type { RoomFacts } from '../news';

const asha = { memberId: 'asha', name: 'Asha' };
const meera = { memberId: 'meera', name: 'Meera' };
const base: RoomFacts = {
  code: 'plucky-cedar-5059',
  owner: 'dev',
  members: { dev: { name: 'Dev' }, asha },
  atDoor: [],
  remotes: [{ shareId: 'film', sharer: 'dev', holder: null }],
};
const withMeera = { ...base.members, meera };
const held = (holder: string | null, shareId = 'film') => [{ shareId, sharer: 'dev', holder }];

/** The lines a page writes while the room goes through these states. */
function told(...states: Partial<RoomFacts>[]): string[] {
  const desk = createNews();
  desk.read(base);
  return states.flatMap((state) => desk.read({ ...base, ...state })).map(sentence);
}
const sentence = (news: Parameters<typeof newsWords>[0]) => {
  const { before, holder = '', after } = newsWords(news);
  return before + holder + after;
};

describe('the room’s own lines', () => {
  it('says nothing about how the room was when this page came', () => {
    const desk = createNews();
    expect(desk.read({ ...base, members: withMeera, remotes: held('asha') })).toEqual([]);
    expect(desk.read({ ...base, members: withMeera, remotes: held('asha') })).toEqual([]);
  });
  it('but somebody who stands at the door now is worth a line', () => {
    expect(createNews().read({ ...base, atDoor: [meera] })).toEqual([{ what: 'door', who: 'Meera' }]);
  });
  it('a knock, then they are let in', () => {
    expect(told({ atDoor: [meera] }, { atDoor: [meera] }, { members: withMeera })).toEqual(['Meera is at the door', 'Meera came in']);
  });
  it('a knock that drops and returns is the same knock', () => {
    expect(told({ atDoor: [meera] }, {}, { atDoor: [meera] }, {}, { atDoor: [meera] })).toEqual(['Meera is at the door']);
  });
  it('somebody who left and asks again knocks again', () => {
    expect(told({ atDoor: [meera] }, { members: withMeera }, {}, { atDoor: [meera] })).toEqual(['Meera is at the door', 'Meera came in', 'Meera is at the door']);
  });
  it('the remote: given, passed on, back', () => {
    expect(told({ remotes: held('asha') }, { remotes: held('asha') }, { members: withMeera, remotes: held('meera') }, { members: withMeera, remotes: held(null) })).toEqual([
      'Dev gave Asha the remote',
      'Meera came in',
      'Dev gave Meera the remote',
      'The remote is back with Dev',
    ]);
  });
  it('a share that is lost and comes back says nothing, unless its remote moved meanwhile', () => {
    expect(told({ remotes: held('asha') }, { remotes: [] }, { remotes: held('asha') })).toEqual(['Dev gave Asha the remote']);
    expect(told({ remotes: held('asha') }, { remotes: [] }, { remotes: held(null) })).toEqual(['Dev gave Asha the remote', 'The remote is back with Dev']);
  });
  it('a share seen for the first time says nothing about its remote', () => {
    expect(told({ remotes: [...base.remotes, ...held('asha', 'other')] })).toEqual([]);
  });
  it('a new owner, once, also when the old one left', () => {
    const { asha: only } = { asha };
    expect(told({ owner: 'asha', members: { asha: only } }, { owner: 'asha', members: { asha: only } })).toEqual(['Asha is now the room owner']);
  });
  it('a knock is not repeated to whoever becomes the owner meanwhile', () => {
    expect(told({ atDoor: [meera] }, { atDoor: [], owner: 'asha' }, { atDoor: [meera], owner: 'asha' })).toEqual(['Meera is at the door', 'Asha is now the room owner']);
  });
  it('another room starts over', () => {
    expect(told({ code: 'quiet-harbor-2210', owner: 'asha', members: withMeera })).toEqual([]);
    const desk = createNews();
    desk.read(base);
    desk.forget();
    expect(desk.read({ ...base, members: withMeera })).toEqual([]);
  });
});
