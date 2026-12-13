import { walkBoxes } from '../boxes';
import { codecMime } from '../codecs';
import { noopDiag } from '../diag';
import type { Diag } from '../diag';
import { Disposer } from '../disposer';
import { computeDurationAndIndex, tfdtFor, videoTrackInfo } from '../duration';
import { drainFragments } from '../moofRewrite';
import { SeekModel } from './seekModel';
import { canRawAppend } from './shapeValidator';
import type { PlaybackSource } from '../types';
import { readerForFile } from '../types';

/**
 * Plays a header-less fragmented MP4 through Media Source Extensions by appending
 * the file's OWN fragments: `ftyp+moov` as the init segment, then each `moof+mdat`
 * (MSE-legalised by moofRewrite) to ONE SourceBuffer. Duration + seeking come from
 * SeekModel (exact mfra, else a refined/cached byte estimate with a provisional
 * duration). Only a few MB are read before playback; a bounded window keeps memory
 * flat. INVARIANT: any failure — a read rejection, an unsupported shape, a stall,
 * an unresolvable seek — routes through `#fail` to the 'error' event, so the caller
 * always falls back to native and the file always plays (D-MSE-3a).
 */

const HEAD = 2 * 1024 * 1024;
const CHUNK = 1 << 20;
const FIRST_FRAGMENT = 512 * 1024; // enough to validate the first moof+mdat header
const BUFFER_AHEAD = 30; // seconds kept buffered ahead of the playhead
const STALL_MS = 12000; // waiting with no buffered progress this long → fall back
const QUOTA_RETRIES = 3;

export class MseSource implements PlaybackSource {
  readonly kind = 'mse' as const;
  readonly events = new EventTarget();
  readonly url: string;

  #file: File;
  #size: number;
  #diag: Diag;
  #ms: MediaSource;
  #disposer = new Disposer();
  #video: HTMLVideoElement | null = null;
  #sb: SourceBuffer | null = null;
  #queue: BufferSource[] = [];
  #seek: SeekModel | null = null;
  #moovEnd = 0;
  #trackId = -1;
  #timescale = 0;
  #seeking = false;
  #pendingSeek = false;
  #deferredSeek = false; // a seek arrived before any duration/index was known — serve it once ready
  #streamGen = 0;
  #disposed = false;
  #headerDuration = false; // ms.duration already came from the moov (mehd/mvhd) — keep it
  #quotaRetries = 0;
  #stallTimer: ReturnType<typeof setTimeout> | null = null;
  #stallMark = -1;
  #videoReady: Promise<void>;
  #resolveVideo!: () => void;
  #providedHead: Uint8Array | null;

