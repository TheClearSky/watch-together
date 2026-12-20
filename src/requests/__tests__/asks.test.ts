import { describe, expect, it } from 'vitest';
import { CONTROL_WAIT_MS } from '../../share/shareController';
import { COPY_WAIT_MS } from '../../transfer/downloads';
import { ASK_WORDS, askSentence, copyAsk, knock, remoteAsk, shortKicker } from '../kinds';
import type { Line } from '../line';
import { pickLines } from '../line';
import type { Ask } from '../model';
import { askId, EMPTY_DESK, nextExpiry, splitDesk, stands, syncDesk } from '../model';

const T0 = 1_000_000;
const door = knock({ memberId: 'meera', name: 'Meera', since: T0 });
const remote = remoteAsk('film', { memberId: 'asha', name: 'Asha', since: T0 + 1 }, 7);
const copy = copyAsk({ id: 'c1', peer: 'asha', peerName: 'Asha', name: 'Spirited Evening.mp4', since: T0 + 2 }, '1.4 GB', 7);
const open = (...asks: Ask[]) => syncDesk(EMPTY_DESK, asks, () => false, T0).desk;

describe('the kinds of request', () => {
  it('stand as long as the ones who ask wait', () => {
    expect([remote.windowMs, copy.windowMs]).toEqual([CONTROL_WAIT_MS, COPY_WAIT_MS]);
    expect([CONTROL_WAIT_MS, COPY_WAIT_MS]).toEqual([45_000, 60_000]);
  });
  it('say what is asked', () => {
    expect([door, remote, copy].map(askSentence)).toEqual(['Meera, at the door', 'Asha asks for the remote', 'Asha wants a copy of Spirited Evening.mp4, 1.4 GB']);
    expect([door, remote, copy].map(shortKicker)).toEqual(['At the door', 'Asks for the remote', 'Wants a copy · 1.4 GB']);
    expect(ASK_WORDS.remote.arrived(['Asha', 'Ravi'])).toBe('Asha and Ravi ask for the remote');
    expect(ASK_WORDS.copy.arrived(['Asha'])).toBe('Asha wants a copy of the film');
  });
  it('one person may ask for two things, or for two films', () => {
    const other = remoteAsk('another', { memberId: 'asha', name: 'Asha', since: T0 + 1 }, 7);
    expect(new Set([remote, copy, other].map(askId)).size).toBe(3);
    expect(open(copy, other, remote, door).open).toHaveLength(4);
  });
  it('past its time only a knock is kept, the others are over', () => {
    const desk = open(door, remote, copy);
    expect(splitDesk(desk, T0 + 50_000).shown).toEqual([door, copy]);
    const late = splitDesk(desk, T0 + 200_000);
    expect([late.shown, late.waiting]).toEqual([[], [door]]);
    expect([door, remote, copy].map((ask) => stands(ask, T0 + 200_000))).toEqual([true, false, false]);
    expect(nextExpiry(desk, T0)).toBe(45_001);
  });
});

describe('where my own lines are printed', () => {
  const line = (id: string, folded: Line['folded'], more: Partial<Line> = {}): Line => ({ topic: id, id, hook: id, kicker: id, actions: [], folded, ...more });
  const asked = line('asked', 'stays');
  const news = line('news', 'a-while');
  const saving = line('saving', 'never');
  const given = line('given', 'never', { unlessNamed: true });
  const all = [saving, given, asked, news];
  const ids = (picked: { printed: Line[]; more: number }) => [picked.printed.map(({ id }) => id).join(' '), picked.more];

  it('over a playing film: what waits for an answer, and news for a while', () => {
    const slip = { place: 'slip', folded: true, named: true } as const;
    expect(ids(pickLines(all, new Set(), slip, 2))).toEqual(['asked news', 0]);
    expect(ids(pickLines(all, new Set(['news']), slip, 2))).toEqual(['asked', 0]);
    // an open band, with the chat lying there or under the film
    const over = { ...slip, folded: false, yields: true };
    expect(ids(pickLines(all, new Set(), over, 5))).toEqual(['asked news saving', 0]);
    expect(ids(pickLines(all, new Set(['news']), over, 5))).toEqual(['asked saving', 0]);
  });
  it('in the open band: all of them, as many as fit, news first', () => {
    const band = { place: 'band', folded: false, named: true } as const;
    expect(ids(pickLines(all, new Set(['news']), band, 2))).toEqual(['asked news', 1]);
    expect(ids(pickLines(all, new Set(), band, 0))).toEqual(['', 3]);
  });
  it('who has my remote is only said where the line of names is not there to say it', () => {
    expect(ids(pickLines([given], new Set(), { place: 'slip', folded: false, named: false }, 2))).toEqual(['given', 0]);
    expect(ids(pickLines([given], new Set(), { place: 'slip', folded: false, named: true }, 2))).toEqual(['', 0]);
    expect(ids(pickLines([given], new Set(), { place: 'sheet', folded: false, named: false }, 2))).toEqual(['', 0]);
  });
});
