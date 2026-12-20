/**
 * Subtitles travel with a share: a viewer follows along while the sharer's
 * file is still being read, is sent nothing twice, notices what went
 * missing, and versions from before that (either side) are still served.
 */
import { describe, expect, it, vi } from 'vitest';
import { createEphemeralIdentity, createMemoryNetwork, RoomSession } from '@theclearsky/easy-peer-room';
import { z } from 'zod';
import type { SubtitleEvent } from '../media/matroskaSubtitles';
import { ShareController } from '../share/shareController';
import { SubtitleRelay } from '../share/subtitleRelay';
import { buildAssScript } from '../subtitles/assScript';
import type { SubtitleSource } from '../subtitles/feed';

async function until(check: () => boolean, label: string, ms = 5000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error(`timed out waiting for: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Wire = { t: string; at?: number; data?: string; feed?: string; live?: unknown; chunk?: { key: string; data: string } };

async function room() {
  const network = createMemoryNetwork();
  const make = async (name: string) => {
    const identity = await createEphemeralIdentity();
    const session = new RoomSession({ identity, join: network.join, name, handshakeTimeoutMs: 2000 });
    const shares = new ShareController(session);
    const relay = new SubtitleRelay(session, shares, { gatherMs: 20, askAgainMs: 0, quietMs: 300 });
    /** What this one sent on the subtitles' line; `lose` drops a message. */
    const wire: Wire[] = [];
    const line = { wire, lose: (_: Wire) => false, change: (message: Wire) => message };
    session.listen({
      transport: (transport) => {
        if (!transport) return;
        const send = transport.send.bind(transport);
        transport.send = (action, data, target) => {
          if (action !== 'subs') return send(action, data, target);
          const message = line.change(data as Wire);
          if (line.lose(message)) return Promise.resolve();
          wire.push(message);
          return send(action, message as never, target);
        };
      },
    });
    return { session, id: identity.memberId, shares, relay, line };
  };
  const ravi = await make('Ravi');
  const asha = await make('Asha');
  const code = await ravi.session.create();
  const enter = async (who: Awaited<ReturnType<typeof make>>, people: number) => {
    await who.session.join(code);
    await until(() => ravi.session.getSnapshot().requests.length === 1, 'request');
    await ravi.session.approve(who.id);
    await until(() => who.session.getSnapshot().online.size === people, 'in');
  };
  await enter(asha, 2);
  return { ravi, asha, make, enter };
}

const font = (size: number, seed: number) => {
  const bytes = new Uint8Array(size);
  for (let index = 0; index < size; index += 1) bytes[index] = (index * seed) % 256;
  return bytes.buffer;
};

const HEADER = '[Script Info]\nScriptType: v4.00+\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text';
const assLine = (index: number, text = `Line ${index}`): SubtitleEvent => ({ track: 3, start: index * 1000, duration: 900, text: `${index},0,Default,,0,0,0,,${text}` });
const lines = (from: number, to: number) => Array.from({ length: to - from }, (_, offset) => assLine(from + offset));
const signs: SubtitleEvent[] = [{ track: 4, start: 1000, duration: 1000, text: 'Sign' }];

/** A film that has been read this far. */
const film = (ass: SubtitleEvent[], rest: Partial<SubtitleSource> = {}): SubtitleSource => ({
  file: { name: 'ep1.mkv', size: 1000, lastModified: 1 },
  tracks: [
    { number: 3, id: 'embedded:3', label: 'English (ASS)', language: 'en', codec: 'ass', header: HEADER },
    { number: 4, id: 'embedded:4', label: 'Signs', codec: 'srt' },
  ],
  events: new Map([
    [3, ass],
    [4, signs],
  ]),
  fonts: [],
  done: false,
  ...rest,
});
const scriptOf = (ass: SubtitleEvent[]) => buildAssScript({ codec: 'ass', header: HEADER }, ass);

async function showing(source?: SubtitleSource) {
  const all = await room();
  if (source) all.ravi.relay.setTabSubtitles('file:a', source);
  const shareId = all.ravi.shares.startShare({ tabId: 'file:a', title: 'ep1.mkv', element: null, file: null })!;
  await until(() => all.asha.shares.view(shareId) !== null, 'share visible');
  const got = () => all.asha.relay.subtitlesFor(shareId);
  const script = () => got()?.tracks[0]?.script ?? '';
  return { ...all, shareId, got, script };
}
const feeds = (wire: Wire[]) => wire.filter((message) => message.t === 'feed');

describe('subtitle relay', () => {
  it('a viewer receives the sharer’s tracks and fonts, and a new video replaces them', async () => {
    const { ravi, asha, shareId, got } = await showing(film(lines(0, 3), { fonts: [{ name: 'Big.ttf', data: font(200_000, 7) }], done: true }));
    asha.relay.request(shareId);
    await until(() => (got()?.fonts.length ?? 0) === 1, 'tracks + font arrive', 15000);
    expect(got()!.tracks.map((track) => track.label)).toEqual(['English (ASS)', 'Signs']);
    expect(got()!.tracks[0].script).toBe(scriptOf(lines(0, 3)));
    expect(got()!.tracks[1].cues).toEqual([{ start: 1, end: 2, text: 'Sign' }]);
    expect(Buffer.compare(new Uint8Array(got()!.fonts[0].data), new Uint8Array(font(200_000, 7)))).toBe(0);

    // The share moves on to a video without subtitles: the viewer's clear.
    ravi.shares.retargetShare(shareId, 'file:b');
    await until(() => got() === null, 'cleared for the next video');
  }, 30000);

  it('shows the tracks and lines known so far, then only what is new', async () => {
    const { ravi, asha, shareId, got, script } = await showing(film(lines(0, 40)));
    asha.relay.request(shareId);
    await until(() => script() === scriptOf(lines(0, 40)), 'the first lines, long before the end');
    const signsTrack = got()!.tracks[1];
    for (const read of [80, 120, 160]) {
      ravi.relay.setTabSubtitles('file:a', film(lines(0, read)));
      await until(() => script() === scriptOf(lines(0, read)), `${read} lines`);
    }
    // A track with nothing new is the same object: nothing to draw again.
    expect(got()!.tracks[1]).toBe(signsTrack);
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 160), { done: true }));
    await pause(100);
    const sent = feeds(ravi.line.wire).map((message) => message.data).join('');
    for (let index = 0; index < 160; index += 1) expect(sent.split(`,,Line ${index}"`).length - 1).toBe(1);
    expect(feeds(ravi.line.wire).every((message, index, all) => index === 0 || message.at === all[index - 1].at! + all[index - 1].data!.length)).toBe(true);
  }, 30000);

  it('asks again from where it is when a piece went missing', async () => {
    const { ravi, asha, shareId, script } = await showing(film(lines(0, 10)));
    asha.relay.request(shareId);
    await until(() => script() === scriptOf(lines(0, 10)), 'the first lines');
    ravi.line.lose = (message) => message.t === 'feed';
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 20)));
    await pause(80);
    ravi.line.lose = () => false;
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 30)));
    await until(() => script() === scriptOf(lines(0, 30)), 'no gap, nothing twice');
  }, 30000);

  it('asks again after a silence, when the last piece or the first ask was lost', async () => {
    const { ravi, asha, shareId, script } = await showing(film(lines(0, 10)));
    asha.line.lose = () => true;
    asha.relay.request(shareId);
    await pause(50);
    asha.line.lose = () => false;
    await until(() => script() === scriptOf(lines(0, 10)), 'the ask was repeated');
    ravi.line.lose = (message) => message.t === 'feed';
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 20), { done: true }));
    await pause(80);
    ravi.line.lose = () => false;
    await until(() => script() === scriptOf(lines(0, 20)), 'the end came after all');
    // All here: it stays quiet.
    await pause(50);
    const asks = asha.line.wire.length;
    await pause(700);
    expect(asha.line.wire.length).toBe(asks);
  }, 30000);

  it('asking again changes nothing that is on show, and sends nothing twice', async () => {
    const { ravi, asha, shareId, got } = await showing(film(lines(0, 50), { fonts: [{ name: 'A.ttf', data: font(5000, 3) }], done: true }));
    asha.relay.request(shareId);
    await until(() => got()?.fonts.length === 1, 'all here');
    await pause(100);
    const payload = got();
    const changed = vi.fn();
    asha.relay.subscribe(changed);
    const sent = ravi.line.wire.length;
    asha.relay.request(shareId);
    asha.relay.request(shareId);
    await pause(200);
    expect(ravi.line.wire.length).toBe(sent);
    expect(changed).not.toHaveBeenCalled();
    expect(got()).toBe(payload);
  }, 30000);

  it('goes from one film still being read to the next, and back', async () => {
    const { ravi, asha, shareId, script } = await showing(film(lines(0, 10)));
    asha.relay.request(shareId);
    await until(() => script() === scriptOf(lines(0, 10)), 'the first film');
    const other = (count: number) => lines(0, count).map((line) => ({ ...line, text: line.text.replace('Line', 'Other') }));
    const next = (count: number) => film(other(count), { file: { name: 'ep2.mkv', size: 2000, lastModified: 2 } });
    ravi.relay.setTabSubtitles('file:b', next(5));
    const seen: string[] = [];
    asha.relay.subscribe(() => seen.push(script()));
    ravi.shares.retargetShare(shareId, 'file:b');
    await until(() => script() === scriptOf(other(5)), 'the second film');
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 20))); // reads on, unseen
    ravi.relay.setTabSubtitles('file:b', next(9));
    await until(() => script() === scriptOf(other(9)), 'more of the second');
    ravi.shares.retargetShare(shareId, 'file:a');
    await until(() => script() === scriptOf(lines(0, 20)), 'back, with all that was read since');
    expect(seen.some((text) => text.includes('Line') && text.includes('Other'))).toBe(false);
  }, 30000);

  it('a file read again in its tab adds nothing; another file starts afresh', async () => {
    const { ravi, asha, shareId, script } = await showing(film(lines(0, 30)));
    asha.relay.request(shareId);
    await until(() => script() === scriptOf(lines(0, 30)), 'read once');
    const sent = ravi.line.wire.length;
    ravi.relay.setTabSubtitles('file:a', film([]));
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 20)));
    await pause(100);
    expect(ravi.line.wire.length).toBe(sent);
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 40)));
    await until(() => script() === scriptOf(lines(0, 40)), 'goes on where it was');
    ravi.relay.setTabSubtitles('file:a', film(lines(5, 8), { file: { name: 'ep1.mkv', size: 1001, lastModified: 3 } }));
    await until(() => script() === scriptOf(lines(5, 8)), 'the other file');
  }, 30000);

  it('someone who joins late gets all of it, in few messages', async () => {
    const { ravi, shareId, make, enter } = await showing(film(lines(0, 5)));
    for (let read = 10; read <= 300; read += 10) ravi.relay.setTabSubtitles('file:a', film(lines(0, read)));
    const meera = await make('Meera');
    await enter(meera, 3);
    await until(() => meera.shares.view(shareId) !== null, 'share visible to Meera');
    const before = ravi.line.wire.length;
    meera.relay.request(shareId);
    await until(() => meera.relay.subtitlesFor(shareId)?.tracks[0]?.script === scriptOf(lines(0, 300)), 'all so far');
    expect(ravi.line.wire.length - before).toBeLessThanOrEqual(2);
  }, 30000);

  it('keeps every message small, and lines ahead of fonts', async () => {
    const long = lines(0, 400).map((line, index) => ({ ...line, text: `${index},0,Default,,0,0,0,,${'प्रकाश "x" \\N'.repeat(40)}` }));
    const { ravi, asha, shareId, got, script } = await showing(film(long.slice(0, 10), { fonts: [{ name: 'Big.ttf', data: font(2_000_000, 11) }] }));
    asha.relay.request(shareId);
    await until(() => ravi.line.wire.some((message) => message.t === 'font'), 'the font is on its way', 15000);
    ravi.relay.setTabSubtitles('file:a', film(long, { fonts: [{ name: 'Big.ttf', data: font(2_000_000, 11) }], done: true }));
    await until(() => script() === scriptOf(long), 'the lines', 15000);
    expect(got()!.fonts.length).toBe(0); // it did not have to wait for that
    await until(() => got()!.fonts.length === 1, 'the font too', 15000);
    for (const message of ravi.line.wire) expect(new TextEncoder().encode(JSON.stringify(message)).length).toBeLessThan(50 * 1024);
  }, 40000);

  // ── versions from before the feed ──────────────────────────────────────

  it('a viewer of an older version is sent everything once, when it is all read', async () => {
    const fonts = [{ name: 'A.ttf', data: font(80_000, 5) }];
    const { ravi, asha, shareId, got } = await showing(film(lines(0, 10), { fonts }));
    asha.line.change = ({ live: _, ...message }) => message; // it knows nothing of `live`
    asha.relay.request(shareId);
    await until(() => ravi.line.wire.some((message) => message.t === 'manifest'), 'the answer');
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 20), { fonts }));
    await pause(60);
    expect(got()).toBeNull();
    ravi.relay.setTabSubtitles('file:a', film(lines(0, 30), { fonts, done: true }));
    await until(() => got()?.fonts.length === 1, 'everything', 15000);
    expect(got()!.tracks[0].script).toBe(scriptOf(lines(0, 30)));
    expect(got()!.tracks[1].cues).toEqual([{ start: 1, end: 2, text: 'Sign' }]);
    expect(new Set(ravi.line.wire.map((message) => message.t))).toEqual(new Set(['manifest', 'chunk']));
    // Asked again (a reconnect): all of it comes again, what is on show stays.
    const least: number[] = [];
    asha.relay.subscribe(() => least.push(got()?.tracks.length ?? 0));
    const sent = ravi.line.wire.length;
    asha.relay.request(shareId);
    await until(() => ravi.line.wire.length >= sent + 5, 'sent again');
    await pause(100);
    expect(least.every((count) => count === 2)).toBe(true);
    ravi.shares.retargetShare(shareId, 'file:b');
    await until(() => got() === null, 'cleared for the next video');
  }, 30000);

  it('an older version reads our ask, and passes over what it does not know', () => {
    // The schema those versions have.
    const old = z.discriminatedUnion('t', [z.object({ t: z.literal('get'), shareId: z.string() }), z.object({ t: z.literal('manifest'), shareId: z.string() })]);
    expect(old.parse({ t: 'get', shareId: 's', live: { at: 0, fonts: [] } })).toEqual({ t: 'get', shareId: 's' });
    expect(old.safeParse({ t: 'feed', shareId: 's', feed: 'f', at: 0, data: '' }).success).toBe(false);
  });
});
