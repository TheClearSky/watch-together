import { descend, findChildren, walkBoxes } from './boxes';

/**
 * Build the MSE codec MIME for an already-fragmented MP4 from its moov, with no
 * external library. Covers the overwhelmingly common web case — H.264 (avc1/
 * avc3) video + AAC (mp4a) audio, muxed, one SourceBuffer. Any track whose
 * codec we can't name returns null, and the caller routes that file to native
 * playback instead (safe — it just loses the fast-start optimisation).
 *
 * Returns e.g. `video/mp4; codecs="avc1.64001f,mp4a.40.2"`.
 */

const SAMPLE_ENTRY_HEADER = 8; // 6 reserved + 2 data_reference_index
const VISUAL_SAMPLE_ENTRY = 70; // fixed VisualSampleEntry fields before child boxes
const AUDIO_SAMPLE_ENTRY = 20; // fixed AudioSampleEntry fields before child boxes

export function codecMime(head: Uint8Array): string | null {
  const moov = walkBoxes(head).find((b) => b.type === 'moov');
  if (!moov) return null;
  const codecs: string[] = [];
  for (const trak of findChildren(head, moov, 'trak')) {
    const stsd = descend(head, trak, ['mdia', 'minf', 'stbl', 'stsd']);
    if (!stsd) continue;
    // stsd payload: version/flags(4) + entry_count(4), then the sample entry boxes.
    const entry = walkBoxes(head, stsd.start + stsd.headerSize + 8, stsd.start + stsd.size)[0];
    if (!entry) return null;
    const name = codecForEntry(head, entry);
    if (!name) return null; // unknown codec → let the caller use native playback
    codecs.push(name);
  }
  return codecs.length ? `video/mp4; codecs="${codecs.join(',')}"` : null;
}

function codecForEntry(head: Uint8Array, entry: ReturnType<typeof walkBoxes>[number]): string | null {
  const hex2 = (n: number) => n.toString(16).padStart(2, '0');
  if (entry.type === 'avc1' || entry.type === 'avc3') {
    // child boxes (incl. avcC) follow the fixed VisualSampleEntry fields
    const avcC = walkBoxes(head, entry.start + entry.headerSize + SAMPLE_ENTRY_HEADER + VISUAL_SAMPLE_ENTRY, entry.start + entry.size).find((b) => b.type === 'avcC');
    if (!avcC) return null;
    const p = avcC.start + avcC.headerSize; // configurationVersion, profile, compat, level
    return `${entry.type}.${hex2(head[p + 1])}${hex2(head[p + 2])}${hex2(head[p + 3])}`;
  }
  if (entry.type === 'mp4a') {
    // child boxes (incl. esds) follow the fixed AudioSampleEntry fields (8 + 20)
    const esds = walkBoxes(head, entry.start + entry.headerSize + SAMPLE_ENTRY_HEADER + AUDIO_SAMPLE_ENTRY, entry.start + entry.size).find((b) => b.type === 'esds');
    const aot = esds ? aacObjectType(head, esds) : null;
    return `mp4a.40.${aot ?? 2}`; // precise AOT when readable; AAC-LC otherwise (the near-universal case)
  }
  return null; // hev1/hvc1/ac-3/opus/… : not named here → native fallback
}

/** AAC audioObjectType from an esds box's AudioSpecificConfig, or null if unreadable. */
function aacObjectType(head: Uint8Array, esds: ReturnType<typeof walkBoxes>[number]): number | null {
  let p = esds.start + esds.headerSize + 4; // past version/flags
  const end = Math.min(esds.start + esds.size, head.length);
  const byte = (): number => (p < end ? head[p++] : -1);
  const skipLen = (): void => {
    for (let n = 0; n < 4; n++) if (!(byte() & 0x80)) break; // expandable length: continue while high bit set
  };
  if (byte() !== 0x03) return null; // ES_Descriptor
  skipLen();
  p += 2; // ES_ID
  const flags = byte();
  if (flags < 0) return null;
  if (flags & 0x80) p += 2;
  if (flags & 0x40) p += head[p] + 1;
  if (flags & 0x20) p += 2;
  if (byte() !== 0x04) return null; // DecoderConfigDescriptor
  skipLen();
  p += 1 + 1 + 3 + 4 + 4; // objectTypeIndication(1) streamType(1) bufferSizeDB(3) maxBitrate(4) avgBitrate(4)
  if (byte() !== 0x05) return null; // DecoderSpecificInfo (AudioSpecificConfig)
  skipLen();
  if (p >= end) return null;
  const b0 = head[p];
  const aot = (b0 >> 3) & 0x1f;
  if (aot === 31) return p + 1 < end ? 32 + ((b0 & 0x7) << 3) + ((head[p + 1] >> 5) & 0x7) : null;
  return aot || null;
}
