import { describe, expect, it } from 'vitest';
import type { Person } from '../../sheet/peopleModel';
import { castMark } from '../CastRow';

const guest = { id: 'a', name: 'Asha', avatar: null, owner: false, me: false, here: true, letsIn: false, rule: 'inherit' } as unknown as Person;

describe('what is printed at the end of a row', () => {
  it('nothing for a guest like any other', () => expect(castMark(guest, false)).toBe(''));
  it('who runs the room, who shows a film, which one is me', () => {
    expect(castMark({ ...guest, owner: true }, true)).toBe('Owner · Showing');
    expect(castMark({ ...guest, owner: true, me: true }, true)).toBe('Owner · Showing · You');
    expect(castMark({ ...guest, me: true }, false)).toBe('You');
  });
  it('what differs from the rule', () => {
    expect(castMark({ ...guest, letsIn: true }, false)).not.toBe('');
    expect(castMark({ ...guest, rule: 'deny' }, false)).not.toBe('');
    expect(castMark({ ...guest, letsIn: true, me: true }, false)).toBe('You');
  });
});
