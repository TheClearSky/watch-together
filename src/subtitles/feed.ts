/**
 * A film's embedded subtitles as a text that only ever grows, so they can be
 * sent on while the file is still being read:
 *
 *   {"track":{"id":"embedded:3","label":"English","codec":"ass","header":…}}
 *   {"lines":[0,[1200,1800,"0,0,Default,,0,0,0,,Hello"],…]}   ← track 0, its next lines
 *   {"fonts":[{"name":"Arial.ttf","size":…,"sha256":…,"chunks":…}]}
 *   {"done":true}
 *
 * One JSON record per line of text. Whoever receives it says how far they
 * are (a position in the text) and gets the rest from there: nothing is sent
 * twice, and a piece that went missing is noticed by its position. The
 * records hold the raw lines, and both sides make the script out of them
 * with the same code, so what a viewer ends up with is what the file has.
 */
import { z } from 'zod';
import type { SubtitleEvent, SubtitleTrack } from '../media/matroskaSubtitles';
import { buildAssScript, eventsToCues } from './assScript';
import { fontManifestSchema, serializeTrack } from './serialize';
import type { FontManifestEntry, SerializedSubtitleTrack } from './serialize';

type FeedTrack = { id: string; label: string; language?: string; codec: 'ass' | 'ssa' | 'srt' | 'vtt'; header?: string };

/** What has been read of a file so far. Lists only ever get longer. */
type SubtitleSource = {
  /** The file it comes from: another one starts another text. */
  file: { name: string; size: number; lastModified: number };
  tracks: readonly (FeedTrack & { number: number })[];
  events: ReadonlyMap<number, readonly SubtitleEvent[]>;
  fonts: readonly { name: string; data: ArrayBuffer }[];
  /** Nothing more will come (the whole file was read, or it has none). */
  done: boolean;
};

const MAX_TRACKS = 64;
const MAX_LINES = 100_000;
const MAX_LINE_CHARS = 1024 * 1024;
/** More text than this is not taken from anybody. */
const MAX_FEED_CHARS = 64 * 1024 * 1024;

const trackSchema = z.object({
  id: z.string().min(1).max(200),
  label: z.string().max(300),
  language: z.string().max(40).optional(),
  codec: z.enum(['ass', 'ssa', 'srt', 'vtt']),
  header: z.string().max(4 * 1024 * 1024).optional(),
});
const lineSchema = z.tuple([z.number().nonnegative(), z.number().nonnegative().nullable(), z.string().max(MAX_LINE_CHARS)]);
const recordSchema = z.union([
  z.object({ track: trackSchema }),
  z.object({ lines: z.tuple([z.number().int().nonnegative().max(MAX_TRACKS - 1)], lineSchema) }),
  z.object({ fonts: fontManifestSchema }),
  z.object({ done: z.literal(true) }),
]);

// ── the sharer's side ─────────────────────────────────────────────────────

/** Writes the text as the file is read. */
class FeedWriter {
  text = '';
  done = false;
  private readonly tracks: number[] = [];
  private readonly written = new Map<number, number>();

  private record(value: z.input<typeof recordSchema>) {
    this.text += `${JSON.stringify(value)}\n`;
  }

  /** Adds what is new since last time (a file read again adds nothing). */
  add(source: Pick<SubtitleSource, 'tracks' | 'events'>) {
    if (this.done) return;
    for (const { number, id, label, language, codec, header } of source.tracks.slice(0, MAX_TRACKS)) {
      if (this.tracks.includes(number)) continue;
      this.tracks.push(number);
      this.record({ track: { id, label: label.slice(0, 300), language: language?.slice(0, 40), codec, header } });
    }
    this.tracks.forEach((number, index) => {
      const events = source.events.get(number) ?? [];
      const from = this.written.get(number) ?? 0;
      if (events.length <= from) return;
      this.written.set(number, events.length);
      const lines = events
        .slice(from)
        .filter((event) => event.text.length <= MAX_LINE_CHARS)
        // A block before the start of the film (possible, if odd) starts with it.
        .map(({ start, duration, text }): z.input<typeof lineSchema> => [Math.max(0, start), duration ?? null, text]);
      if (lines.length > 0) this.record({ lines: [index, ...lines] });
    });
  }

