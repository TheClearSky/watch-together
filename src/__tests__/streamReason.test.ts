/**
 * Field report (2026-12-12): a phone joining a share was told there was no
 * direct path and to add its own copy, and then the stream started anyway.
 * While the room is still trying, the words must say so and never sound final.
 */
import { describe, expect, it } from 'vitest';
import { streamBlockedReason } from '../share/ShareTab';

const FINAL = /can.t connect directly|no direct link is possible|only a plain retry|impossible/i;

describe('why the Stream button is off', () => {
  it('is null once streaming is possible', () => {
    expect(streamBlockedReason('Asha', true, true, null)).toBeNull();
  });

  it('says it is trying (with no link status yet, waiting, and trying)', () => {
    for (const link of [null, { state: 'waiting' as const, at: 0 }, { state: 'trying' as const, plan: 'birthday', at: 0 }]) {
      const r = streamBlockedReason('Asha', true, false, link);
      expect(r?.trying).toBe(true);
      expect(r?.text).toMatch(/trying to connect to Asha/i);
      expect(r?.text).toMatch(/own copy/);
      expect(r?.text).not.toMatch(FINAL);
    }
  });

  it('a failed attempt the planner calls hopeless still says it keeps trying', () => {
    const r = streamBlockedReason('Asha', true, false, {
      state: 'failed',
      feasible: false,
      reason: 'Both networks are strict with random ports, and the usual way to connect did not work between them. Only a plain retry is left.',
      at: 0,
    });
    expect(r?.trying).toBe(true);
    expect(r?.text).toMatch(/still trying/i);
    expect(r?.text).toMatch(/starts by itself/);
    expect(r?.text).not.toMatch(FINAL);
  });

  it('only a sharer whose browser cannot stream is final', () => {
    const r = streamBlockedReason('Asha', false, false, null);
    expect(r?.trying).toBe(false);
    expect(r?.text).toMatch(/can't stream/);
  });
});
