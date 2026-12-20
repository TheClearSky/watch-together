import { describe, expect, it } from 'vitest';
import { aimAt } from '../aim';
import { noticeMs } from '../noticeTime';

/** Above the strip, bottom left of a 1366 x 800 window. */
const slip = { left: 24, top: 678, right: 520, bottom: 744 };

describe('is the mouse on its way to the slip', () => {
  it('straight down to it, or across to it', () => {
    expect(aimAt(slip, { x: 200, y: 300 }, { x: 200, y: 340 })).toBe('towards');
    expect(aimAt(slip, { x: 900, y: 700 }, { x: 860, y: 700 })).toBe('towards');
    expect(aimAt(slip, { x: 900, y: 300 }, { x: 870, y: 330 })).toBe('towards');
    // a slant over the slip's own width: closer by little, and bound for it all the same
    expect(aimAt(slip, { x: 510, y: 530 }, { x: 489, y: 544 })).toBe('towards');
    expect(aimAt(slip, { x: 30, y: 600 }, { x: 60, y: 610 })).toBe('towards');
  });
  it('away from it, past it, or anywhere else', () => {
    expect(aimAt(slip, { x: 200, y: 340 }, { x: 200, y: 300 })).toBe('elsewhere');
    expect(aimAt(slip, { x: 200, y: 300 }, { x: 260, y: 300 })).toBe('elsewhere');
    expect(aimAt(slip, { x: 900, y: 700 }, { x: 900, y: 740 })).toBe('elsewhere');
    expect(aimAt(slip, { x: 500, y: 600 }, { x: 530, y: 610 })).toBe('elsewhere');
  });
  it('a nudge is not a direction', () => {
    expect(aimAt(slip, { x: 200, y: 300 }, { x: 204, y: 297 })).toBe('still');
  });
});

describe('how long a notice stays', () => {
  it('4 s, or as long as it takes to read', () => {
    expect(noticeMs('Link copied', false)).toBe(4000);
    expect(noticeMs('x'.repeat(100), false)).toBe(6000);
    expect(noticeMs('x'.repeat(900), false)).toBe(12_000);
  });
  it('longer with something to press', () => {
    expect(noticeMs('Asha is showing Lantern Walk', true)).toBe(15_000);
  });
});
