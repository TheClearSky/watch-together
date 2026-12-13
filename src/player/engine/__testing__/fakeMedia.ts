/**
 * Minimal fakes for MediaSource / SourceBuffer / HTMLVideoElement so the MSE
 * engine can be unit-tested under jsdom (which has no Media Source Extensions).
 * They mirror the parts MseSource touches — enough to drive its lifecycle,
 * feeding, seeking, eviction and teardown deterministically — not a spec
 * implementation. `installFakeMedia()` swaps the globals for one test.
 */

export class FakeTimeRanges {
  constructor(private readonly ranges: [number, number][] = []) {}
  get length(): number {
    return this.ranges.length;
  }
  start(i: number): number {
    return this.ranges[i][0];
  }
  end(i: number): number {
    return this.ranges[i][1];
  }
}

function domError(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

export class FakeSourceBuffer extends EventTarget {
  updating = false;
  appends = 0;
  appendedBytes = 0;
  removes: [number, number][] = [];
  aborts = 0;
  /** Set to a DOMException name to make the next appendBuffer throw it (e.g. 'QuotaExceededError'). */
  failNextAppend: string | null = null;

  appendBuffer(buf: BufferSource): void {
    if (this.updating) throw domError('InvalidStateError');
    if (this.failNextAppend) {
      const name = this.failNextAppend;
      this.failNextAppend = null;
      throw domError(name);
    }
    this.appends++;
    this.appendedBytes += buf.byteLength;
    this.updating = true;
    queueMicrotask(() => {
      this.updating = false;
      this.dispatchEvent(new Event('updateend'));
    });
  }
  remove(start: number, end: number): void {
    this.removes.push([start, end]);
    this.updating = true;
    queueMicrotask(() => {
      this.updating = false;
      this.dispatchEvent(new Event('updateend'));
    });
  }
  abort(): void {
    this.aborts++;
    this.updating = false;
  }
  emitError(): void {
    this.dispatchEvent(new Event('error'));
  }
}

export class FakeMediaSource extends EventTarget {
  static typeSupported = true;
  static isTypeSupported(_type: string): boolean {
    return FakeMediaSource.typeSupported;
  }
  readyState: 'closed' | 'open' | 'ended' = 'closed';
  duration = Number.NaN;
  readonly sourceBuffers: FakeSourceBuffer[] = [];

  addSourceBuffer(_mime: string): FakeSourceBuffer {
    if (this.readyState !== 'open') throw domError('InvalidStateError');
    const sb = new FakeSourceBuffer();
    this.sourceBuffers.push(sb);
    return sb;
  }
  endOfStream(): void {
    this.readyState = 'ended';
  }
  /** Test hook: move to 'open' and fire sourceopen (what the browser does once the element loads the url). */
  open(): void {
    this.readyState = 'open';
    this.dispatchEvent(new Event('sourceopen'));
  }
}

export class FakeVideo extends EventTarget {
  currentTime = 0;
  readyState = 0;
  paused = true;
  error: { code: number } | null = null;
  #buffered: [number, number][] = [];

  setBuffered(ranges: [number, number][]): void {
    this.#buffered = ranges;
  }
  get buffered(): FakeTimeRanges {
    return new FakeTimeRanges(this.#buffered);
  }
  play(): Promise<void> {
    this.paused = false;
    return Promise.resolve();
  }
  emit(type: string): void {
    this.dispatchEvent(new Event(type));
  }
}

/** Swap the globals MseSource constructs; returns the created MediaSources and a restore fn. */
export function installFakeMedia(): { created: FakeMediaSource[]; restore(): void } {
  const created: FakeMediaSource[] = [];
  const g = globalThis as unknown as { MediaSource: unknown; URL: typeof URL };
  const origMS = g.MediaSource;
  const origCreate = URL.createObjectURL;
  const origRevoke = URL.revokeObjectURL;
  class TrackedMediaSource extends FakeMediaSource {
    constructor() {
      super();
      created.push(this);
    }
  }
  g.MediaSource = TrackedMediaSource;
  URL.createObjectURL = (() => 'blob:fake') as typeof URL.createObjectURL;
  URL.revokeObjectURL = (() => undefined) as typeof URL.revokeObjectURL;
  return {
    created,
    restore() {
      g.MediaSource = origMS;
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
    },
  };
}

/** A real File over given bytes (MseSource reads via File.slice().arrayBuffer(), which jsdom supports). */
export function fileFromBytes(bytes: Uint8Array, name = 'test.mp4'): File {
  return new File([bytes as BlobPart], name, { type: 'video/mp4' });
}

/** Resolve all currently-queued microtasks (SourceBuffer updateend cascades). */
export async function settle(times = 5): Promise<void> {
  for (let i = 0; i < times; i++) await Promise.resolve();
}
