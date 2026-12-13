/**
 * The playback engine's public contracts. The player (VideoPlayer) stops
 * caring HOW a File becomes playable: it asks createPlaybackSource() for a
 * PlaybackSource and gets a url for the <video> plus an attach()/dispose() pair.
 * createPlaybackSource (index.ts) decides native vs MSE from the probe.
 */

/** A cheap classification of a File, from its first ~2 MB head. */
export type ProbeResult = {
  container: 'mp4' | 'matroska' | 'webm' | 'other';
  /** Samples live in moof/mdat fragments (MSE needs this; the slow case is here). */
  fragmented: boolean;
  /** A real total duration is already in the header (only a real mvhd duration counts; mehd does not). */
  hasUsableDuration: boolean;
};

/** A ready-to-play source for one File. */
export interface PlaybackSource {
  /** Object URL for the <video> element's `src` (blob: for native, a MediaSource URL for mse). */
  readonly url: string;
  readonly kind: 'native' | 'mse';
  /** mse wires the element's seeking/buffering; native is a no-op. Call once the element exists. */
  attach(video: HTMLVideoElement): void;
  /** Idempotent teardown: revokes the url, removes every listener/timer, stops feeding. */
  dispose(): void;
  /** 'error' → the source failed and the caller should fall back to native (D-MSE-3a). */
  readonly events: EventTarget;
}

/** Reads bytes [start, end) of the source. For a File: file.slice(start, end).arrayBuffer(). */
export type ByteReader = (start: number, end: number) => Promise<ArrayBuffer>;

export const readerForFile =
  (file: File): ByteReader =>
  (start, end) =>
    file.slice(start, Math.min(end, file.size)).arrayBuffer();
