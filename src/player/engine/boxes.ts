/**
 * The tiny bit of ISO-BMFF (MP4) box parsing the engine needs, kept separate
 * so probe.ts and duration.ts share one correct walker. Not a general parser —
 * just enough to classify a file and read the few fields we care about. mp4box
 * does the heavy lifting on the MSE path; this stays dependency-free so it can
 * run cheaply for EVERY opened file (routing) without loading mp4box.
 */

export type Box = { type: string; start: number; size: number; headerSize: number };

/**
 * Walk the top-level boxes contained in `buf`. Stops cleanly at a truncated tail.
 * `end` is clamped to the buffer so a caller passing an over-large `start+size`
 * (a truncated/oversized box) can never make a read run past the bytes.
 */
export function walkBoxes(buf: Uint8Array, offset = 0, end = buf.length): Box[] {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const lim = Math.min(end, buf.length);
  const out: Box[] = [];
  let i = Math.max(0, offset);
  while (i + 8 <= lim) {
    let size = view.getUint32(i);
    const type = String.fromCharCode(buf[i + 4], buf[i + 5], buf[i + 6], buf[i + 7]);
    let headerSize = 8;
    if (size === 1) {
      if (i + 16 > lim) break; // 64-bit size we can't read yet
      // 64-bit largesize; JS numbers are safe past any real MP4 (< 2^53).
      size = view.getUint32(i + 8) * 2 ** 32 + view.getUint32(i + 12);
      headerSize = 16;
    } else if (size === 0) {
      size = lim - i; // extends to the end of the buffer/box
    }
    if (size < headerSize) break; // malformed
    out.push({ type, start: i, size, headerSize });
    i += size;
  }
  return out;
}

/** All direct child boxes of `parent`. */
export function findChildren(buf: Uint8Array, parent: Box, type?: string): Box[] {
  const children = walkBoxes(buf, parent.start + parent.headerSize, Math.min(parent.start + parent.size, buf.length));
  return type ? children.filter((b) => b.type === type) : children;
}

/** Find the first child box of the given type within [start+header, start+size). */
export function findChild(buf: Uint8Array, parent: Box, type: string): Box | null {
  return findChildren(buf, parent, type)[0] ?? null;
}

/** Follow a chain of single child boxes, e.g. descend(buf, trak, ['mdia','minf','stbl','stsd']). */
export function descend(buf: Uint8Array, parent: Box, path: string[]): Box | null {
  let node: Box | null = parent;
  for (const type of path) {
    if (!node) return null;
    node = findChild(buf, node, type);
  }
  return node;
}

/** Does any box of `type` appear anywhere under `parent` (shallow scan of its bytes)? */
export function containsType(buf: Uint8Array, parent: Box, type: string): boolean {
  const target = parent.start + parent.size;
  for (const child of walkBoxes(buf, parent.start + parent.headerSize, Math.min(target, buf.length))) {
    if (child.type === type) return true;
    // one level deeper (mvex/mehd sits under moov; trex under mvex)
    for (const g of walkBoxes(buf, child.start + child.headerSize, Math.min(child.start + child.size, buf.length)))
      if (g.type === type) return true;
  }
  return false;
}

/** mvhd → { durationSeconds, timescale }. durationSeconds is 0 when the header says "unknown". */
export function readMvhd(buf: Uint8Array, mvhd: Box): { durationSeconds: number; timescale: number } | null {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const base = mvhd.start + mvhd.headerSize;
  if (base + 1 > buf.length) return null;
  const version = buf[base];
  // after version(1)+flags(3): v0 → creation(4) mod(4) timescale(4) duration(4)
  //                            v1 → creation(8) mod(8) timescale(4) duration(8)
  if (version === 1) {
    if (base + 32 > buf.length) return null; // reads up to base+32 (64-bit duration)
    const timescale = view.getUint32(base + 20);
    const hi = view.getUint32(base + 24);
    const lo = view.getUint32(base + 28);
    const duration = hi * 2 ** 32 + lo;
    return { timescale, durationSeconds: timescale ? duration / timescale : 0 };
  }
  if (base + 20 > buf.length) return null;
  const timescale = view.getUint32(base + 12);
  const duration = view.getUint32(base + 16);
  return { timescale, durationSeconds: timescale ? duration / timescale : 0 };
}

export const EBML_MAGIC = [0x1a, 0x45, 0xdf, 0xa3];
