import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepOwnCopy, ownCopyOf } from '../ownCopy';

describe('my own copy, over a reload', () => {
  let kept: Map<string, string>;
  beforeEach(() => {
    kept = new Map();
    vi.stubGlobal('sessionStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is kept per share, with its film', () => {
    keepOwnCopy('a', '10:x');
    keepOwnCopy('b', '20:y');
    keepOwnCopy('a', '30:z');
    expect([ownCopyOf('a'), ownCopyOf('b'), ownCopyOf('c')]).toEqual(['30:z', '20:y', null]);
  });
  it('is forgotten with the way back to the stream', () => {
    keepOwnCopy('a', '10:x');
    keepOwnCopy('b', '20:y');
    keepOwnCopy('a', null);
    expect([ownCopyOf('a'), ownCopyOf('b')]).toEqual([null, '20:y']);
  });
  it('does not grow for ever', () => {
    for (let index = 0; index < 50; index += 1) keepOwnCopy(`share${index}`, 'f');
    expect(ownCopyOf('share0')).toBeNull();
    expect(ownCopyOf('share49')).toBe('f');
    expect([...kept.values()][0].length).toBeLessThan(1000);
  });
  it('broken or refused storage means: not remembered', () => {
    kept.set('watch-together.own-copy', '{"no":1}');
    expect(ownCopyOf('a')).toBeNull();
    vi.stubGlobal('sessionStorage', undefined);
    expect(() => keepOwnCopy('a', 'f')).not.toThrow();
    expect(ownCopyOf('a')).toBeNull();
  });
});
