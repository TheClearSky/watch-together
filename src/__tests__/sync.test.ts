import { describe, expect, it } from 'vitest';
import { decideCorrection, expectedPosition } from '../sync/driftController';

describe('drift controller', () => {
  const sharer = { playing: true, t: 600, at: 52_500, rate: 1 };

  it('follows the example in driftController.ts: −0.4 s behind → play 5% faster', () => {
    expect(expectedPosition(sharer, 52_600)).toBeCloseTo(600.1, 6);
    const correction = decideCorrection({ sharer, remoteNow: 52_600, position: 599.7, playing: true });
    expect(correction.kind).toBe('nudge');
    if (correction.kind === 'nudge') {
      expect(correction.drift).toBeCloseTo(-0.4, 6);
      expect(correction.playbackRate).toBeCloseTo(1.05, 6);
    }
  });

  it('ahead → play slower; the nudge is proportional below the cap', () => {
    const ahead = decideCorrection({ sharer, remoteNow: 52_600, position: 600.4, playing: true });
    expect(ahead).toMatchObject({ kind: 'nudge', playbackRate: 0.95 });
    const small = decideCorrection({ sharer, remoteNow: 52_600, position: 599.98, playing: true });
    expect(small.kind).toBe('nudge'); // −0.12 s
    if (small.kind === 'nudge') expect(small.playbackRate).toBeCloseTo(1.03, 6);
  });

  it('hysteresis: start above 0.10 s, stop only at 0.04 s', () => {
    const drift = (position: number, nudging: boolean) =>
      decideCorrection({ sharer, remoteNow: 52_600, position, playing: true, nudging }).kind;
    expect(drift(600.03, false)).toBe('none'); // 0.07 s, not nudging yet
    expect(drift(600.03, true)).toBe('nudge'); // 0.07 s while nudging: keep going
    expect(drift(600.13, true)).toBe('none'); // 0.03 s: settled
  });

  it('no second seek inside the cooldown', () => {
    const base = { sharer, remoteNow: 52_600, position: 590, playing: true, lastSeekAt: 1_000 };
    expect(decideCorrection({ ...base, localNow: 2_500 }).kind).toBe('nudge');
    expect(decideCorrection({ ...base, localNow: 3_100 }).kind).toBe('seek');
  });

  it('more than a second off → seek, with the seek-lead added', () => {
    const correction = decideCorrection({ sharer, remoteNow: 52_600, position: 590, playing: true });
    expect(correction).toMatchObject({ kind: 'seek' });
    if (correction.kind === 'seek') expect(correction.to).toBeCloseTo(600.25, 6);
  });

  it('follows the sharer into pause, frame-exact', () => {
    const paused = { playing: false, t: 612.3, at: 60_000, rate: 1 };
    expect(decideCorrection({ sharer: paused, remoteNow: 99_999, position: 615, playing: true })).toEqual({
      kind: 'pause',
      to: 612.3,
    });
    expect(decideCorrection({ sharer: paused, remoteNow: 99_999, position: 612.31, playing: false }).kind).toBe('none');
  });

  it('starts playing when the sharer does', () => {
    const correction = decideCorrection({ sharer, remoteNow: 52_600, position: 600.1, playing: false });
    expect(correction.kind).toBe('play');
  });

  it('respects the sharer playback rate and the media bounds', () => {
    const fast = { playing: true, t: 10, at: 0, rate: 2 };
    expect(expectedPosition(fast, 1_000)).toBe(12);
    const nudge = decideCorrection({ sharer: fast, remoteNow: 1_000, position: 11.8, playing: true });
    expect(nudge.kind).toBe('nudge');
    if (nudge.kind === 'nudge') expect(nudge.playbackRate).toBeCloseTo(2.1, 9);
    const end = decideCorrection({ sharer, remoteNow: 52_600, position: 10, playing: true, duration: 300 });
    if (end.kind === 'seek') expect(end.to).toBe(300);
  });
});
