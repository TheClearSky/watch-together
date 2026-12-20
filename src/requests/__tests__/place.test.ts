import { describe, expect, it } from 'vitest';
import { requestPlace, zoneSpot } from '../place';

describe('where a request is printed', () => {
  const open = { sheet: false, band: true, folded: false, finger: false, credsWidth: 680 };
  it('in the open band, on a slip while it is folded', () => {
    expect(requestPlace(open)).toBe('band');
    expect(requestPlace({ ...open, folded: true })).toBe('slip');
  });
  it('on a slip where the band has no room for it, and for a finger', () => {
    expect(requestPlace({ ...open, credsWidth: 0 })).toBe('slip');
    expect(requestPlace({ ...open, credsWidth: 380 })).toBe('slip');
    expect(requestPlace({ ...open, finger: true })).toBe('slip');
  });
  it('in the sheet that covers all of these', () => {
    expect(requestPlace({ ...open, sheet: true })).toBe('sheet');
    expect(requestPlace({ ...open, sheet: true, folded: true, finger: true })).toBe('sheet');
  });
});

describe('where slips and notices stand', () => {
  const film = { sheet: false, band: true, folded: true, wide: true, popover: false };
  it('above whatever is up', () => {
    expect(zoneSpot(film)).toBe('strip');
    expect(zoneSpot({ ...film, folded: false })).toBe('up');
    expect(zoneSpot({ ...film, band: false, folded: false })).toBe('page');
    expect(zoneSpot({ ...film, sheet: true, folded: false })).toBe('sheet');
    expect(zoneSpot({ ...film, wide: false, under: true, folded: false })).toBe('film');
    expect(zoneSpot({ ...film, wide: false, under: true, sheet: true })).toBe('sheet');
  });
  it('never under a popover', () => {
    expect(zoneSpot({ ...film, folded: false, popover: true })).toBe('beside');
    expect(zoneSpot({ ...film, popover: true })).toBe('strip'); // the strip's chat is on the other side
    expect(zoneSpot({ ...film, wide: false, popover: true })).toBe('top');
  });
});
