import { findChild, findChildren, walkBoxes } from './boxes';
import type { Box } from './boxes';
import type { ByteReader } from './types';

/**
 * For a fragmented MP4 whose header carries no total duration, recover BOTH the
 * real duration AND a time→byte seek table from the movie-fragment random-access
 * index (`mfra`/`tfra`) at the end of the file — FFmpeg's "read the last moof"
 * trick, two small reads, no full scan (D-MSE-2a). The seek table is what makes
 * far-seeking land correctly: mp4box.seek() alone only knows fragments it has
 * already parsed, so without this a jump to 2:00:00 returns a junk byte offset.
 */

export type SeekPoint = { timeSeconds: number; byteOffset: number };
export type DurationIndex = { durationSeconds: number; seekPoints: SeekPoint[] };

const MAX_MFRA = 16 * 1024 * 1024; // sanity cap

type TrackInfo = { trackId: number; timescale: number; handler: string | null };

/**
 * Real duration + an exact time→byte seek table from the `mfra` index at the
 * file's end (one small read). Returns null when there is no `mfra` — some
 * re-muxers drop it — and the caller then seeks by byte estimate instead
 * (seekEstimate.ts), using the duration the moov's `mehd`/`mvhd` already gives.
 */
export async function computeDurationAndIndex(read: ByteReader, size: number, head: Uint8Array): Promise<DurationIndex | null> {
  if (size < 16) return null;
  const tracks = readTracks(head);
  const trex = readTrexDefaults(head); // movie-extends default_sample_duration per track (F30)

  const mfraSize = await readMfraSize(read, size);
  if (mfraSize === null) return null;

  const mfraBuf = new Uint8Array(await read(size - mfraSize, size));
  const mfra = walkBoxes(mfraBuf).find((b) => b.type === 'mfra');
  if (!mfra) return null;

  const tfras = findChildren(mfraBuf, mfra, 'tfra').map((b) => parseTfra(mfraBuf, b)).filter((t) => t.entries.length > 0);
  if (tfras.length === 0) return null;
  const timescaleOf = (trackId: number) => tracks.find((t) => t.trackId === trackId)?.timescale ?? 0;

  // DURATION = the longest track's end (exact: last fragment start + that
  // fragment's real length). Tracks can differ — a bad mux can leave the video
  // shorter than the audio — and the scrubber must span the audible whole.
  let durationSeconds = 0;
  for (const tfra of tfras) {
    const ts = timescaleOf(tfra.trackId);
    if (!ts) continue;
    const sorted = [...tfra.entries].sort((a, b) => a.timeTicks - b.timeTicks);
    const last = sorted[sorted.length - 1];
    let tail = await lastFragmentSeconds(read, size, last.moofOffset, tfra.trackId, ts, trex.get(tfra.trackId) ?? 0);
    if (!(tail > 0)) {
      const gaps = sorted.slice(1).map((e, i) => (e.timeTicks - sorted[i].timeTicks) / ts).filter((g) => g > 0).sort((a, b) => a - b);
      tail = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
    }
    durationSeconds = Math.max(durationSeconds, last.timeTicks / ts + tail);
  }

  // SEEK TABLE from the video track (visual seeking); fall back to the densest tfra.
  const videoTrack = tracks.find((t) => t.handler === 'vide');
  const chosen = (videoTrack && tfras.find((t) => t.trackId === videoTrack.trackId)) ?? tfras.reduce((a, b) => (b.entries.length > a.entries.length ? b : a));
  const chosenTs = timescaleOf(chosen.trackId);
  if (!chosenTs || !durationSeconds) return null;
  const seekPoints: SeekPoint[] = chosen.entries
    .map((e) => ({ timeSeconds: e.timeTicks / chosenTs, byteOffset: e.moofOffset }))
    .sort((a, b) => a.timeSeconds - b.timeSeconds);

  return { durationSeconds, seekPoints };
}

