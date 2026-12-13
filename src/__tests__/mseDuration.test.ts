import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { computeDurationAndIndex, seekByteFor } from '../player/engine/duration';
import type { ByteReader } from '../player/engine/types';

// A real 8s fragmented MP4 (9 fragments, mfra index, no mvhd/mehd duration),
// built from the sample with: -movflags frag_keyframe+empty_moov+default_base_moof -frag_duration 1000000
const buf = new Uint8Array(readFileSync(fileURLToPath(new URL('./fixtures/frag.mp4', import.meta.url))));
const read: ByteReader = (s, e) => Promise.resolve(buf.subarray(s, Math.min(e, buf.length)).slice().buffer);

describe('duration + seek index from mfra', () => {
  it('recovers the real duration and a time→byte seek table', async () => {
    const index = await computeDurationAndIndex(read, buf.length, buf);
    expect(index).not.toBeNull();
    const { durationSeconds, seekPoints } = index!;
    // ffprobe reports 8.133s; exact (last fragment start + last fragment's real length) must match closely.
    expect(durationSeconds).toBeGreaterThan(8.0);
    expect(durationSeconds).toBeLessThan(8.3);
    expect(seekPoints.length).toBe(9); // one per fragment
    // first fragment (video track), byte offset from the fixture dump
    expect(seekPoints[0].byteOffset).toBe(1285);
    // strictly increasing in both time and byte offset
    for (let i = 1; i < seekPoints.length; i++) {
      expect(seekPoints[i].timeSeconds).toBeGreaterThan(seekPoints[i - 1].timeSeconds);
      expect(seekPoints[i].byteOffset).toBeGreaterThan(seekPoints[i - 1].byteOffset);
    }
  });

  it('seekByteFor returns the fragment at or before the target time', async () => {
    const index = (await computeDurationAndIndex(read, buf.length, buf))!;
    const mid = index.seekPoints[4];
    // a time just past the 5th fragment resolves to that fragment's byte
    expect(seekByteFor(index, mid.timeSeconds + 0.01)).toBe(mid.byteOffset);
    // time 0 resolves to the first fragment
    expect(seekByteFor(index, 0)).toBe(index.seekPoints[0].byteOffset);
    // a time past the end clamps to the last fragment
    expect(seekByteFor(index, 999)).toBe(index.seekPoints[index.seekPoints.length - 1].byteOffset);
  });

  it('returns null when there is no mfra (caller seeks by byte estimate instead)', async () => {
    const noMfra = new Uint8Array(readFileSync(fileURLToPath(new URL('./fixtures/frag-nomfra.mp4', import.meta.url))));
    const r: ByteReader = (s, e) => Promise.resolve(noMfra.subarray(s, Math.min(e, noMfra.length)).slice().buffer);
    expect(await computeDurationAndIndex(r, noMfra.length, noMfra)).toBeNull();
  });
});
