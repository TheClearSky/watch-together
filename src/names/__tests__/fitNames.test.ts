import { describe, expect, it } from 'vitest';
import { fitNames } from '../fitNames';

const fit = (available: number, keep = -1, widths = [100, 100, 100, 100]) => fitNames({ widths, gap: 10, available, moreWidth: 40, keep });

describe('which names fit', () => {
  it('all of them, up to the last pixel', () => {
    expect(fit(430)).toEqual([true, true, true, true]);
  });
  it('one pixel short: the last ones go, and there is room for the +N', () => {
    expect(fit(429)).toEqual([true, true, true, false]);
    expect(fit(370)).toEqual([true, true, true, false]);
    expect(fit(369)).toEqual([true, true, false, false]);
  });
  it('whoever has the remote stays, and somebody before them makes room', () => {
    expect(fit(370, 3)).toEqual([true, true, false, true]);
    expect(fit(260, 3)).toEqual([true, false, false, true]);
  });
  it('a short name does not jump the line', () => {
    expect(fit(220, -1, [100, 200, 20])).toEqual([true, false, false]);
  });
  it('one name is printed however little room there is', () => {
    expect(fit(0)).toEqual([true, false, false, false]);
    expect(fit(0, 2)).toEqual([false, false, true, false]);
  });
  it('nobody', () => {
    expect(fit(100, -1, [])).toEqual([]);
  });
});
