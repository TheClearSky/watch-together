import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { walkBoxes } from '../player/engine/boxes';
import { videoTrackInfo } from '../player/engine/duration';
import type { SeekPoint } from '../player/engine/duration';
import { estimateSeekByte, findMoofAtOrAfter } from '../player/engine/mse/seekEstimate';
import type { ByteReader } from '../player/engine/types';

const buf = new Uint8Array(readFileSync(fileURLToPath(new URL('./fixtures/frag-nomfra.mp4', import.meta.url))));
const read: ByteReader = (s, e) => Promise.resolve(buf.subarray(s, Math.min(e, buf.length)).slice().buffer);
const firstMoof = walkBoxes(buf).find((b) => b.type === 'moof')!.start;
const vt = videoTrackInfo(buf)!;

describe('byte-estimate seek (no-mfra fallback)', () => {
  it('finds the first moof by its moof+mfhd signature', async () => {
    expect(await findMoofAtOrAfter(read, 0, buf.length)).toBe(firstMoof);
    expect(await findMoofAtOrAfter(read, firstMoof, buf.length)).toBe(firstMoof);
  });

  it('snaps past a byte to the NEXT real fragment, never into mdat data', async () => {
    const found = await findMoofAtOrAfter(read, firstMoof + 1, buf.length);
    expect(found).not.toBeNull();
    expect(found!).toBeGreaterThan(firstMoof);
    expect(walkBoxes(buf, found!, buf.length)[0].type).toBe('moof');
  });

  it('estimateSeekByte lands on a real fragment at or before the target and caches points', async () => {
    const cache: SeekPoint[] = [];
    const r = await estimateSeekByte(read, 4, 8.13, buf.length, firstMoof, vt.trackId, vt.timescale, cache);
    expect(r).not.toBeNull();
    expect(walkBoxes(buf, r!.byteOffset, buf.length)[0].type).toBe('moof');
    expect(r!.timeSeconds).toBeLessThanOrEqual(4 + 0.001);
    expect(cache.length).toBeGreaterThan(0); // points discovered are cached for reuse
  });

  it('a warm cache serves a nearby seek without scanning (reuses discovered points)', async () => {
    const cache: SeekPoint[] = [];
    await estimateSeekByte(read, 4, 8.13, buf.length, firstMoof, vt.trackId, vt.timescale, cache);
    let reads = 0;
    const counting: ByteReader = (s, e) => { reads++; return read(s, e); };
    await estimateSeekByte(counting, 4, 8.13, buf.length, firstMoof, vt.trackId, vt.timescale, cache);
    expect(reads).toBe(0); // the cached point within tolerance answered it
  });

  it('returns null when the duration is unknown', async () => {
    expect(await estimateSeekByte(read, 4, NaN, buf.length, firstMoof, vt.trackId, vt.timescale, [])).toBeNull();
  });
});
