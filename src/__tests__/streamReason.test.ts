/**
 * Field report (2026-12-12): a phone joining a share was told there was no
 * direct path and to add its own copy, and then the stream started anyway.
 * While the room is still trying, the words must say so and never sound final.
 */
import { describe, expect, it } from 'vitest';
import type { StreamFacts } from '../share/watchWords';
import { streamWait } from '../share/watchWords';

const FINAL = /can.t connect directly|no direct link is possible|only a plain retry|impossible/i;
const facts: StreamFacts = { name: 'Asha', lost: false, streamable: true, canStream: false, link: null, seconds: 0 };
const said = (patch: Partial<StreamFacts>) => {
  const wait = streamWait({ ...facts, ...patch });
  return { ...wait, text: [wait.line, wait.note, wait.next].filter(Boolean).join(' ') };
};

describe('while there is no picture', () => {
  it('says it is trying (with no link status yet, waiting, and trying), for however long', () => {
    for (const link of [null, { state: 'waiting' as const, at: 0 }, { state: 'trying' as const, plan: 'birthday', at: 0 }])
      for (const seconds of [0, 14, 59, 60, 3600]) {
        const r = said({ link, seconds });
        expect(r.kind).toBe('linking');
        expect(r.trying).toBe(true);
        expect(r.line).toMatch(/trying to connect to Asha/i);
        expect(r.text).toMatch(/own copy/);
        expect(r.text).toMatch(/starts by itself/);
        expect(r.text).not.toMatch(FINAL);
      }
  });

  it('says what to expect: mobile data at first, longer than usual after a minute', () => {
    expect(said({ seconds: 14 }).note).toBe('mobile data can take a minute');
    expect(said({ seconds: 61 }).note).toMatch(/longer than usual, and goes on/);
  });

  it('a failed attempt the planner calls hopeless still says it keeps trying', () => {
    const r = said({
      link: {
        state: 'failed',
        feasible: false,
        reason: 'Both networks are strict with random ports, and the usual way to connect did not work between them. Only a plain retry is left.',
        at: 0,
      },
    });
    expect(r.trying).toBe(true);
    expect(r.line).toMatch(/still trying/i);
    expect(r.text).toMatch(/starts by itself/);
    expect(r.text).not.toMatch(FINAL);
  });

  it('connected, the stream is on its way', () => {
    const r = said({ canStream: true });
    expect(r).toMatchObject({ kind: 'stream', trying: true });
    expect(r.line).toBe('Connecting to Asha’s stream');
  });

  it('with the sharer out of reach it waits for them, whatever else is true', () => {
    for (const canStream of [true, false]) expect(said({ lost: true, canStream })).toMatchObject({ kind: 'lost', trying: true, line: 'Lost contact with Asha' });
  });

  it('only a sharer whose browser cannot stream is final', () => {
    const r = said({ streamable: false });
    expect(r.trying).toBe(false);
    expect(r.line).toMatch(/can.t stream/);
    expect(r.next).toMatch(/own copy/);
  });
});
