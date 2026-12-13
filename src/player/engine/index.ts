import { noopDiag } from './diag';
import type { Diag } from './diag';
import { NativeSource } from './native/NativeSource';
import { MseSource } from './mse/MseSource';
import { classify, HEAD, moovEndInHead } from './probe';
import { readerForFile } from './types';
import type { PlaybackSource, ProbeResult } from './types';

/**
 * The engine's front door. Reads the head once, classifies it, then routes:
 * only the pathological case — a FRAGMENTED mp4 with no usable duration whose
 * codecs MSE supports — goes through MSE; everything else (normal MP4, all MKV)
 * stays on the proven native object-URL path (D-MSE-1a). The head is handed to
 * MseSource so it isn't read twice.
 *
 * On any MSE failure the caller (usePlaybackSource) listens for the source's
 * 'error' event and swaps in a NativeSource, so a file always plays.
 */

const mseSupported = (): boolean => typeof MediaSource !== 'undefined' && typeof MediaSource.isTypeSupported === 'function';

function wantsMse(p: ProbeResult): boolean {
  return mseSupported() && p.container === 'mp4' && p.fragmented && !p.hasUsableDuration;
}

export async function createPlaybackSource(file: File, opts: { onDiag?: Diag } = {}): Promise<PlaybackSource> {
  const onDiag = opts.onDiag ?? noopDiag;
  try {
    const read = readerForFile(file);
    let head = new Uint8Array(await read(0, Math.min(HEAD, file.size)));
    const moovEnd = moovEndInHead(head);
    if (moovEnd !== null && moovEnd > head.length && moovEnd <= file.size) {
      head = new Uint8Array(await read(0, moovEnd)); // cover a moov larger than the 2 MB head (D3/F26)
    }
    const result = classify(head, file.size);
    onDiag({ phase: 'probe', detail: result });
    if (wantsMse(result)) return new MseSource(file, { head, onDiag });
    onDiag({ phase: 'route', detail: 'native' });
    return new NativeSource(file);
  } catch {
    onDiag({ phase: 'route', detail: 'native (probe failed)' });
    return new NativeSource(file); // if we can't even probe, play it the normal way
  }
}

export { NativeSource };
export type { PlaybackSource } from './types';
