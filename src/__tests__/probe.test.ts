import { describe, expect, it } from 'vitest';
import { probe } from '../player/engine/probe';
import type { ByteReader } from '../player/engine/types';

// Minimal ISO-BMFF box builders — just enough to exercise the probe's routing.
function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}
function box(type: string, payload: number[]): number[] {
  const size = 8 + payload.length;
  return [...u32(size), ...[...type].map((c) => c.charCodeAt(0)), ...payload];
}
const ftyp = box('ftyp', [...[...'isom'].map((c) => c.charCodeAt(0)), ...u32(0), ...[...'isom'].map((c) => c.charCodeAt(0))]);
// mvhd v0: version+flags(4) creation(4) mod(4) timescale(4) duration(4)
const mvhd = (durSec: number, ts = 1000) => box('mvhd', [0, 0, 0, 0, ...u32(0), ...u32(0), ...u32(ts), ...u32(Math.round(durSec * ts))]);
const trex = box('trex', new Array(24).fill(0));
const mehd = box('mehd', [0, 0, 0, 0, ...u32(1_000_000)]);
const mvex = (withMehd: boolean) => box('mvex', withMehd ? [...trex, ...mehd] : trex);
const moov = (parts: number[][]) => box('moov', parts.flat());
const moof = box('moof', new Array(8).fill(0));
const mdat = box('mdat', new Array(4).fill(0));

function readerFor(bytes: number[]): { read: ByteReader; size: number } {
  const buf = new Uint8Array(bytes);
  return { size: buf.length, read: (s, e) => Promise.resolve(buf.subarray(s, e).slice().buffer) };
}

describe('probe (routing classification)', () => {
  it('normal non-fragmented mp4 with a real duration → native (not fragmented, has duration)', async () => {
    const { read, size } = readerFor([...ftyp, ...moov([mvhd(120)])]);
    expect(await probe(read, size)).toEqual({ container: 'mp4', fragmented: false, hasUsableDuration: true });
  });

  it('fragmented mp4 with NO duration (mvhd=0, no mehd) → the MSE case', async () => {
    const { read, size } = readerFor([...ftyp, ...moov([mvhd(0), mvex(false)]), ...moof, ...mdat]);
    expect(await probe(read, size)).toEqual({ container: 'mp4', fragmented: true, hasUsableDuration: false });
  });

  it('fragmented mp4 with mehd but mvhd=0 → STILL the MSE case (native ignores mehd)', async () => {
    const { read, size } = readerFor([...ftyp, ...moov([mvhd(0), mvex(true)]), ...moof, ...mdat]);
    expect(await probe(read, size)).toEqual({ container: 'mp4', fragmented: true, hasUsableDuration: false });
  });

  it('fragmented mp4 with a real mvhd duration → native (native knows the duration)', async () => {
    const { read, size } = readerFor([...ftyp, ...moov([mvhd(120), mvex(false)]), ...moof, ...mdat]);
    expect(await probe(read, size)).toEqual({ container: 'mp4', fragmented: true, hasUsableDuration: true });
  });

  it('fragmented via mvex even with no top-level moof yet', async () => {
    const { read, size } = readerFor([...ftyp, ...moov([mvhd(0), mvex(false)])]);
    expect((await probe(read, size)).fragmented).toBe(true);
  });

  it('matroska (EBML magic) → never routed to MSE', async () => {
    const { read, size } = readerFor([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02, 0x03, 0x04]);
    const r = await probe(read, size);
    expect(r.container).toBe('matroska');
    expect(r.fragmented).toBe(false);
  });

  it('non-mp4 bytes → other', async () => {
    const { read, size } = readerFor([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect((await probe(read, size)).container).toBe('other');
  });
});
