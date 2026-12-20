import { describe, expect, it } from 'vitest';
import type { FilmFailure, PickedFilm } from '../../start/filmFirst';
import { putOn } from '../showFilm';
import type { ShowPorts } from '../showFilm';

const film: PickedFilm = { tabId: 'opened:b', name: 'Lantern Walk.mkv', read: async () => new File([], 'b') };
const instead = { shareId: 's1', tabId: 'opened:a' };

/** A room that sees the film in tab a, and everything done to it. */
function room(patch: Partial<ShowPorts<PickedFilm>> = {}) {
  const log: string[] = [];
  const shares = new Map([['opened:a', 's1']]);
  const ports: ShowPorts<PickedFilm> = {
    shareIn: (tabId) => shares.get(tabId) ?? null,
    check: async () => (log.push('check'), null),
    open: async ({ tabId }) => (log.push(`open ${tabId}`), true),
    retarget: (shareId, tabId) => {
      log.push(`retarget ${shareId} ${tabId}`);
      for (const [tab, id] of shares) if (id === shareId) shares.delete(tab);
      shares.set(tabId, shareId);
    },
    show: ({ tabId }) => void log.push(`show ${tabId}`),
    ...patch,
  };
  return { log, shares, ports };
}

describe('another film for the room', () => {
  it('in the place of one: the same share goes on in its tab, so nobody has to come back', async () => {
    const { log, shares, ports } = room();
    expect(await putOn(film, instead, ports)).toEqual({ kind: 'replaced' });
    expect(log).toEqual(['check', 'retarget s1 opened:b', 'open opened:b']);
    expect([...shares]).toEqual([['opened:b', 's1']]);
  });
  it('as well: a share of its own, and the first is left alone', async () => {
    const { log, shares, ports } = room();
    expect(await putOn(film, null, ports)).toEqual({ kind: 'as-well' });
    expect(log).toEqual(['show opened:b']);
    expect([...shares]).toEqual([['opened:a', 's1']]);
  });
  it('a film this browser cannot play never takes the place of one that plays', async () => {
    const why: FilmFailure = { kind: 'unplayable', soundOnly: false };
    const { log, shares, ports } = room({ check: async () => why });
    expect(await putOn(film, instead, ports)).toEqual({ kind: 'failed', why });
    expect(log).toEqual([]);
    expect([...shares]).toEqual([['opened:a', 's1']]);
  });
  it('nor does one that cannot be read', async () => {
    const { shares, ports } = room({ check: () => Promise.reject(new Error('moved')) });
    expect(await putOn(film, instead, ports)).toEqual({ kind: 'failed', why: { kind: 'unreadable', message: 'moved' } });
    expect([...shares]).toEqual([['opened:a', 's1']]);
  });
  it('gives the old one back when the new one does not open', async () => {
    for (const open of [async () => false, () => Promise.reject(new Error('no'))]) {
      const { shares, ports } = room({ open });
      expect((await putOn(film, instead, ports)).kind).toBe('failed');
      expect([...shares]).toEqual([['opened:a', 's1']]);
    }
  });
  it('that was stopped while the new one was looked at: nothing is shown behind my back', async () => {
    const { log, shares, ports } = room();
    ports.check = async () => (shares.clear(), null);
    expect((await putOn(film, instead, ports)).kind).toBe('failed');
    expect(log).toEqual([]);
  });
  it('a film the room sees already is only brought up', async () => {
    const { log, ports } = room({ shareIn: () => 's2' });
    expect(await putOn(film, instead, ports)).toEqual({ kind: 'already' });
    expect(log).toEqual(['open opened:b']);
  });
});
