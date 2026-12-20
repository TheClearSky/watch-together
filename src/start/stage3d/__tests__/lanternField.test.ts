import { describe, expect, it } from 'vitest';
import { clearance, fade, glow, handsFor, hangLanterns, LIT_ABOVE, LIT_SHARE, sway, wordsAt } from '../lanternField';

const CARD = { x: 110, y: 70, width: 1146, height: 343 };
const ROW = { x: 110, y: 448, width: 1146, height: 46 };

describe('hangLanterns', () => {
  const wide = hangLanterns(1366, 800, [CARD, ROW], false);

  it('hangs sixty on a wide page and eighteen on a narrow one', () => {
    expect(wide).toHaveLength(60);
    expect(hangLanterns(390, 844, [{ x: 0, y: 0, width: 390, height: 430 }], true)).toHaveLength(18);
  });

  it('keeps every one clear of the words, even while it sways', () => {
    for (const lantern of wide) {
      expect(wordsAt(lantern.x, lantern.y, [CARD, ROW], clearance(false))).toBeLessThan(0.3);
      for (let time = 0; time < 60; time += 1) {
        const [dx, dy] = sway(lantern, time);
        expect(Math.hypot(dx, dy)).toBeLessThan(clearance(false) / 2);
      }
    }
  });

  it('gives the same page the same sky', () => {
    expect(hangLanterns(1366, 800, [CARD, ROW], false)).toEqual(wide);
  });

  it('copes with a page that has no room for them', () => {
    expect(hangLanterns(300, 300, [{ x: 0, y: 0, width: 300, height: 300 }], true)).toEqual([]);
  });
});

describe('glow', () => {
  it.each([60, 18, 7, 3])('never lights more than 17 %% of %i at once, and lights some', (count) => {
    let most = 0;
    for (let time = 0; time < 400; time += 0.05) {
      let lit = 0;
      for (let i = 0; i < count; i += 1) if (glow(i, count, time) > LIT_ABOVE) lit += 1;
      most = Math.max(most, lit);
    }
    expect(most).toBeLessThanOrEqual(LIT_SHARE * count);
    expect(most > 0).toBe(handsFor(count) > 0);
  });

  it('comes and goes softly', () => {
    let steepest = 0;
    for (let i = 0; i < 60; i += 1) {
      for (let time = 0; time < 60; time += 1 / 60) steepest = Math.max(steepest, Math.abs(glow(i, 60, time + 1 / 60) - glow(i, 60, time)));
    }
    expect(steepest).toBeLessThan(0.06);
  });
});

describe('wordsAt and fade', () => {
  it('is 1 on a word, 0 far from it', () => {
    expect(wordsAt(600, 200, [CARD], 56)).toBe(1);
    expect(wordsAt(600, CARD.y + CARD.height + 57, [CARD], 56)).toBe(0);
    expect(wordsAt(600, 200, [], 56)).toBe(0);
  });
  it('ends the sky at the fold', () => {
    expect(fade(100, 800)).toBe(1);
    expect(fade(800, 800)).toBe(0);
  });
});