/** The byte offset to start feeding from to reach `timeSeconds` (nearest point at or before it). */
export function seekByteFor(index: DurationIndex, timeSeconds: number): number | null {
  const pts = index.seekPoints;
  if (pts.length === 0) return null;
  let chosen = pts[0];
  for (const p of pts) if (p.timeSeconds <= timeSeconds + 0.001) chosen = p; else break;
  return chosen.byteOffset;
}

/** Locate the mfra index size from the `mfro` box near EOF (tolerates trailing padding). */
async function readMfraSize(read: ByteReader, size: number): Promise<number | null> {
  const tailLen = Math.min(size, 4096);
  const tail = new Uint8Array(await read(size - tailLen, size));
  const dv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  for (let p = tail.length - 16; p >= 0; p--) {
    if (tail[p + 4] === 0x6d && tail[p + 5] === 0x66 && tail[p + 6] === 0x72 && tail[p + 7] === 0x6f && dv.getUint32(p) === 16) {
      const mfraSize = dv.getUint32(p + 12);
      if (mfraSize >= 16 && mfraSize <= MAX_MFRA && mfraSize <= size) return mfraSize;
    }
  }
  return null;
}

/** mvex → trex default_sample_duration per track id (used when a fragment specifies none). */
function readTrexDefaults(head: Uint8Array): Map<number, number> {
  const out = new Map<number, number>();
  const moov = walkBoxes(head).find((b) => b.type === 'moov');
  const mvex = moov && findChild(head, moov, 'mvex');
  if (!mvex) return out;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  for (const trex of findChildren(head, mvex, 'trex')) {
    const b = trex.start + trex.headerSize; // version/flags(4) track_ID(4) desc_idx(4) default_sample_duration(4)
    if (b + 16 <= head.length) out.set(view.getUint32(b + 4), view.getUint32(b + 12));
  }
  return out;
}

/** Video track's id + media timescale (for byte-estimate seeking of no-mfra files). */
export function videoTrackInfo(head: Uint8Array): { trackId: number; timescale: number } | null {
  const tracks = readTracks(head);
  const track = tracks.find((t) => t.handler === 'vide') ?? tracks[0];
  return track && track.timescale ? { trackId: track.trackId, timescale: track.timescale } : null;
}

/** The decode time (in media timescale) of the given track's traf in this moof, from its tfdt. */
export function tfdtFor(moof: Uint8Array, trackId: number): number | null {
  const box = walkBoxes(moof)[0];
  if (!box || box.type !== 'moof') return null;
  const dv = new DataView(moof.buffer, moof.byteOffset, moof.byteLength);
  for (const traf of findChildren(moof, box, 'traf')) {
    const tfhd = findChild(moof, traf, 'tfhd');
    if (!tfhd || dv.getUint32(tfhd.start + tfhd.headerSize + 4) !== trackId) continue;
    const tfdt = findChild(moof, traf, 'tfdt');
    if (!tfdt) return null;
    const b = tfdt.start + tfdt.headerSize;
    return moof[b] === 1 ? dv.getUint32(b + 4) * 2 ** 32 + dv.getUint32(b + 8) : dv.getUint32(b + 4);
  }
  return null;
}

