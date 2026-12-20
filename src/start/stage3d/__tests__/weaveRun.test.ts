import { describe, expect, it, vi } from 'vitest';
import { cropToFill, loomFor } from '../roomWeave';
import { createWeaveRun, weaveAt } from '../weaveRun';
import type { WeaveMoment } from '../weaveRun';

function setUp(still = false) {
  const log: string[] = [];
  const moments: WeaveMoment[] = [];
  const run = createWeaveRun({ still, draw: (moment) => moments.push(moment), onRoom: () => log.push('room'), onEnd: (how) => log.push(how) });
  const play = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 60); i += 1) run.advance(1 / 60);
  };
  return { run, log, moments, play };
}

describe('weaveAt', () => {
  it('lets the page go first, weaves, then gives way to the room', () => {
    expect(weaveAt(0, false)).toEqual({ words: 0, rest: 0, card: 0, rules: 0, cloth: 0, shuttle: 0, room: 0 });
    const woven = weaveAt(3.5, false);
    expect(woven).toMatchObject({ words: 1, rest: 1, card: 1, rules: 1, cloth: 1, room: 0 });
    expect(woven.shuttle).toBeGreaterThan(0);
    expect(weaveAt(4.8, false).room).toBe(1);
  });
  it('shows the finished cloth at once when nothing may fly', () => {
    expect(weaveAt(0, true)).toMatchObject({ cloth: 1, shuttle: 0, room: 0 });
    expect(weaveAt(1.8, true).room).toBe(1);
  });
});

describe('createWeaveRun', () => {
  it('calls for the room before it fades to it, and ends once', () => {
    const { run, log, moments, play } = setUp();
    run.start();
    play(4);
    expect(log).toEqual([]);
    expect(run.covering).toBe(true);
    play(0.2);
    expect(log).toEqual(['room']);
    expect(run.covering).toBe(false);
    play(2);
    expect(log).toEqual(['room', 'finished']);
    expect(moments.at(-1)!.room).toBe(1);
  });

  it('skips to the room in a quarter of a second, the page gone and the cloth where it was', () => {
    const { run, log, moments, play } = setUp();
    run.start();
    play(1);
    const cloth = moments.at(-1)!.cloth;
    run.skip();
    run.skip();
    expect(log).toEqual(['room']);
    play(0.1);
    expect(moments.at(-1)).toMatchObject({ words: 1, card: 1, cloth });
    play(0.2);
    expect(log).toEqual(['room', 'skipped']);
  });

  it('a skip while it already fades to the room changes nothing', () => {
    const { run, log, play } = setUp();
    run.start();
    play(4.2);
    run.skip();
    play(1);
    expect(log).toEqual(['room', 'finished']);
  });

  it('skipped before it starts, just shows the room', () => {
    const { run, log, moments } = setUp();
    run.skip();
    run.start();
    expect(log).toEqual(['room', 'skipped']);
    expect(moments).toEqual([]);
  });

  it('cuts to the room at any point, once', () => {
    const { run, log, play } = setUp();
    run.start();
    play(2);
    run.cut();
    run.cut();
    play(5);
    expect(log).toEqual(['room', 'skipped']);
  });

  it('calls nothing after it is cancelled, even from inside onRoom', () => {
    const onEnd = vi.fn();
    const draw = vi.fn();
    const run = createWeaveRun({ still: true, draw, onRoom: () => run.cancel(), onEnd });
    run.start();
    for (let i = 0; i < 200; i += 1) run.advance(1 / 60);
    expect(onEnd).not.toHaveBeenCalled();
    expect(run.state).toBe('ended');
    const drawn = draw.mock.calls.length;
    run.advance(1);
    expect(draw).toHaveBeenCalledTimes(drawn);
  });
});

describe('the loom', () => {
  it('weaves finer on a phone and never more threads than it can draw', () => {
    expect(loomFor({ width: 390, height: 219 }, true).rowGap).toBeLessThan(loomFor({ width: 1366, height: 632 }, false).rowGap);
    for (const size of [{ width: 1366, height: 632 }, { width: 3840, height: 2160 }, { width: 7680, height: 4320 }]) {
      expect(loomFor(size, false).count).toBeLessThanOrEqual(36500);
    }
  });
  it('fills the frame with the middle of the picture', () => {
    expect(cropToFill({ width: 1600, height: 900 }, { width: 160, height: 90 })).toEqual([0, 0, 1, 1]);
    const [x, y, width, height] = cropToFill({ width: 1600, height: 900 }, { width: 900, height: 900 });
    expect([y, height]).toEqual([0, 1]);
    expect(x * 2 + width).toBeCloseTo(1);
    expect(width).toBeCloseTo(9 / 16);
  });
});
