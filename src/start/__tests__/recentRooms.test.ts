import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seenFilmBox } from '../filmBox';
import { forgetRoom, noteRoom, readRooms, whenWords, withRoom } from '../recentRooms';

describe('recent rooms', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('puts the room I was in last on top, once', () => {
    noteRoom('quiet-harbor-2210', 1);
    noteRoom('plucky-cedar-5059', 2);
    noteRoom('quiet-harbor-2210', 3);
    expect(readRooms()).toEqual([
      { code: 'quiet-harbor-2210', seen: 3 },
      { code: 'plucky-cedar-5059', seen: 2 },
    ]);
  });
  it('forgets one room and keeps the others', () => {
    noteRoom('quiet-harbor-2210', 1);
    noteRoom('plucky-cedar-5059', 2);
    expect(forgetRoom('plucky-cedar-5059')).toEqual([{ code: 'quiet-harbor-2210', seen: 1 }]);
    expect(readRooms()).toHaveLength(1);
  });
  it('keeps a handful', () => {
    let rooms = withRoom([], 'a', 0);
    for (let i = 1; i < 20; i += 1) rooms = withRoom(rooms, `room-${i}`, i);
    expect(rooms).toHaveLength(6);
    expect(rooms[0].code).toBe('room-19');
  });
  it('reads nothing from storage it cannot trust, and works where there is none', () => {
    for (const text of ['{}', '[{"code":4}]', 'oops', '[null]']) {
      localStorage.setItem('watch-together.recent-rooms', text);
      expect(readRooms(), text).toEqual([]);
    }
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(noteRoom('plucky-cedar-5059', 2)).toHaveLength(1);
  });
});

describe('whenWords', () => {
  const now = new Date(2026, 11, 19, 21, 0).getTime(); // a Saturday
  const at = (...when: [number, number, number, number]) => whenWords(new Date(...when).getTime(), now);
  it('says it as one would', () => {
    expect(at(2026, 11, 19, 1)).toBe('today');
    expect(at(2026, 11, 18, 23)).toBe('yesterday');
    expect(at(2026, 11, 17, 9)).toBe('last Thursday');
    expect(at(2026, 11, 13, 9)).toBe('last Sunday');
    expect(at(2026, 11, 12, 9)).toBe('12 December');
    expect(at(2025, 11, 12, 9)).toBe('12 December 2025');
  });
  it('a clock set back does not make it tomorrow', () => {
    expect(at(2026, 11, 20, 9)).toBe('today');
  });
});

describe('seenFilmBox', () => {
  const paper = { strip: 40, band: 112, bar: 56 };
  it('a wide window: the film fills the height, the band and the bar cover its foot', () => {
    const { frame, share } = seenFilmBox({ width: 1366, height: 800 }, paper, { width: 1920, height: 1080 });
    expect(frame.width).toBeCloseTo(1351.1, 1);
    expect(frame.x).toBeCloseTo(7.4, 1);
    expect(frame.y).toBe(0);
    expect(frame.height).toBe(632);
    expect(share).toBeCloseTo(632 / 760, 5);
  });
  it('a phone: the whole film, in the middle', () => {
    const { frame, share } = seenFilmBox({ width: 390, height: 844 }, { strip: 44, band: 112, bar: 62 }, { width: 1280, height: 720 });
    expect(frame).toMatchObject({ x: 0, width: 390 });
    expect(frame.height).toBeCloseTo(219.4, 1);
    expect(frame.y).toBeCloseTo(290.3, 1);
    expect(share).toBe(1);
  });
  it('never less than nothing', () => {
    expect(seenFilmBox({ width: 600, height: 120 }, paper, { width: 16, height: 9 }).frame.height).toBe(0);
  });
});
