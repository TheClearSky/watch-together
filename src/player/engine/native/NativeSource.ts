import type { PlaybackSource } from '../types';

/**
 * The default: a plain object URL, exactly today's behaviour. Used for every
 * file that is not a header-less fragmented MP4 (normal MP4s, all MKV) and as
 * the fallback when the MSE path fails. Always works.
 */
export class NativeSource implements PlaybackSource {
  readonly kind = 'native' as const;
  readonly events = new EventTarget();
  readonly url: string;

  constructor(file: File) {
    this.url = URL.createObjectURL(file);
  }

  attach(): void {
    /* native <video> needs no wiring */
  }

  dispose(): void {
    try {
      URL.revokeObjectURL(this.url);
    } catch {
      /* already revoked */
    }
  }
}
