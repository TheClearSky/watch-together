import { describe, expect, it } from 'vitest';
import { leaveQuestion, stopQuestion } from '../consequences';

const film = { title: 'Spirited Evening.mp4', onStream: 1 };

describe('before a film stops being shown', () => {
  it('asks nothing when nobody else is here', () => {
    expect(stopQuestion(film, { others: 0 })).toBeNull();
  });
  it('says who stops seeing it', () => {
    const one = stopQuestion(film, { others: 2 })!;
    expect(one.title).toBe('Stop showing Spirited Evening?');
    expect(one.lines[0]).toBe('Spirited Evening stops for the 1 person on your stream, and for anyone who follows with their own copy.');
    expect(one.lines[1]).toMatch(/stays open here/);
    expect([one.yes, one.no]).toEqual(['Stop showing', 'Keep showing']);
    expect(stopQuestion({ ...film, onStream: 2 }, { others: 2 })!.lines[0]).toContain('the 2 people on your stream');
  });
  it('does not claim to know who plays their own copy', () => {
    expect(stopQuestion({ ...film, onStream: 0 }, { others: 1 })!.lines[0]).toMatch(/anyone who follows with their own copy\. Nobody is on your stream\.$/);
  });
  it('closing its tab says that, too', () => {
    const closing = stopQuestion(film, { others: 1 }, true)!;
    expect(closing.yes).toBe('Stop and close');
    expect(closing.lines[1]).toMatch(/closes here too/);
  });
});

describe('before I leave', () => {
  const guest = { code: 'plucky-cedar-5059', others: 2, films: [], heir: null };
  const asha = { name: 'Asha', here: true };
  it('a guest, and whoever is alone, just goes', () => {
    expect(leaveQuestion(guest)).toBeNull();
    expect(leaveQuestion({ ...guest, others: 0, films: [film], heir: asha })).toBeNull();
  });
  it('an owner hears who gets the room', () => {
    const q = leaveQuestion({ ...guest, heir: asha })!;
    expect(q.title).toBe('Leave plucky-cedar-5059?');
    expect(q.lines).toEqual(['Asha becomes the owner of the room.', 'The room stays open for the others.']);
    expect(q.no).toBe('Stay');
    expect(leaveQuestion({ ...guest, heir: { ...asha, here: false } })!.lines[0]).toMatch(/not here right now/);
  });
  it('a sharer hears what stops, for all of their films', () => {
    expect(leaveQuestion({ ...guest, films: [film] })!.lines[0]).toMatch(/^Spirited Evening stops for the 1 person/);
    const both = leaveQuestion({ ...guest, films: [film, { title: 'Lantern Walk.mkv', onStream: 2 }], heir: asha })!;
    expect(both.lines[0]).toMatch(/^Spirited Evening and Lantern Walk stop for the 3 people/);
    expect(both.lines).toHaveLength(3);
  });
});