  constructor(file: File, opts: { head?: Uint8Array; onDiag?: Diag } = {}) {
    this.#file = file;
    this.#size = file.size;
    this.#providedHead = opts.head ?? null;
    this.#diag = opts.onDiag ?? noopDiag;
    this.#ms = new MediaSource();
    this.url = URL.createObjectURL(this.#ms);
    this.#disposer.add(() => {
      try {
        URL.revokeObjectURL(this.url);
      } catch {
        /* already revoked */
      }
    });
    this.#videoReady = new Promise<void>((resolve) => (this.#resolveVideo = resolve));
    this.#disposer.add(() => this.#resolveVideo()); // wake a parked #onSourceOpen on dispose (L5)
    this.#disposer.add(() => this.#progress()); // clear a pending stall watchdog on dispose
    this.#ms.addEventListener('sourceopen', () => void this.#guard('sourceopen', () => this.#onSourceOpen()), { once: true });
  }

  attach(video: HTMLVideoElement): void {
    if (this.#video) return; // idempotent across elements (M6)
    this.#video = video;
    this.#resolveVideo();
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.#streamGen++;
    this.#queue.length = 0;
    this.#sb = null;
    this.#disposer.run(); // removes every listener + timer + revokes the url
  }

  #fail(reason: string): void {
    if (this.#disposed) return;
    this.#diag({ phase: 'fail', detail: reason });
    this.dispose(); // clean, atomic teardown
    this.events.dispatchEvent(new CustomEvent('error', { detail: reason }));
  }

  /** Run async work so ANY throw/rejection becomes a clean native fallback. */
  async #guard(label: string, fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      if (!this.#disposed) this.#fail(`${label}: ${String(err)}`);
    }
  }

  async #onSourceOpen(): Promise<void> {
    await this.#videoReady; // attach() may land just after sourceopen fires
    if (this.#disposed) return;
    const read = readerForFile(this.#file);

    let head = this.#providedHead ?? new Uint8Array(await read(0, Math.min(HEAD, this.#size)));
    if (this.#disposed) return;
    let moov = walkBoxes(head).find((b) => b.type === 'moov');
    if (moov && moov.start + moov.size > head.length) {
      head = new Uint8Array(await read(0, moov.start + moov.size)); // moov beyond the 2 MB head (D3)
      moov = walkBoxes(head).find((b) => b.type === 'moov');
    }
    const mime = codecMime(head);
    if (!moov || moov.size < 8 || !mime || !('isTypeSupported' in MediaSource) || !MediaSource.isTypeSupported(mime)) return this.#fail(`unsupported (${mime})`);
    this.#moovEnd = moov.start + moov.size;
    const vt = videoTrackInfo(head);
    this.#trackId = vt?.trackId ?? -1;
    this.#timescale = vt?.timescale ?? 0;
    this.#seek = new SeekModel({ read, size: this.#size, moovEnd: this.#moovEnd, trackId: this.#trackId, timescale: this.#timescale });
    this.#seek.onBetterIndex(() => this.#maybeRedriveSeek(true));

    // Prove the raw-append shape on the first fragment before committing (R2).
    const firstFrag = new Uint8Array(await read(this.#moovEnd, Math.min(this.#moovEnd + FIRST_FRAGMENT, this.#size)));
    if (this.#disposed) return;
    const check = canRawAppend(firstFrag, this.#moovEnd);
    if (!check.ok) return this.#fail(`shape: ${check.reason}`);
    this.#diag({ phase: 'mse-start', detail: { mime, trackId: this.#trackId } });

    const sb = this.#ms.addSourceBuffer(mime);
    this.#sb = sb;
    const v = this.#video!;
    this.#disposer.listen(sb, 'updateend', () => this.#onUpdateEnd());
    this.#disposer.listen(sb, 'error', () => this.#fail('sourcebuffer error'));
    this.#disposer.listen(v, 'error', () => { if (v.error) this.#fail(`media error ${v.error.code}`); });
    this.#disposer.listen(v, 'seeking', () => void this.#guard('seek', () => this.#doSeek()));
    this.#disposer.listen(v, 'waiting', () => this.#armWatchdog());
    this.#disposer.listen(v, 'timeupdate', () => this.#progress());
    this.#disposer.listen(v, 'seeked', () => this.#progress());

    // init segment, then stream fragments from the first moof.
    this.#enqueue(head.slice(0, this.#moovEnd));
    void this.#guard('stream', () => this.#stream(this.#moovEnd));

    // Exact duration + seek table from the mfra (guarded: a parse failure stays on the estimate path).
    void this.#guard('index', async () => {
      const index = await computeDurationAndIndex(read, this.#size, head);
      if (this.#disposed || !index || !this.#seek) return;
      this.#diag({ phase: 'mfra', detail: { points: index.seekPoints.length, dur: index.durationSeconds } });
      this.#seek.setMfraIndex(index);
      this.#applyDuration();
    });
  }

  // ── duration ──────────────────────────────────────────────────────────────
  #captureHeaderDuration(): void {
    // Once the init segment is in, a real mehd/mvhd shows up as a finite ms.duration.
    if (!this.#headerDuration && Number.isFinite(this.#ms.duration) && this.#ms.duration > 0) {
      this.#headerDuration = true;
      this.#diag({ phase: 'duration', detail: { source: 'header', value: this.#ms.duration } });
    }
  }

  #applyDuration(): void {
    if (this.#disposed || this.#headerDuration || this.#ms.readyState !== 'open' || !this.#seek) return;
    const want = this.#seek.durationSeconds;
    if (!want || !Number.isFinite(want)) return;
    if (this.#sb?.updating) return; // try again on the next updateend
    const floor = this.#highestBufferedEnd();
    const value = Math.max(want, floor);
    if (Number.isFinite(this.#ms.duration) && Math.abs(this.#ms.duration - value) < 0.5) return;
    try {
      this.#ms.duration = value;
      this.#diag({ phase: 'duration', detail: { source: this.#seek.durationSeconds === want ? 'index/provisional' : 'clamped', value } });
    } catch {
      /* raced with an append; a later updateend/observe retries */
    }
  }

  #highestBufferedEnd(): number {
    const b = this.#video?.buffered;
    return b && b.length ? b.end(b.length - 1) : 0;
  }

  // ── feeding ───────────────────────────────────────────────────────────────
  #enqueue(buf: BufferSource): void {
    if (this.#disposed) return;
    this.#queue.push(buf);
    this.#drainQueue();
  }

  #onUpdateEnd(): void {
    if (this.#disposed) return;
    this.#captureHeaderDuration();
    this.#drainQueue();
    if (!this.#sb?.updating) this.#applyDuration();
  }

  #drainQueue(): void {
    const sb = this.#sb;
    if (this.#disposed || !sb || sb.updating || this.#queue.length === 0 || this.#ms.readyState !== 'open') return;
    const buf = this.#queue[0];
    try {
      sb.appendBuffer(buf);
      this.#queue.shift();
      this.#quotaRetries = 0;
    } catch (err) {
      if ((err as DOMException).name === 'QuotaExceededError') {
        const v = this.#video;
        const safe = v ? Math.max(0, v.currentTime - 1) : 0; // evict even near the start (F14)
        try {
          if (safe > 0) sb.remove(0, safe);
        } catch {
          /* ignore */
        }
        if (++this.#quotaRetries > QUOTA_RETRIES) this.#fail('quota: cannot make progress');
        // else: a remove's updateend (or lack of space) re-drives; the buffer stays queued
      } else {
        this.#fail(`append failed: ${String(err)}`);
      }
    }
  }

  #bufferedAhead(): number {
    const v = this.#video;
    if (!v) return 0;
    const b = v.buffered;
    for (let i = 0; i < b.length; i++) if (b.start(i) <= v.currentTime + 0.1 && v.currentTime <= b.end(i) + 0.1) return b.end(i) - v.currentTime;
    return 0;
  }

  /** Read forward from `startByte`, emitting each complete fragment; endOfStream at EOF. */
  async #stream(startByte: number): Promise<void> {
    const gen = ++this.#streamGen;
    const read = readerForFile(this.#file);
    let cursor = startByte;
    let pending = new Uint8Array(0);
    let pendingStart = startByte;
    while (gen === this.#streamGen && !this.#disposed && cursor < this.#size) {
      if (this.#bufferedAhead() > BUFFER_AHEAD) {
        await new Promise((r) => setTimeout(r, 200));
        continue;
      }
      const end = Math.min(cursor + CHUNK, this.#size);
      const chunk = new Uint8Array(await read(cursor, end));
      if (gen !== this.#streamGen || this.#disposed) return;
      cursor = end;
      const merged = new Uint8Array(pending.length + chunk.length);
      merged.set(pending);
      merged.set(chunk, pending.length);
      pending = merged;
      const consumed = drainFragments(pending, pendingStart, (seg, moofStart, moof) => {
        this.#enqueue(seg);
        if (this.#seek && this.#timescale) {
          const ticks = tfdtFor(moof, this.#trackId);
          if (ticks !== null) {
            this.#seek.observeFragment(ticks / this.#timescale, moofStart);
            this.#applyDuration();
            this.#maybeRedriveSeek(); // a provisional duration is now known → serve a deferred seek
          }
        }
      });
      if (consumed > 0) {
        pending = pending.slice(consumed);
        pendingStart += consumed;
      } else if (cursor < this.#size) {
        continue; // keep reading to complete a large fragment
      }
    }
    // Forward stream reached the end: signal EOF so the element can reach `ended` cleanly.
    if (gen === this.#streamGen && !this.#disposed && cursor >= this.#size && this.#queue.length === 0) this.#endOfStream();
  }

  #endOfStream(): void {
    if (this.#disposed || this.#ms.readyState !== 'open') return;
    if (this.#sb?.updating) {
      this.#disposer.listen(this.#sb, 'updateend', () => this.#endOfStream(), { once: true });
      return;
    }
    try {
      this.#ms.endOfStream();
      this.#diag({ phase: 'eos' });
    } catch {
      /* already ended / not open */
    }
  }

  // ── seeking ───────────────────────────────────────────────────────────────
  #stalledAtSeek(): boolean {
    const v = this.#video;
    return !!v && v.readyState < 3 /* HAVE_FUTURE_DATA */ && this.#bufferedAhead() < 0.1;
  }

  async #doSeek(): Promise<void> {
    const v = this.#video;
    if (!v || this.#disposed || !this.#seek) return;
    if (this.#seeking) {
      this.#pendingSeek = true;
      return;
    }
    this.#seeking = true;
    try {
      do {
        this.#pendingSeek = false;
        const target = v.currentTime;
        const byte = await this.#seek.byteForTime(target);
        if (this.#disposed) return;
        if (byte === null) {
          // Not unresolvable — just not ready yet (no duration/index). Defer and
          // serve it once streaming yields a provisional duration or the mfra lands;
          // the stall watchdog is the backstop if that never happens (A2/F5/F28).
          this.#deferredSeek = true;
          this.#diag({ phase: 'seek-deferred', detail: { target } });
          return;
        }
        this.#deferredSeek = false;
        this.#diag({ phase: 'seek', detail: { target, byte } });
        this.#streamGen++;
        this.#queue.length = 0;
        try {
          if (this.#sb?.updating) this.#sb.abort();
        } catch {
          /* ignore */
        }
        void this.#guard('stream', () => this.#stream(byte));
      } while (this.#pendingSeek && !this.#disposed);
    } finally {
      this.#seeking = false;
    }
  }

  // ── stall watchdog (universal backstop for every "stuck" path, incl. A3) ──
  #armWatchdog(): void {
    if (this.#disposed || this.#stallTimer) return;
    this.#stallMark = this.#highestBufferedEnd();
    this.#stallTimer = setTimeout(() => {
      this.#stallTimer = null;
      const v = this.#video;
      if (this.#disposed || !v) return;
      const madeProgress = this.#highestBufferedEnd() > this.#stallMark + 0.01 || v.readyState >= 3;
      if (!madeProgress) this.#fail('stall watchdog: no progress');
    }, STALL_MS);
  }

  #progress(): void {
    if (this.#stallTimer) {
      clearTimeout(this.#stallTimer);
      this.#stallTimer = null;
    }
  }

  /**
   * Re-run a seek that was DEFERRED (duration/index wasn't known when the user
   * seeked). `recheckStalled` also re-drives a seek that is stuck — used only when
   * a better (exact mfra) index arrives, not on every observed fragment (which
   * would loop). A deferred seek is re-driven at most once (the flag is cleared).
   */
  #maybeRedriveSeek(recheckStalled = false): void {
    if (this.#disposed || !this.#seek || !this.#seek.durationSeconds) return;
    if (this.#deferredSeek || (recheckStalled && this.#stalledAtSeek())) {
      this.#deferredSeek = false;
      void this.#guard('reseek', () => this.#doSeek());
    }
  }
}