/** Length in seconds of the fragment at `moofOffset`, summing its trun sample durations. */
async function lastFragmentSeconds(read: ByteReader, size: number, moofOffset: number, trackId: number, timescale: number, trexDefault: number): Promise<number> {
  if (moofOffset + 16 > size) return 0;
  const hdr = new DataView(await read(moofOffset, moofOffset + 16));
  let moofSize = hdr.getUint32(0);
  if (moofSize === 1) moofSize = hdr.getUint32(8) * 2 ** 32 + hdr.getUint32(12);
  if (moofSize < 8 || moofOffset + moofSize > size) return 0;
  const buf = new Uint8Array(await read(moofOffset, moofOffset + moofSize));
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const moof = walkBoxes(buf)[0];
  if (!moof || moof.type !== 'moof') return 0;
  for (const traf of findChildren(buf, moof, 'traf')) {
    const tfhd = findChild(buf, traf, 'tfhd');
    if (!tfhd) continue;
    let p = tfhd.start + tfhd.headerSize;
    const tfFlags = dv.getUint32(p) & 0xffffff;
    if (dv.getUint32(p + 4) !== trackId) continue;
    let q = p + 8;
    if (tfFlags & 0x000001) q += 8; // base_data_offset
    if (tfFlags & 0x000002) q += 4; // sample_description_index
    let defDur = trexDefault; // movie-extends default; a tfhd default overrides it
    if (tfFlags & 0x000008) { defDur = dv.getUint32(q); q += 4; }
    let total = 0;
    for (const trun of findChildren(buf, traf, 'trun')) {
      let r = trun.start + trun.headerSize;
      const flags = dv.getUint32(r) & 0xffffff;
      const count = dv.getUint32(r + 4);
      r += 8;
      if (flags & 0x000001) r += 4; // data_offset
      if (flags & 0x000004) r += 4; // first_sample_flags
      const per = (flags & 0x000100 ? 4 : 0) + (flags & 0x000200 ? 4 : 0) + (flags & 0x000400 ? 4 : 0) + (flags & 0x000800 ? 4 : 0);
      for (let i = 0; i < count; i++) {
        total += flags & 0x000100 ? dv.getUint32(r) : defDur;
        r += per;
      }
    }
    return timescale ? total / timescale : 0;
  }
  return 0;
}

// ── parsing helpers ───────────────────────────────────────────────────────

type Tfra = { trackId: number; entries: { timeTicks: number; moofOffset: number }[] };

function parseTfra(buf: Uint8Array, box: Box): Tfra {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = box.start + box.headerSize;
  const boxEnd = Math.min(box.start + box.size, buf.length);
  if (p + 16 > boxEnd) return { trackId: 0, entries: [] };
  const version = buf[p];
  const trackId = view.getUint32(p + 4);
  const sizes = view.getUint32(p + 8);
  const trafLen = ((sizes >> 4) & 3) + 1;
  const trunLen = ((sizes >> 2) & 3) + 1;
  const sampleLen = (sizes & 3) + 1;
  const big = version === 1;
  const stride = (big ? 16 : 8) + trafLen + trunLen + sampleLen;
  const declared = view.getUint32(p + 12);
  p += 16;
  // Never trust the declared count: clamp to what the box can actually hold, so a
  // malformed/hostile mfra can't drive reads past the buffer (A5/F7).
  const count = Math.min(declared, Math.max(0, Math.floor((boxEnd - p) / stride)));
  const entries: Tfra['entries'] = [];
  for (let i = 0; i < count; i++) {
    const timeTicks = big ? view.getUint32(p) * 2 ** 32 + view.getUint32(p + 4) : view.getUint32(p);
    p += big ? 8 : 4;
    const moofOffset = big ? view.getUint32(p) * 2 ** 32 + view.getUint32(p + 4) : view.getUint32(p);
    p += big ? 8 : 4;
    p += trafLen + trunLen + sampleLen;
    entries.push({ timeTicks, moofOffset });
  }
  return { trackId, entries };
}

function readTracks(head: Uint8Array): TrackInfo[] {
  const moov = walkBoxes(head).find((b) => b.type === 'moov');
  if (!moov) return [];
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  const out: TrackInfo[] = [];
  for (const trak of findChildren(head, moov, 'trak')) {
    const tkhd = findChild(head, trak, 'tkhd');
    const mdia = findChild(head, trak, 'mdia');
    const mdhd = mdia && findChild(head, mdia, 'mdhd');
    const hdlr = mdia && findChild(head, mdia, 'hdlr');
    if (!tkhd || !mdhd) continue;
    const tkBase = tkhd.start + tkhd.headerSize;
    const trackId = view.getUint32(tkBase + (head[tkBase] === 1 ? 20 : 12));
    const mdBase = mdhd.start + mdhd.headerSize;
    const timescale = view.getUint32(mdBase + (head[mdBase] === 1 ? 20 : 12));
    const handler = hdlr ? String.fromCharCode(...head.subarray(hdlr.start + hdlr.headerSize + 8, hdlr.start + hdlr.headerSize + 12)) : null;
    out.push({ trackId, timescale, handler });
  }
  return out;
}
