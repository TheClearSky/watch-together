import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFilmFirst, filmFirstStep, IDLE } from '../filmFirst';
import type { FilmFailure, FilmFirstPorts, FilmFirstState, PickedFilm } from '../filmFirst';

const film = (name = 'Lantern Walk.mkv'): PickedFilm => ({ tabId: `opened:${name}`, name, read: () => Promise.reject(new Error('not read here')) });

/** Ports that write down the order they were called in. */
function rig(overrides: Partial<FilmFirstPorts> = {}) {
  const calls: string[] = [];
  const acts: FilmFirstPorts = {
    check: async () => null,
    openRoom: async () => 'made',
    closeRoom: () => {},
    openFilm: async () => {},
    share: async () => ({ streams: true }),
    ...overrides,
  };
  const noted = (name: string) => void calls.push(name);
  const clock = { now: 10_000 };
  const machine = createFilmFirst(
    {
      check: (...args) => (noted('check'), acts.check(...args)),
      openRoom: () => (noted('openRoom'), acts.openRoom()),
      closeRoom: () => (noted('closeRoom'), acts.closeRoom()),
      openFilm: (...args) => (noted('openFilm'), acts.openFilm(...args)),
      share: (...args) => (noted('share'), acts.share(...args)),
    },
    { slowMs: 1000, now: () => clock.now },
  );
  const steps: string[] = [];
  machine.subscribe(() => {
    const state = machine.getState();
    steps.push('slow' in state && state.slow ? `${state.step} slow` : state.step);
  });
  return { machine, calls, steps, clock };
}

