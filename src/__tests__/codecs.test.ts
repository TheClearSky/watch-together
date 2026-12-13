import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { codecMime } from '../player/engine/codecs';

const buf = new Uint8Array(readFileSync(fileURLToPath(new URL('./fixtures/frag.mp4', import.meta.url))));

describe('codecMime', () => {
  it('builds a muxed H.264 + AAC MIME from the moov', () => {
    const mime = codecMime(buf);
    expect(mime).toMatch(/^video\/mp4; codecs="avc1\.[0-9a-f]{6},mp4a\.40\.2"$/);
  });

  it('returns null when there is no moov', () => {
    expect(codecMime(new Uint8Array([0, 0, 0, 8, 102, 116, 121, 112]))).toBeNull();
  });
});
