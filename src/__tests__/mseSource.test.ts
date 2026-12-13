import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPlaybackSource } from '../player/engine';
import { MseSource } from '../player/engine/mse/MseSource';
import { fileFromBytes, FakeVideo, installFakeMedia } from '../player/engine/__testing__/fakeMedia';
import type { FakeMediaSource } from '../player/engine/__testing__/fakeMedia';

// frag.mp4: fragmented, mvhd=0 → the MSE-routed shape. sample is non-fragmented.
const fragBytes = new Uint8Array(readFileSync(fileURLToPath(new URL('./fixtures/frag.mp4', import.meta.url))));
const fragNoMfra = new Uint8Array(readFileSync(fileURLToPath(new URL('./fixtures/frag-nomfra.mp4', import.meta.url))));
const ebml = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]); // Matroska magic → native

const tick = () => new Promise((r) => setTimeout(r, 0));
async function run(n = 25): Promise<void> {
  for (let i = 0; i < n; i++) await tick();
}

let media: ReturnType<typeof installFakeMedia>;
beforeEach(() => { media = installFakeMedia(); });
afterEach(() => media.restore());

describe('createPlaybackSource routing', () => {
  it('routes a fragmented, no-duration mp4 to MSE', async () => {
    const src = await createPlaybackSource(fileFromBytes(fragBytes));
    expect(src.kind).toBe('mse');
    src.dispose();
  });

  it('routes a non-mp4 (Matroska) to native', async () => {
    const src = await createPlaybackSource(fileFromBytes(ebml, 'x.mkv'));
    expect(src.kind).toBe('native');
    src.dispose();
  });

  it('routes an empty/garbage file to native (never throws)', async () => {
    const src = await createPlaybackSource(fileFromBytes(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0])));
    expect(src.kind).toBe('native');
    src.dispose();
  });
});

describe('MseSource lifecycle & fallback', () => {
  function start(bytes: Uint8Array): { src: MseSource; ms: FakeMediaSource; video: FakeVideo } {
    const src = new MseSource(fileFromBytes(bytes));
    const ms = media.created[media.created.length - 1];
    const video = new FakeVideo();
    src.attach(video as unknown as HTMLVideoElement);
    ms.open(); // fire sourceopen
    return { src, ms, video };
  }

  it('feeds the SourceBuffer once playing (init + fragments appended)', async () => {
    const { src, ms } = start(fragBytes);
    await run();
    expect(ms.sourceBuffers.length).toBe(1);
    expect(ms.sourceBuffers[0].appends).toBeGreaterThan(1); // init + at least one media segment
    src.dispose();
  });

  it('dispose() stops feeding — no append after disposal', async () => {
    const { src, ms } = start(fragBytes);
    await run();
    const sb = ms.sourceBuffers[0];
    const before = sb.appends;
    src.dispose();
    await run();
    expect(sb.appends).toBe(before); // the feed loop + drain listener are gone
  });

  it('dispose() is idempotent', async () => {
    const { src } = start(fragBytes);
    await run();
    expect(() => {
      src.dispose();
      src.dispose();
    }).not.toThrow();
  });

  it('defers an early seek (before duration is known) — never fails to native', async () => {
    // A no-mfra file: duration only becomes known once streaming measures a few
    // fragments. Seeking immediately must DEFER, not fail (the bug that dropped to
    // the native scan). We only assert it does not error; the deferred seek is
    // re-driven once a provisional duration exists.
    const { src, ms, video } = start(fragNoMfra);
    let failed = false;
    src.events.addEventListener('error', () => (failed = true));
    video.currentTime = 4;
    video.emit('seeking'); // before any index/provisional duration
    await run();
    expect(failed).toBe(false);
    expect(ms.sourceBuffers[0]?.appends ?? 0).toBeGreaterThan(0); // still feeding, not dead
    src.dispose();
  });

  it('an unsupported shape dispatches error (→ caller falls back to native)', async () => {
    // A non-fragmented buffer routed straight to MseSource fails the shape gate.
    const notFragmented = new Uint8Array([...ftyp(), ...moovWithVideo()]);
    let reason: string | null = null;
    const src = new MseSource(fileFromBytes(notFragmented));
    src.events.addEventListener('error', (e) => (reason = (e as CustomEvent).detail));
    const ms = media.created[media.created.length - 1];
    src.attach(new FakeVideo() as unknown as HTMLVideoElement);
    ms.open();
    await run();
    expect(reason).not.toBeNull();
  });
});

// ── minimal box builders for the "unsupported shape" case ──
function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}
function box(type: string, payload: number[]): number[] {
  return [...u32(8 + payload.length), ...[...type].map((c) => c.charCodeAt(0)), ...payload];
}
function ftyp(): number[] {
  return box('ftyp', [...[...'isom'].map((c) => c.charCodeAt(0)), ...u32(0), ...[...'isom'].map((c) => c.charCodeAt(0))]);
}
function moovWithVideo(): number[] {
  // moov → mvhd(dur>0) + trak → (tkhd, mdia → (mdhd, hdlr 'vide', minf→stbl→stsd→avc1→avcC))
  const mvhd = box('mvhd', [0, 0, 0, 0, ...u32(0), ...u32(0), ...u32(1000), ...u32(120000)]);
  const avcC = box('avcC', [1, 0x42, 0xc0, 0x1e, 0, 0, 0]);
  const avc1 = box('avc1', [...new Array(78).fill(0), ...avcC]);
  const stsd = box('stsd', [0, 0, 0, 0, ...u32(1), ...avc1]);
  const stbl = box('stbl', stsd);
  const minf = box('minf', stbl);
  const hdlr = box('hdlr', [0, 0, 0, 0, ...u32(0), ...[...'vide'].map((c) => c.charCodeAt(0)), ...new Array(12).fill(0)]);
  const mdhd = box('mdhd', [0, 0, 0, 0, ...u32(0), ...u32(0), ...u32(12800), ...u32(0)]);
  const mdia = box('mdia', [...mdhd, ...hdlr, ...minf]);
  const tkhd = box('tkhd', [0, 0, 0, 0, ...u32(0), ...u32(0), ...u32(1), ...new Array(80).fill(0)]);
  const trak = box('trak', [...tkhd, ...mdia]);
  return box('moov', [...mvhd, ...trak]);
}