/** A promise settled by hand. */
function later<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('film first', () => {
  it('checks, opens the room, opens the film, shows it, in that order', async () => {
    const { machine, calls, steps } = rig();
    await machine.pick('start', async () => film());
    await settle();
    expect(calls).toEqual(['check', 'openRoom', 'openFilm', 'share']);
    expect(steps).toEqual(['checking', 'opening', 'sharing', 'shown']);
    expect(machine.getState()).toMatchObject({ step: 'shown', streams: true });
  });

  it('a cancelled picker changes nothing', async () => {
    const { machine, calls, steps } = rig();
    await machine.pick('start', async () => null);
    await settle();
    expect([calls, steps]).toEqual([[], []]);
  });

  it.each<[string, FilmFailure]>([
    ['no decoder', { kind: 'unplayable', soundOnly: false }],
    ['only its sound', { kind: 'unplayable', soundOnly: true }],
  ])('makes no room around a film that cannot be played (%s)', async (_name, why) => {
    const { machine, calls } = rig({ check: async () => why });
    machine.show(film(), 'start');
    await settle();
    expect(calls).toEqual(['check']);
    expect(machine.getState()).toMatchObject({ step: 'failed', why, film: { name: 'Lantern Walk.mkv' } });
  });

  it('says when the file cannot be read', async () => {
    const { machine, calls } = rig({ check: () => Promise.reject(new Error('the file has moved')) });
    machine.show(film(), 'start');
    await settle();
    expect(calls).toEqual(['check']);
    expect(machine.getState()).toMatchObject({ step: 'failed', why: { kind: 'unreadable', message: 'the file has moved' } });
  });

  it('keeps the film when the room fails, and tries again with it', async () => {
    let refuse = true;
    const { machine, calls } = rig({
      openRoom: async () => {
        if (refuse) throw new Error('no keys');
        return 'made';
      },
    });
    machine.show(film(), 'start');
    await settle();
    expect(machine.getState()).toMatchObject({ step: 'failed', why: { kind: 'room', message: 'no keys' }, film: { name: 'Lantern Walk.mkv' } });
    expect(calls).toEqual(['check', 'openRoom']);
    refuse = false;
    machine.retry();
    await settle();
    expect(machine.getState().step).toBe('shown');
  });

  it('says so when the room is slow, and still goes on when it comes', async () => {
    const room = later<'made'>();
    const { machine, steps } = rig({ openRoom: () => room.promise });
    machine.show(film(), 'start');
    await vi.advanceTimersByTimeAsync(1001);
    expect(machine.getState()).toMatchObject({ step: 'opening', slow: true });
    room.resolve('made');
    await settle();
    expect(steps).toEqual(['checking', 'opening', 'opening slow', 'sharing', 'shown']);
  });

  it('says so when the film is slow to open', async () => {
    const { machine } = rig({ check: () => new Promise(() => {}) });
    machine.show(film(), 'start');
    await vi.advanceTimersByTimeAsync(1001);
    expect(machine.getState()).toMatchObject({ step: 'checking', slow: true });
  });

  it('says so when I may not show films in this room, and leaves the room alone', async () => {
    const { machine, calls } = rig({ openRoom: async () => 'already', share: async () => ({ kind: 'not-allowed' }) });
    machine.show(film(), 'room');
    await settle();
    expect(machine.getState()).toMatchObject({ step: 'failed', why: { kind: 'not-allowed' } });
    expect(calls).not.toContain('closeRoom');
  });

  it('knows a browser that cannot stream before anyone is invited', async () => {
    const { machine } = rig({ share: async () => ({ streams: false }) });
    machine.show(film(), 'start');
    await settle();
    expect(machine.getState()).toMatchObject({ step: 'shown', streams: false });
  });

  it('opens one picker for a double click', async () => {
    const { machine, clock } = rig();
    const choose = vi.fn(async () => null);
    void machine.pick('start', choose);
    clock.now += 250;
    void machine.pick('start', choose);
    expect(choose).toHaveBeenCalledTimes(1);
    clock.now += 1000;
    void machine.pick('start', choose);
    expect(choose).toHaveBeenCalledTimes(2);
  });

  it('a press right after the picker has closed opens it again', async () => {
    const { machine, clock } = rig();
    const choose = vi.fn(async () => null);
    await machine.pick('start', choose);
    clock.now += 50;
    await machine.pick('start', choose);
    expect(choose).toHaveBeenCalledTimes(2);
  });

  it('takes a double click on a recent film once', async () => {
    const { machine, calls } = rig({ check: () => new Promise(() => {}) });
    machine.show(film(), 'start');
    machine.show(film(), 'start');
    await settle();
    expect(calls).toEqual(['check']);
  });

  it('follows the film picked last, and ignores the older one', async () => {
    const first = later<null>();
    const { machine, calls } = rig({ check: (picked) => (picked.name === 'Paper Moon.mp4' ? Promise.resolve(null) : first.promise) });
    machine.show(film(), 'start');
    machine.show(film('Paper Moon.mp4'), 'start');
    await settle();
    first.resolve(null);
    await settle();
    expect(machine.getState()).toMatchObject({ step: 'shown', film: { name: 'Paper Moon.mp4' } });
    expect(calls.filter((call) => call === 'share')).toHaveLength(1);
  });

  it('an older film that fails says nothing about the new one', async () => {
    const first = later<FilmFailure>();
    const { machine } = rig({ check: (picked) => (picked.name === 'Paper Moon.mp4' ? Promise.resolve(null) : first.promise) });
    machine.show(film(), 'start');
    machine.show(film('Paper Moon.mp4'), 'start');
    await settle();
    first.resolve({ kind: 'unplayable', soundOnly: false });
    await settle();
    expect(machine.getState().step).toBe('shown');
  });

  it('goes on with the first film when the second picker is cancelled', async () => {
    const check = later<null>();
    const { machine, clock } = rig({ check: () => check.promise });
    machine.show(film(), 'start');
    clock.now += 5000;
    await machine.pick('start', async () => null);
    check.resolve(null);
    await settle();
    expect(machine.getState()).toMatchObject({ step: 'shown', film: { name: 'Lantern Walk.mkv' } });
  });

  it('gives up the room it was opening when I cancel, and shows nothing afterwards', async () => {
    const room = later<'made'>();
    const { machine, calls } = rig({ openRoom: () => room.promise });
    machine.show(film(), 'start');
    await settle();
    machine.cancel();
    room.resolve('made');
    await settle();
    expect(calls).toEqual(['check', 'openRoom', 'closeRoom']);
    expect(machine.getState()).toBe(IDLE);
  });

  it('cancelling while the film is checked makes no room', async () => {
    const check = later<null>();
    const { machine, calls } = rig({ check: () => check.promise });
    machine.show(film(), 'start');
    machine.cancel();
    check.resolve(null);
    await settle();
    expect(calls).toEqual(['check']);
  });

  it('leaves an open room alone when I go elsewhere before the film is shown', async () => {
    const share = later<{ streams: boolean }>();
    const { machine, calls } = rig({ openRoom: async () => 'already', share: () => share.promise });
    machine.show(film(), 'room');
    await settle();
    machine.cancel();
    expect(calls).not.toContain('closeRoom');
  });

  it('a film that is already playing is not opened a second time to check it', async () => {
    const { machine, calls, steps } = rig();
    machine.show(film(), 'film');
    await settle();
    expect(calls).toEqual(['openRoom', 'openFilm', 'share']);
    expect(steps).toEqual(['opening', 'sharing', 'shown']);
  });

  it('events that do not belong to a step change nothing', () => {
    const shown: FilmFirstState = { step: 'shown', film: film(), origin: 'start', streams: true };
    for (const state of [IDLE, shown])
      for (const event of [{ type: 'playable' }, { type: 'room-open' }, { type: 'slow' }, { type: 'retry' }, { type: 'failed', why: { kind: 'not-shown' } }] as const)
        expect(filmFirstStep(state, event)).toBe(state);
  });
});
