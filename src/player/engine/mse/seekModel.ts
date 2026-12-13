import { seekByteFor } from '../duration';
import type { DurationIndex, SeekPoint } from '../duration';
import { estimateSeekByte, insertPoint } from './seekEstimate';
import type { ByteReader } from '../types';

/**
 * The single authority for "how long is it?" and "what byte serves time t?",
 * layering the available knowledge so neither the scrubber nor a seek can ever
 * dead-end (the gap that left the player stuck in the review):
 *   duration = exact mfra  ?? provisional (bitrate × size, refined as we stream)
 *   byteForTime = exact tfra byte (RAP) ?? cached point ?? refined RAP-snapped estimate
 * Every (time,byte) learned from streaming or a prior seek is cached, so repeat
 * and refine seeks reuse it instead of re-scanning.
 */
export class SeekModel {
  #read: ByteReader;
  #size: number;
  #moovEnd: number;
  #trackId: number;
  #timescale: number;
  #index: DurationIndex | null = null;
  #cache: SeekPoint[] = [];
  #provisional: number | null = null;
  #onBetter: (() => void) | null = null;

  constructor(opts: { read: ByteReader; size: number; moovEnd: number; trackId: number; timescale: number }) {
    this.#read = opts.read;
    this.#size = opts.size;
    this.#moovEnd = opts.moovEnd;
    this.#trackId = opts.trackId;
    this.#timescale = opts.timescale;
  }

  /** Best known total duration, or null if nothing is known yet. */
  get durationSeconds(): number | null {
    return this.#index ? this.#index.durationSeconds : this.#provisional;
  }

  /**
   * The furthest time a seek can actually REACH. For the exact index this is the
   * video track's last fragment — which can be earlier than the (max-over-tracks)
   * scrubber duration when a bad mux has a longer audio tail, so a seek into that
   * tail clamps to the last video fragment instead of stalling (F16).
   */
  get seekableEnd(): number {
    if (this.#index && this.#index.seekPoints.length) return this.#index.seekPoints[this.#index.seekPoints.length - 1].timeSeconds;
    return this.durationSeconds ?? 0;
  }

  /** Install the exact mfra index when it resolves (also seeds the cache and re-drives a pending seek). */
  setMfraIndex(index: DurationIndex): void {
    this.#index = index;
    for (const p of index.seekPoints) insertPoint(this.#cache, p);
    this.#onBetter?.();
  }

  /** Record a fragment's (time, byte) and refine the provisional duration (bitrate × size). */
  observeFragment(timeSeconds: number, byteOffset: number): void {
    insertPoint(this.#cache, { timeSeconds, byteOffset });
    if (this.#index || this.#cache.length < 2) return;
    const first = this.#cache[0];
    const last = this.#cache[this.#cache.length - 1];
    const dt = last.timeSeconds - first.timeSeconds;
    const db = last.byteOffset - first.byteOffset;
    if (dt > 0 && db > 0) {
      const bytesPerSecond = db / dt;
      this.#provisional = (this.#size - this.#moovEnd) / bytesPerSecond; // ≈ media bytes / bitrate
    }
  }

  onBetterIndex(cb: () => void): void {
    this.#onBetter = cb;
  }

  /** Byte to begin feeding from to reach `t`. null only if nothing is known yet. */
  async byteForTime(t: number): Promise<number | null> {
    const end = this.seekableEnd;
    const target = end > 0 ? Math.max(0, Math.min(t, end)) : Math.max(0, t);
    if (this.#index) return seekByteFor(this.#index, target);
    const dur = this.durationSeconds;
    if (!dur) return null;
    const r = await estimateSeekByte(this.#read, target, dur, this.#size, this.#moovEnd, this.#trackId, this.#timescale, this.#cache);
    return r ? r.byteOffset : null;
  }
}
