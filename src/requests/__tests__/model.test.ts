import { describe, expect, it } from 'vitest';
import { HANDSHAKE_TIMEOUT_MS } from '@theclearsky/easy-peer-room';
import { knock, namesAre } from '../kinds';
import { askId, bandLines, EMPTY_DESK, markAnswered, msLeft, nextExpiry, OUTCOME_MS, putAside, splitDesk, syncDesk } from '../model';
import type { Ask, Desk } from '../model';

const T0 = 1_000_000;
const at = (name: string, since = T0) => knock({ memberId: name.toLowerCase(), name, since });
const nobody = () => false;
const inNow = (...names: string[]) => (ask: Ask) => names.includes(ask.name);
const open = (...asks: Ask[]): Desk => syncDesk(EMPTY_DESK, asks, nobody, T0).desk;
const names = (asks: readonly Ask[]) => asks.map((ask) => ask.name);

describe('a knock', () => {
  it('stands exactly as long as the room library holds it: 150 s', () => {
    expect(at('Meera').windowMs).toBe(HANDSHAKE_TIMEOUT_MS);
    expect(HANDSHAKE_TIMEOUT_MS).toBe(150_000);
    expect(msLeft(at('Meera'), T0 + 23_000)).toBe(127_000); // 2:07
  });
  it('arrives once, however often the room tells us', () => {
    const first = syncDesk(EMPTY_DESK, [at('Meera')], nobody, T0);
    expect(names(first.arrived)).toEqual(['Meera']);
    const again = syncDesk(first.desk, [at('Meera')], nobody, T0 + 5);
    expect(again.arrived).toEqual([]);
    expect(again.desk).toBe(first.desk);
  });
  it('a new name on the same knock is shown', () => {
    const renamed = { ...at('Meera'), name: 'Meera K' };
    expect(names(syncDesk(open(at('Meera')), [renamed], nobody, T0).desk.open)).toEqual(['Meera K']);
  });
});

describe('several at once', () => {
  it('the oldest first, whatever order they come in', () => {
    const desk = open(at('Ravi', T0 + 9), at('Meera', T0), at('Dev', T0 + 20));
    expect(names(splitDesk(desk, T0 + 30).shown)).toEqual(['Meera', 'Ravi', 'Dev']);
  });
  it('the band prints two, or one and how many more', () => {
    const [a, b, c] = [at('Meera'), at('Ravi', T0 + 1), at('Dev', T0 + 2)];
    expect(bandLines([], 0)).toEqual({ printed: [], more: 0 });
    expect(bandLines([a, b], 0)).toEqual({ printed: [a, b], more: 0 });
    expect(bandLines([a, b, c], 0)).toEqual({ printed: [a], more: 2 });
    expect(bandLines([a, b], 1)).toEqual({ printed: [a], more: 2 });
    expect(bandLines([a], 1)).toEqual({ printed: [a], more: 1 });
    expect(bandLines([], 2)).toEqual({ printed: [], more: 2 });
  });
  it('answering one leaves the others', () => {
    const desk = markAnswered(open(at('Meera'), at('Ravi', T0 + 1)), at('Meera'));
    const next = syncDesk(desk, [at('Ravi', T0 + 1)], inNow('Meera'), T0 + 50);
    expect(names(next.desk.open)).toEqual(['Ravi']);
    expect(next.settled).toEqual([]); // I let her in myself: no news
  });
});

describe('not now', () => {
  it('is out of the way but still open, and nothing is answered', () => {
    const desk = putAside(open(at('Meera'), at('Ravi', T0 + 1)), at('Meera'));
    const { shown, waiting } = splitDesk(desk, T0 + 10);
    expect([names(shown), names(waiting)]).toEqual([['Ravi'], ['Meera']]);
    expect(names(desk.open)).toEqual(['Meera', 'Ravi']);
    expect(desk.answered.size).toBe(0);
  });
  it('holds while the room repeats the same knock', () => {
    const desk = putAside(open(at('Meera')), at('Meera'));
    const next = syncDesk(desk, [at('Meera'), at('Ravi', T0 + 5)], nobody, T0 + 5).desk;
    expect(names(splitDesk(next, T0 + 6).waiting)).toEqual(['Meera']);
  });
  it('a new knock from the same person asks again', () => {
    const desk = putAside(open(at('Meera')), at('Meera'));
    const next = syncDesk(desk, [at('Meera', T0 + 160_000)], nobody, T0 + 160_000);
    expect(names(next.arrived)).toEqual(['Meera']);
    expect(names(splitDesk(next.desk, T0 + 160_001).shown)).toEqual(['Meera']);
    expect(next.desk.aside.size).toBe(0);
  });
});

describe('decided without me', () => {
  it('someone else let them in: say so, once', () => {
    const { desk, settled } = syncDesk(open(at('Meera')), [], inNow('Meera'), T0 + 10);
    expect(names(settled)).toEqual(['Meera']);
    expect(syncDesk(desk, [], inNow('Meera'), T0 + 20).settled).toEqual([]);
  });
  it('the news may come a moment after the request went away', () => {
    const away = syncDesk(open(at('Meera')), [], nobody, T0 + 10);
    expect(away.settled).toEqual([]);
    expect(names(syncDesk(away.desk, [], inNow('Meera'), T0 + 900).settled)).toEqual(['Meera']);
  });
  it('turned away, withdrawn or timed out: nothing to say, and forgotten', () => {
    const away = syncDesk(open(at('Meera')), [], nobody, T0).desk;
    const later = syncDesk(away, [], nobody, T0 + OUTCOME_MS);
    expect(later.settled).toEqual([]);
    expect(later.desk.gone).toEqual([]);
    expect(syncDesk(later.desk, [], inNow('Meera'), T0 + OUTCOME_MS + 1).settled).toEqual([]);
  });
  it('gone and knocking again is one person at the door', () => {
    const away = syncDesk(open(at('Meera')), [], nobody, T0).desk;
    const back = syncDesk(away, [at('Meera', T0 + 3000)], nobody, T0 + 3000);
    expect(back.desk.gone).toEqual([]);
    expect(names(back.arrived)).toEqual(['Meera']);
  });
});

describe('time running out', () => {
  it('shown until the last moment, then only counted, as long as the room holds it', () => {
    const desk = open(at('Meera'));
    expect(names(splitDesk(desk, T0 + 149_999).shown)).toEqual(['Meera']);
    expect(names(splitDesk(desk, T0 + 150_000).shown)).toEqual([]);
    expect(names(splitDesk(desk, T0 + 150_000).waiting)).toEqual(['Meera']);
  });
  it('knows when to look again', () => {
    const desk = open(at('Meera'), at('Ravi', T0 + 1000));
    expect(nextExpiry(desk, T0 + 140_000)).toBe(10_000);
    expect(nextExpiry(desk, T0 + 150_000)).toBe(1000);
    expect(nextExpiry(desk, T0 + 151_000)).toBeNull();
    expect(nextExpiry(putAside(EMPTY_DESK, at('Meera')), T0)).toBeNull();
  });
});

it('every request has a name of its own', () => {
  expect(new Set([at('Meera'), at('Ravi'), at('Meera', T0 + 1)].map(askId)).size).toBe(3);
});

it('names are joined as they are spoken', () => {
  expect(namesAre(['Meera'])).toBe('Meera is');
  expect(namesAre(['Meera', 'Ravi'])).toBe('Meera and Ravi are');
  expect(namesAre(['Meera', 'Ravi', 'Dev'])).toBe('Meera, Ravi and Dev are');
});