  addFonts(fonts: FontManifestEntry[]) {
    if (!this.done && fonts.length > 0) this.record({ fonts });
  }

  finish() {
    if (this.done) return;
    this.record({ done: true });
    this.done = true;
  }
}

/** A track with its content, made when it is first asked for: a file has ten
 *  of them and one is on show. */
function growingTrack(track: FeedTrack, events: readonly SubtitleEvent[]): SerializedSubtitleTrack {
  const { id, label, language } = track;
  let made: SerializedSubtitleTrack | null = null;
  const whole = () =>
    (made ??= serializeTrack({
      id,
      label,
      language,
      content:
        track.codec === 'ass' || track.codec === 'ssa'
          ? { kind: 'ass', script: buildAssScript(track as Pick<SubtitleTrack, 'codec' | 'header'>, events) }
          : { kind: 'text', cues: eventsToCues(events) },
    }));
  const base = { id, label, ...(language ? { language } : {}) };
  if (track.codec === 'ass' || track.codec === 'ssa') {
    return { ...base, kind: 'ass', get script() { return whole().script; } };
  }
  return { ...base, kind: 'text', get cues() { return whole().cues; } };
}

/** Everything a source has, for someone who takes it only in one go. */
function wholeTracks(source: Pick<SubtitleSource, 'tracks' | 'events'>): SerializedSubtitleTrack[] {
  return source.tracks.map((track) => growingTrack(track, source.events.get(track.number) ?? []));
}

// ── the viewer's side ─────────────────────────────────────────────────────

/** Reads the text as it arrives, in pieces of any length. */
class FeedReader {
  /** How much of the text is here: where the next piece has to begin. */
  at = 0;
  done = false;
  readonly fonts: FontManifestEntry[] = [];
  private rest = '';
  private readonly tracks: { info: FeedTrack; events: SubtitleEvent[]; made: SerializedSubtitleTrack | null }[] = [];

  /**
   * 'gap': text is missing before this piece, ask again from `at`.
   * 'same': nothing new to show. 'more': there is.
   */
  add(at: number, data: string): 'gap' | 'same' | 'more' {
    if (this.done) return 'same';
    if (at > this.at) return 'gap';
    const fresh = data.slice(this.at - at);
    if (fresh.length === 0) return 'same';
    if (this.at + fresh.length > MAX_FEED_CHARS) {
      this.done = true; // what is here stays; no more is taken
      return 'same';
    }
    this.at += fresh.length;
    const records = (this.rest + fresh).split('\n');
    this.rest = records.pop()!;
    for (const record of records) this.read(record);
    return records.length > 0 ? 'more' : 'same';
  }

  private read(text: string) {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      return;
    }
    const parsed = recordSchema.safeParse(value);
    if (!parsed.success) return;
    const record = parsed.data;
    if ('track' in record) {
      if (this.tracks.length < MAX_TRACKS) this.tracks.push({ info: record.track, events: [], made: null });
    } else if ('lines' in record) {
      const [index, ...lines] = record.lines;
      const track = this.tracks[index];
      if (!track) return;
      for (const [start, duration, line] of lines) {
        if (track.events.length >= MAX_LINES) break;
        track.events.push({ track: index, start, duration: duration ?? undefined, text: line });
      }
      track.made = null;
    } else if ('fonts' in record) {
      this.fonts.push(...record.fonts);
    } else {
      this.done = true;
    }
  }

  /** The tracks with the lines known so far. One that has not grown is the
   *  same object as before. */
  list(): SerializedSubtitleTrack[] {
    return this.tracks.map((track) => (track.made ??= growingTrack(track.info, track.events.slice())));
  }
}

export { FeedReader, FeedWriter, wholeTracks };
export type { FeedTrack, SubtitleSource };
