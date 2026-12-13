import { walkBoxes } from './boxes';

/**
 * An already-fragmented MP4 is, by the W3C "ISO BMFF Byte Stream Format", a
 * sequence of media segments (moof+mdat) after an init segment (ftyp+moov) —
 * exactly what MSE's SourceBuffer appends. So we play (and seek) by slicing the
 * file's OWN fragments straight into one SourceBuffer; no transmuxing library.
 *
 * The one catch: MSE FORBIDS a `tfhd` with an absolute `base_data_offset`
 * ("TFHD base-data-offset not allowed by MSE"); it requires movie-fragment-
 * relative addressing (`default-base-is-moof`). `patchMoof` converts a moof to
 * that form generally:
 *   - it reads each traf's real base (its `base_data_offset`, or the moof start
 *     when `default-base-is-moof`/first-track-implicit), so it works whatever
 *     the base is — not only `base == moof_start`;
 *   - it rewrites EVERY traf's `trun` data_offset by `(base − moofStart) − shrink`
 *     (every track's data shifts when any base field is removed), not only the
 *     trafs that carried a base field;
 *   - it returns `null` for shapes it can't safely rewrite (a trun with no
 *     data_offset, multi-track implicit base chaining, a 64-bit moof header), so
 *     the caller falls back to native rather than emit a corrupt segment.
 */

const BASE_DATA_OFFSET = 0x000001;
const DEFAULT_BASE_IS_MOOF = 0x020000;
const TRUN_DATA_OFFSET = 0x000001;

/** Rewrite a moof (at file offset `moofStart`) to be MSE-legal, or null if unsupported. */
export function patchMoof(moof: Uint8Array, moofStart: number): Uint8Array | null {
  const top = walkBoxes(moof)[0];
  if (!top || top.type !== 'moof' || top.headerSize !== 8) return null; // 64-bit moof header unsupported (F18)
  const m = Uint8Array.from(moof);
  const dv = new DataView(m.buffer, m.byteOffset, m.byteLength);

  type Traf = { traf: ReturnType<typeof walkBoxes>[number]; tfhd: ReturnType<typeof walkBoxes>[number]; fb: number; flags: number; base: number; hasBaseField: boolean; truns: ReturnType<typeof walkBoxes> };
  const trafs: Traf[] = [];
  const trafBoxes = walkBoxes(m, 8, m.length).filter((b) => b.type === 'traf');
  for (const traf of trafBoxes) {
    const kids = walkBoxes(m, traf.start + traf.headerSize, traf.start + traf.size);
    const tfhd = kids.find((k) => k.type === 'tfhd');
    if (!tfhd) return null;
    const fb = tfhd.start + tfhd.headerSize; // version(1) + flags(3)
    const flags = dv.getUint32(fb) & 0xffffff;
    const hasBaseField = (flags & BASE_DATA_OFFSET) !== 0;
    let base: number;
    if (hasBaseField) {
      base = dv.getUint32(fb + 8) * 2 ** 32 + dv.getUint32(fb + 12); // 64-bit base_data_offset
    } else if (flags & DEFAULT_BASE_IS_MOOF) {
      base = moofStart;
    } else if (trafBoxes.length === 1) {
      base = moofStart; // single track, implicit base = moof start (spec)
    } else {
      return null; // multi-track implicit base chaining — don't guess; fall back to native
    }
    const truns = kids.filter((k) => k.type === 'trun');
    for (const trun of truns) if (!(dv.getUint32(trun.start + trun.headerSize) & TRUN_DATA_OFFSET)) return null; // need data_offset (F29)
    trafs.push({ traf, tfhd, fb, flags, base, hasBaseField, truns });
  }

  const shrink = trafs.filter((t) => t.hasBaseField).length * 8;

  const removals: number[] = [];
  for (const t of trafs) {
    // Every track's sample data sits after the whole moof, so it shifts earlier by
    // `shrink` when base fields are removed; plus this track's own (base − moofStart).
    const delta = t.base - moofStart - shrink;
    for (const trun of t.truns) {
      const off = trun.start + trun.headerSize + 8; // after version/flags(4) + sample_count(4)
      dv.setInt32(off, dv.getInt32(off) + delta);
    }
    const newFlags = (t.flags & ~BASE_DATA_OFFSET) | DEFAULT_BASE_IS_MOOF;
    m[t.fb + 1] = (newFlags >> 16) & 0xff;
    m[t.fb + 2] = (newFlags >> 8) & 0xff;
    m[t.fb + 3] = newFlags & 0xff;
    if (t.hasBaseField) {
      removals.push(t.fb + 8); // the 8-byte base_data_offset, right after track_ID
      dv.setUint32(t.tfhd.start, t.tfhd.size - 8);
      dv.setUint32(t.traf.start, t.traf.size - 8);
    }
  }
  dv.setUint32(0, dv.getUint32(0) - shrink); // moof size

  let out = m;
  for (const pos of removals.sort((a, b) => b - a)) {
    const next = new Uint8Array(out.length - 8);
    next.set(out.subarray(0, pos));
    next.set(out.subarray(pos + 8), pos);
    out = next;
  }
  return out;
}

/**
 * From `pending` (bytes starting at file offset `pendingStart`), emit each
 * COMPLETE moof + its mdat(s), MSE-rewritten, via `emit`; return bytes consumed.
 * Multiple consecutive mdats are concatenated (W3C allows moof + one-or-more
 * mdat). Stops (leaving bytes unconsumed) on an incomplete fragment or a shape
 * `patchMoof` can't handle — the caller's validation gate should have rejected
 * such files up front; stalling here is a safe backstop (watchdog → fallback).
 */
export function drainFragments(pending: Uint8Array, pendingStart: number, emit: (segment: Uint8Array<ArrayBuffer>, moofFileStart: number, moof: Uint8Array) => void): number {
  const boxes = walkBoxes(pending);
  let consumed = 0;
  let i = 0;
  while (i < boxes.length) {
    const box = boxes[i];
    if (box.start + box.size > pending.length) break; // incomplete
    if (box.type !== 'moof') {
      consumed = box.start + box.size; // styp/sidx/free before a moof — pass through
      i++;
      continue;
    }
    // gather consecutive complete mdats following the moof
    const mdats: ReturnType<typeof walkBoxes> = [];
    let j = i + 1;
    let incomplete = false;
    while (j < boxes.length && boxes[j].type === 'mdat') {
      if (boxes[j].start + boxes[j].size > pending.length) { incomplete = true; break; }
      mdats.push(boxes[j]);
      j++;
    }
    if (incomplete) break; // wait for the mdat to finish streaming
    if (mdats.length === 0) {
      const next = boxes[i + 1];
      if (!next || next.start + next.size > pending.length) break; // wait for the box after the moof
      break; // a non-mdat box directly follows the moof — unsupported shape; stop safely
    }
    const newMoof = patchMoof(pending.subarray(box.start, box.start + box.size), pendingStart + box.start);
    if (newMoof === null) break; // unsupported moof; stop → watchdog/fallback
    const parts = [newMoof, ...mdats.map((d) => pending.subarray(d.start, d.start + d.size))];
    const total = parts.reduce((n, p) => n + p.length, 0);
    const seg = new Uint8Array(total);
    let o = 0;
    for (const p of parts) { seg.set(p, o); o += p.length; }
    emit(seg, pendingStart + box.start, pending.subarray(box.start, box.start + box.size));
    const lastMdat = mdats[mdats.length - 1];
    consumed = lastMdat.start + lastMdat.size;
    i = j;
  }
  return consumed;
}
