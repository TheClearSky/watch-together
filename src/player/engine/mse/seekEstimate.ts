import { tfdtFor } from '../duration';
import type { SeekPoint } from '../duration';
import type { ByteReader } from '../types';

/**
 * Far-seek for a fragmented file with no mfra index. A single `(time/duration)×size`
 * guess is wrong under variable bitrate, so we REFINE: find the fragment near the
 * guess, read its real timestamp (tfdt), and binary-search until a fragment lands
 * at/just before the target. Discovered (time,byte) points are returned so the
 * caller can CACHE them (a second nearby seek then needs no scan).
 *
 * A `moof` is located by its signature — 'moof' followed 8 bytes later by its
 * mandatory first child 'mfhd' — specific enough not to false-match inside mdat
 * data. We accept any fragment found: no-mfra files in practice are
 * keyframe-fragmented (each fragment begins at an IDR), so a fragment start is a
 * random-access point; the mfra path, when present, is RAP-exact via tfra.
 *
 * Cost: usually 1–3 small reads; the worst case is bounded by MAX_WINDOWS and the
 * cache (NOT "O(1)" — a cold VBR seek may scan a few windows).
 */

const SCAN = 2 * 1024 * 1024;
const MAX_WINDOWS = 6;
const MAX_MOOF = 4 * 1024 * 1024;
const TOLERANCE = 3; // seconds: close enough; stream forward covers the rest

export type SeekResult = { byteOffset: number; timeSeconds: number };

/** The file offset of the first `moof` box at or after `from`, or null. */
export async function findMoofAtOrAfter(read: ByteReader, from: number, size: number): Promise<number | null> {
  let pos = Math.max(0, Math.min(from, size - 16));
  for (let w = 0; w < MAX_WINDOWS && pos + 16 <= size; w++) {
    const buf = new Uint8Array(await read(pos, Math.min(pos + SCAN, size)));
    let i = buf.indexOf(0x6d); // 'm' of 'mfhd'
    while (i >= 0) {
      // 'mfhd' at i.., and 'moof' at the box 8 bytes before it (moof.start = i-12)
      if (i >= 12 && buf[i + 1] === 0x66 && buf[i + 2] === 0x68 && buf[i + 3] === 0x64 && buf[i - 8] === 0x6d && buf[i - 7] === 0x6f && buf[i - 6] === 0x6f && buf[i - 5] === 0x66) {
        return pos + i - 12;
      }
      i = buf.indexOf(0x6d, i + 1);
    }
    if (pos + SCAN >= size) break;
    pos += SCAN - 16; // overlap so a boundary-straddling moof isn't missed
  }
  return null;
}

/** The decode time (seconds) of the fragment at `offset` from its tfdt, with a size guard (F13). */
async function resolveMoofTime(read: ByteReader, offset: number, total: number, trackId: number, timescale: number): Promise<number | null> {
  if (!timescale || offset + 16 > total) return null;
  const hdr = new DataView(await read(offset, offset + 16));
  if (hdr.byteLength < 16) return null;
  let s = hdr.getUint32(0);
  if (s === 1) s = hdr.getUint32(8) * 2 ** 32 + hdr.getUint32(12);
  if (s < 8 || s > MAX_MOOF || offset + s > total) return null;
  const t = tfdtFor(new Uint8Array(await read(offset, offset + s)), trackId);
  return t === null ? null : t / timescale;
}

/**
 * Byte to begin feeding from to reach `timeSeconds`, refined with real timestamps.
 * Records every discovered point into `cache` (sorted, deduped). Never returns null
 * once any fragment is located — clamps to the nearest earlier one so a seek can't
 * dead-end. Returns null only if the duration is unknown or no fragment is found.
 */
export async function estimateSeekByte(
  read: ByteReader,
  timeSeconds: number,
  durationSeconds: number,
  fileSize: number,
  floor: number,
  trackId: number,
  timescale: number,
  cache: SeekPoint[],
): Promise<SeekResult | null> {
  if (!(durationSeconds > 0)) return null;

  // Seed bounds from the cache (points already known from streaming / prior seeks).
  let lo = floor;
  let hi = fileSize;
  let loT = 0;
  let hiT = durationSeconds;
  for (const p of cache) {
    if (p.timeSeconds <= timeSeconds && p.byteOffset >= lo) { lo = p.byteOffset; loT = p.timeSeconds; }
    if (p.timeSeconds > timeSeconds && p.byteOffset < hi) { hi = p.byteOffset; hiT = p.timeSeconds; }
  }
  if (lo > floor && timeSeconds - loT <= TOLERANCE) return { byteOffset: lo, timeSeconds: loT }; // cached hit, no scan

  let under: SeekResult | null = lo > floor ? { byteOffset: lo, timeSeconds: loT } : null;
  for (let i = 0; i < MAX_WINDOWS; i++) {
    const frac = hiT > loT ? Math.min(0.98, Math.max(0, (timeSeconds - loT) / (hiT - loT))) : 0.5;
    const est = Math.max(floor, Math.min(Math.floor(lo + frac * (hi - lo)), fileSize - 16));
    const moofAt = await findMoofAtOrAfter(read, est, fileSize);
    if (moofAt === null) { hi = Math.max(floor, est - 1); continue; }
    const t = await resolveMoofTime(read, moofAt, fileSize, trackId, timescale);
    if (t === null) return under ?? { byteOffset: moofAt, timeSeconds: 0 };
    insertPoint(cache, { timeSeconds: t, byteOffset: moofAt });
    if (t <= timeSeconds) {
      under = { byteOffset: moofAt, timeSeconds: t };
      if (timeSeconds - t <= TOLERANCE) break;
      lo = moofAt;
      loT = t;
    } else {
      hi = moofAt;
      hiT = t;
    }
    if (hi - lo < 65536) break;
  }
  return under;
}

/** Insert a point keeping `cache` sorted by time and deduped. */
export function insertPoint(cache: SeekPoint[], point: SeekPoint): void {
  if (cache.some((p) => Math.abs(p.byteOffset - point.byteOffset) < 1)) return;
  cache.push(point);
  cache.sort((a, b) => a.timeSeconds - b.timeSeconds);
}
