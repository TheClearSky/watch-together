import { describe, expect, it } from 'vitest';
import { catchUpKicker, catchUpSpoken } from '../CatchUpSlip';
import { arrivalStep } from '../useArrival';

const film = (shareId: string, extra = {}) => ({ shareId, ended: false, lost: false, ...extra });
const step = (extra: Partial<Parameters<typeof arrivalStep>[0]> = {}) => arrivalStep({ inRoom: true, owner: false, settled: false, atRest: true, shares: [film('a'), film('b')], ...extra });

describe('the room’s film opens by itself', () => {
  it('the first one that is on', () => {
    expect(step()).toEqual({ open: 'a' });
    expect(step({ shares: [film('a', { ended: true }), film('b', { lost: true }), film('c')] })).toEqual({ open: 'c' });
  });
  it('waits for one while nothing is on', () => {
    expect(step({ shares: [] })).toBeNull();
  });
  it('once: not again after it was closed', () => {
    expect(step({ settled: true })).toBeNull();
  });
  it('never over something I opened myself, nor later', () => {
    expect(step({ atRest: false })).toBe('settle');
  });
  it('not for the room’s owner, and not outside', () => {
    expect(step({ owner: true })).toBeNull();
    expect(step({ inRoom: false })).toBeNull();
  });
});

it('the slip says only what is so', () => {
  const facts = { code: 'plucky-cedar-5059', sharer: 'Asha', holder: 'Ravi', here: 4 };
  expect(catchUpKicker(facts)).toEqual(['plucky-cedar-5059', 'You’re in', '4 here', 'Ravi has the remote']);
  expect(catchUpSpoken(facts)).toBe('You’re in. Asha is showing a film. Ravi has the remote. 4 here.');
  expect(catchUpSpoken({ ...facts, sharer: null, holder: null })).toBe('You’re in. Nothing is showing yet. 4 here.');
});
