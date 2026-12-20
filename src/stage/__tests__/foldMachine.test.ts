import { describe, expect, it } from 'vitest';
import { chromeVisible } from '../../player/chrome';
import type { ChromeState } from '../../player/chrome';
import { holdsBand, isFolded } from '../foldMachine';
import type { FoldInput } from '../foldMachine';

const resting: FoldInput = { film: true, chrome: false, awake: false, focused: false, popover: 'none', chatOnStrip: true, tour: false };
/** The band with the player it goes with: what the stage does on every change. */
const together = (player: Partial<ChromeState>, band: Partial<FoldInput> = {}) => {
  const input = { ...resting, ...band };
  const chrome = chromeVisible({ awake: false, playing: true, menuOpen: false, handed: false, ...player, kept: holdsBand(input) });
  return { chrome, folded: isFolded({ ...input, chrome }) };
};

describe('the band folds with the player', () => {
  it('folds while the film plays and nobody touches anything', () => {
    expect(together({})).toEqual({ chrome: false, folded: true });
  });
  it('unfolds on a pause', () => {
    expect(together({ playing: false }).folded).toBe(false);
  });
  it('unfolds when the mouse, a tap or a key wakes the player', () => {
    expect(together({ awake: true }).folded).toBe(false);
  });
  it('stays while the player has its settings open, or the remote was just handed over', () => {
    expect(together({ menuOpen: true }).folded).toBe(false);
    expect(together({ handed: true }).folded).toBe(false);
  });
  it('never folds without a film', () => {
    expect(isFolded({ ...resting, film: false })).toBe(false);
  });
});

describe('what holds the band itself, and the player with it', () => {
  it.each([
    ['the mouse over it, or Unfold', { awake: true }],
    ['keyboard focus in it', { focused: true }],
    ['the title menu, the invitation, a sheet', { popover: 'other' }],
    ['a tutorial', { tour: true }],
  ] as [string, Partial<FoldInput>][])('%s', (_what, band) => {
    expect(together({}, band)).toEqual({ chrome: true, folded: false });
  });
});

describe('what does not', () => {
  it('an open chat: you read along while the film runs', () => {
    expect(together({}, { popover: 'chat' })).toEqual({ chrome: false, folded: true });
  });
  it('but it does where the strip has no CHAT for it to point at', () => {
    expect(together({}, { popover: 'chat', chatOnStrip: false }).folded).toBe(false);
  });
});
