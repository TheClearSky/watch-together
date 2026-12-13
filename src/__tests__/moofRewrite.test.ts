import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { walkBoxes } from '../player/engine/boxes';
import { drainFragments, patchMoof } from '../player/engine/moofRewrite';

const buf = new Uint8Array(readFileSync(fileURLToPath(new URL('./fixtures/frag.mp4', import.meta.url))));
const firstMoofBox = walkBoxes(buf).find((b) => b.type === 'moof')!;
const firstMoof = () => buf.subarray(firstMoofBox.start, firstMoofBox.start + firstMoofBox.size);

function trafs(moof: Uint8Array) {
  const dv = new DataView(moof.buffer, moof.byteOffset, moof.byteLength);
  return walkBoxes(moof, 8, moof.length)
    .filter((b) => b.type === 'traf')
    .map((traf) => {
      const tfhd = walkBoxes(moof, traf.start + traf.headerSize, traf.start + traf.size).find((k) => k.type === 'tfhd')!;
      const trun = walkBoxes(moof, traf.start + traf.headerSize, traf.start + traf.size).find((k) => k.type === 'trun')!;
      return {
        tfhdFlags: dv.getUint32(tfhd.start + tfhd.headerSize) & 0xffffff,
        dataOffset: dv.getInt32(trun.start + trun.headerSize + 8),
      };
    });
}

describe('patchMoof — make a moof MSE-legal (movie-fragment-relative)', () => {
  it('clears base_data_offset, sets default-base-is-moof, keeps box sizes consistent, shifts trun offsets by the shrink', () => {
    const original = firstMoof();
    const before = trafs(original);
    expect(before.every((t) => t.tfhdFlags & 0x000001)).toBe(true); // fixture uses absolute base_data_offset

    const patched = patchMoof(original, firstMoofBox.start);
    expect(patched).not.toBeNull();
    const after = trafs(patched!);
    expect(after.every((t) => (t.tfhdFlags & 0x000001) === 0)).toBe(true); // base_data_offset removed
    expect(after.every((t) => t.tfhdFlags & 0x020000)).toBe(true); // default_base_is_moof set
    expect(patched!.length).toBe(original.length - before.length * 8); // 8 bytes dropped per traf

    // base_data_offset == moof_start for this fixture, so every trun shifts by −shrink (= −8·#trafs)
    const shrink = before.length * 8;
    for (let i = 0; i < after.length; i++) expect(after[i].dataOffset).toBe(before[i].dataOffset - shrink);

    // box tree stays internally consistent
    const top = walkBoxes(patched!);
    expect(top.length).toBe(1);
    expect(top[0].start + top[0].size).toBe(patched!.length);
  });

  it('returns null for an unsupported moof (64-bit header)', () => {
    const m = Uint8Array.from(firstMoof());
    new DataView(m.buffer).setUint32(0, 1); // size==1 → 64-bit largesize header
    expect(patchMoof(m, firstMoofBox.start)).toBeNull();
  });

  it('drainFragments emits complete moof+mdat fragments and reports bytes consumed', () => {
    const body = buf.subarray(firstMoofBox.start); // from the first moof onward (the fixture ends before mfra)
    const mfro = new DataView(buf.buffer, buf.byteOffset).getUint32(buf.length - 4);
    const upToMfra = body.subarray(0, buf.length - mfro - firstMoofBox.start);
    const segs: Uint8Array[] = [];
    const consumed = drainFragments(upToMfra, firstMoofBox.start, (s) => segs.push(s));
    expect(segs.length).toBe(9); // 9 fragments in the fixture
    expect(consumed).toBe(upToMfra.length);
    for (const seg of segs) {
      expect(walkBoxes(seg).map((b) => b.type)).toEqual(['moof', 'mdat']);
      const t = trafs(seg);
      expect(t.every((x) => (x.tfhdFlags & 0x000001) === 0)).toBe(true); // every emitted moof is MSE-legal
    }
  });

  it('leaves a trailing incomplete fragment unconsumed', () => {
    const body = buf.subarray(firstMoofBox.start);
    const mfro = new DataView(buf.buffer, buf.byteOffset).getUint32(buf.length - 4);
    const upToMfra = body.subarray(0, buf.length - mfro - firstMoofBox.start);
    const truncated = upToMfra.subarray(0, upToMfra.length - 100); // chop the last mdat
    const consumed = drainFragments(truncated, firstMoofBox.start, () => {});
    expect(consumed).toBeLessThan(truncated.length);
    expect(consumed).toBeGreaterThan(0);
  });
});
