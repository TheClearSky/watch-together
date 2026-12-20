import { describe, expect, it } from 'vitest';
import { bandWords, lineOfNames, shortKicker, showingPlate } from '../bandModel';
import type { BandFacts } from '../bandModel';

const none: BandFacts = { room: null, door: null, film: null, shownBy: null, over: false, others: [], mineShowing: false };

describe('what the band says', () => {
  it('a film of my own, no room', () => {
    expect(bandWords({ ...none, film: 'Lantern Walk.mkv' })).toEqual({ kicker: ['Just you'], title: 'Lantern Walk' });
  });
  it('the same while I wait at a door', () => {
    const at = (state: 'waiting' | 'closed') => bandWords({ ...none, film: 'Lantern Walk.mkv', door: { state, code: 'plucky-cedar-5059' } }).kicker;
    expect(at('waiting')).toEqual(['Asking to join plucky-cedar-5059']);
    expect(at('closed')).toEqual(['The doors of plucky-cedar-5059 are closed']);
  });
  it('a film the room sees, and who shows it', () => {
    expect(bandWords({ ...none, room: 'plucky-cedar-5059', film: 'Lantern Walk.mkv', shownBy: 'Asha' })).toEqual({
      kicker: ['plucky-cedar-5059', 'Now showing', 'Shown by Asha'],
      title: 'Lantern Walk',
    });
  });
  it('on a phone, who shows it says that it is showing', () => {
    expect(shortKicker(['plucky-cedar-5059', 'Now showing', 'Shown by Asha'])).toEqual(['plucky-cedar-5059', 'Shown by Asha']);
    expect(shortKicker(['plucky-cedar-5059', 'Only you see this film'])).toEqual(['plucky-cedar-5059', 'Only you see this film']);
  });
  it('a film open in a room but not shown says so', () => {
    expect(bandWords({ ...none, room: 'plucky-cedar-5059', film: 'a.mp4' }).kicker).toEqual(['plucky-cedar-5059', 'Only you see this film']);
  });
  it('a showing that ended is not called mine', () => {
    expect(bandWords({ ...none, room: 'plucky-cedar-5059', film: 'a.mp4', over: true }).kicker).toEqual(['plucky-cedar-5059', 'This showing has ended']);
  });
  it('a room with no film on carries the room’s name', () => {
    expect(bandWords({ ...none, room: 'plucky-cedar-5059' })).toEqual({ kicker: ['plucky-cedar-5059', 'Nothing showing yet'], title: 'Plucky Cedar' });
    expect(bandWords({ ...none, room: 'plucky-cedar-5059', others: ['Ravi'] }).kicker[1]).toBe('Ravi is showing a film');
    expect(bandWords({ ...none, room: 'plucky-cedar-5059', others: ['Ravi', 'Dev'] }).kicker[1]).toBe('2 films are showing');
    expect(bandWords({ ...none, room: 'plucky-cedar-5059', mineShowing: true }).kicker[1]).toBe('Your film is still showing');
  });
});

describe('the line of names', () => {
  const person = (id: string, admittedAt: number, owner = false) => ({ id, name: id, seed: 0, owner, me: false, admittedAt });
  it('the owner first, then in the order people came in', () => {
    expect(lineOfNames([person('Ravi', 3), person('Asha', 1), person('Meera', 2, true)]).map((p) => p.id)).toEqual(['Meera', 'Asha', 'Ravi']);
  });
});

it('the showing plate counts the streams', () => {
  expect(showingPlate(0)).toBe('Showing · nobody yet');
  expect(showingPlate(2)).toBe('Showing · 2 on stream');
});
