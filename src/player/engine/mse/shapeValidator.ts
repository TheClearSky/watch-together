import { walkBoxes } from '../boxes';
import { patchMoof } from '../moofRewrite';

/**
 * Up-front gate: can we safely raw-append this file's fragments to MSE? We prove
 * it on the FIRST fragment — a `moof` immediately followed by an `mdat`, with a
 * `tfhd`/`trun` shape `patchMoof` can rewrite — rather than discover a bad shape
 * mid-stream and emit corrupt segments. A failure routes the file to native
 * playback (the safe degrade), never to a wrong-bytes decode.
 */
export function canRawAppend(firstFragment: Uint8Array, fragmentFileStart: number): { ok: true } | { ok: false; reason: string } {
  const boxes = walkBoxes(firstFragment);
  const mi = boxes.findIndex((b) => b.type === 'moof');
  if (mi < 0) return { ok: false, reason: 'no moof in first fragment' };
  const moof = boxes[mi];
  if (moof.start + moof.size > firstFragment.length) return { ok: false, reason: 'first moof incomplete in probe window' };
  const next = boxes[mi + 1];
  if (!next || next.type !== 'mdat') return { ok: false, reason: 'no mdat after first moof' };
  const patched = patchMoof(firstFragment.subarray(moof.start, moof.start + moof.size), fragmentFileStart + moof.start);
  if (patched === null) return { ok: false, reason: 'unsupported tfhd/trun addressing' };
  return { ok: true };
}
