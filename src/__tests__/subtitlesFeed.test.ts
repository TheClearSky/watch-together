import { describe, expect, it } from 'vitest';
import type { SubtitleEvent } from '../media/matroskaSubtitles';
import { cueChanges } from '../subtitles/cueChanges';
import { FeedReader, FeedWriter, wholeTracks } from '../subtitles/feed';

const tracks = [
  { number: 3, id: 'embedded:3', label: 'English', codec: 'ass' as const },
  { number: 7, id: 'embedded:7', label: 'हिन्दी', language: 'hi', codec: 'srt' as const },
];
const event = (track: number, start: number, text: string, duration: number | undefined = 500): SubtitleEvent => ({ track, start, duration, text });
const all = new Map([
  [3, [event(3, 2000, '1,0,Default,,0,0,0,,b\u2028"x"\\N'), event(3, 1000, '0,0,Default,,0,0,0,,a', undefined), event(3, 9000, '2,0,Default,,0,0,0,,end', undefined)]],
  [7, [event(7, 100, 'नमस्ते 👋\nदो'), event(7, 5000, 'x')]],
]);

describe('the growing text of a film’s subtitles', () => {
  it('cut anywhere, it gives the same tracks as the file', () => {
    const writer = new FeedWriter();
    writer.add({ tracks, events: new Map([[3, all.get(3)!.slice(0, 1)]]) });
    writer.add({ tracks, events: all });
    writer.add({ tracks, events: all });
    writer.finish();
    for (const step of [1, 7, 64, 100_000]) {
      const reader = new FeedReader();
      for (let at = 0; at < writer.text.length; at += step) reader.add(at, writer.text.slice(at, at + step));
      expect(reader.done).toBe(true);
      expect(JSON.parse(JSON.stringify(reader.list()))).toEqual(JSON.parse(JSON.stringify(wholeTracks({ tracks, events: all }))));
    }
  });

  it('takes a piece it half knows, and says when one is missing', () => {
    const writer = new FeedWriter();
    writer.add({ tracks, events: all });
    const reader = new FeedReader();
    const { text } = writer;
    reader.add(0, text.slice(0, 50));
    expect(reader.add(60, text.slice(60))).toBe('gap');
    expect(reader.at).toBe(50);
    expect(reader.add(0, text.slice(0, 30))).toBe('same');
    expect(reader.add(20, text.slice(20))).toBe('more');
    expect(reader.list().map((track) => track.id)).toEqual(['embedded:3', 'embedded:7']);
    expect(reader.at).toBe(text.length);
  });

  it('a track that did not grow stays the same object', () => {
    const writer = new FeedWriter();
    const reader = new FeedReader();
    writer.add({ tracks, events: all });
    reader.add(0, writer.text);
    const before = reader.list();
    const at = writer.text.length;
    writer.add({ tracks, events: new Map(all).set(7, [...all.get(7)!, event(7, 6000, 'more')]) });
    reader.add(at, writer.text.slice(at));
    const after = reader.list();
    expect(after[0]).toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    expect(after[1].cues).toHaveLength(3);
    expect(before[1].cues).toHaveLength(2);
  });

  it('passes over what it cannot read', () => {
    const reader = new FeedReader();
    reader.add(0, 'nonsense\n{"later":1}\n{"lines":[5,[0,1,"no such track"]]}\n{"track":{"id":"a","label":"A","codec":"srt"}}\n');
    expect(reader.list().map((track) => track.id)).toEqual(['a']);
  });
});

describe('cues on show', () => {
  const shown = (start: number, end: number, text: string) => ({ startTime: start, endTime: end, text });
  it('only what changed is touched', () => {
    const here = [shown(1, 2, 'a'), shown(3, 8, 'b')];
    expect(cueChanges(here, [{ start: 1, end: 2, text: 'a' }, { start: 3, end: 4, text: 'b' }, { start: 4, end: 5, text: 'c' }], 0)).toEqual({
      gone: [1],
      fresh: [{ start: 3, end: 4, text: 'b' }, { start: 4, end: 5, text: 'c' }],
    });
  });
  it('the same line twice stays twice', () => {
    const twice = [{ start: 1, end: 2, text: 'a' }, { start: 1, end: 2, text: 'a' }];
    expect(cueChanges([shown(1, 2, 'a')], twice, 0).fresh).toHaveLength(1);
    expect(cueChanges([shown(1, 2, 'a'), shown(1, 2, 'a')], twice, 0)).toEqual({ gone: [], fresh: [] });
  });
  it('moves with the element’s clock', () => {
    expect(cueChanges([], [{ start: 5, end: 6, text: 'over' }, { start: 9, end: 12, text: 'now' }, { start: 20, end: 21, text: 'later' }], 10)).toEqual({
      gone: [],
      fresh: [{ start: 0, end: 2, text: 'now' }, { start: 10, end: 11, text: 'later' }],
    });
  });
});
