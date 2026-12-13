import { containsType, EBML_MAGIC, findChild, readMvhd, walkBoxes } from './boxes';
import type { Box } from './boxes';
import type { ByteReader, ProbeResult } from './types';

/**
 * Classify a File to decide routing (native vs MSE) without loading any library.
 * Cheap enough to run for every opened file.
 *
 * The case we route to MSE: a FRAGMENTED mp4 (moof present / moov has mvex) whose
 * header carries NO usable total duration — only a real `mvhd` duration counts,
 * because native Chrome ignores `mehd` for a fragmented file and scans the whole
 * thing anyway (proven by the 2026-10-04 spike + a field file). Everything else
 * (normal MP4 with a duration, all MKV/WebM, non-MP4) routes native.
 */

export const HEAD = 2 * 1024 * 1024;

/** The moov box's end offset if a (possibly head-truncated) moov is present, else null. */
export function moovEndInHead(head: Uint8Array): number | null {
  const moov = walkBoxes(head).find((b) => b.type === 'moov');
  return moov ? moov.start + moov.size : null;
}

/** Synchronous classification over an already-read head (reused downstream — no second read). */
export function classify(head: Uint8Array, size: number): ProbeResult {
  void size;
  if (head.length >= 4 && EBML_MAGIC.every((b, i) => head[i] === b)) {
    return { container: isWebm(head) ? 'webm' : 'matroska', fragmented: false, hasUsableDuration: true };
  }

  const top = walkBoxes(head);
  const isMp4 = top.some((b) => b.type === 'ftyp');
  if (!isMp4) return { container: 'other', fragmented: false, hasUsableDuration: true };

  const moov = top.find((b) => b.type === 'moov') ?? null;
  const fragmented = top.some((b) => b.type === 'moof') || (moov ? containsType(head, moov, 'mvex') : false);

  let hasUsableDuration = false;
  if (moov) {
    const mvhd = findChild(head, moov, 'mvhd');
    const fromMvhd = mvhd ? readMvhd(head, mvhd) : null;
    hasUsableDuration = fromMvhd !== null && fromMvhd.durationSeconds > 0;
  }
  // No moov in the head (moov-at-end fragmented file): no usable duration → MSE.
  return { container: 'mp4', fragmented, hasUsableDuration };
}

/** Read the head and classify (kept for direct/testing use; createPlaybackSource classifies inline). */
export async function probe(read: ByteReader, size: number): Promise<ProbeResult> {
  const head = new Uint8Array(await read(0, Math.min(HEAD, size)));
  return classify(head, size);
}

function isWebm(head: Uint8Array): boolean {
  // "webm" appears in the DocType early in an EBML header; good enough to split
  // WebM (MSE-appendable) from general Matroska for reporting.
  for (let i = 0; i < Math.min(head.length - 4, 256); i++)
    if (head[i] === 0x77 && head[i + 1] === 0x65 && head[i + 2] === 0x62 && head[i + 3] === 0x6d) return true;
  return false;
}

export type { Box };
