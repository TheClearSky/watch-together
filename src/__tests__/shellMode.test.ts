import { describe, expect, it } from 'vitest';
import { shellMode } from '../app/shellMode';

describe('which page is up', () => {
  it('nothing open, no room: the start page', () => {
    expect(shellMode({ room: 'idle', invited: false, filmOpen: false })).toBe('start');
  });
  it('a film without a room: solo, even with an invitation waiting', () => {
    expect(shellMode({ room: 'idle', invited: false, filmOpen: true })).toBe('solo');
    expect(shellMode({ room: 'idle', invited: true, filmOpen: true })).toBe('solo');
  });
  it('an invite link: the join page', () => {
    expect(shellMode({ room: 'idle', invited: true, filmOpen: false })).toBe('join');
  });
  it('knocking or turned away: the join page', () => {
    for (const room of ['waiting', 'rejected', 'kicked', 'ended', 'error'] as const) expect(shellMode({ room, invited: false, filmOpen: false })).toBe('join');
  });
  it('a film opened while you wait at a door plays; the door is a click away', () => {
    expect(shellMode({ room: 'waiting', invited: false, filmOpen: true })).toBe('solo');
  });
  it('opening a room keeps the page you are on until the room is there', () => {
    expect(shellMode({ room: 'connecting', invited: false, filmOpen: false })).toBe('start');
    expect(shellMode({ room: 'connecting', invited: false, filmOpen: true })).toBe('solo');
    expect(shellMode({ room: 'connecting', invited: true, filmOpen: false })).toBe('join');
  });
  it('in a room: the stage, with or without a film', () => {
    expect(shellMode({ room: 'in-room', invited: false, filmOpen: false })).toBe('stage');
    expect(shellMode({ room: 'in-room', invited: true, filmOpen: true })).toBe('stage');
  });
});
