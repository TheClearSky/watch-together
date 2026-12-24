/**
 * Asking for a copy of the film: what both pages know about the ask, its time
 * limit, and every way it can end. Two pages with a pretend room between them;
 * the file itself goes over the real transfer code.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { createMemoryStore, FileLibrary } from '@theclearsky/easy-folder-management-ui';
import { videoPolicy } from '../library/videoWorkspace';
import type { RoomSession } from '@theclearsky/easy-peer-room';
import type { ShareController } from '../share/shareController';
import { Downloads } from '../transfer/downloads';
import { channelPair } from './helpers/channelPair';
import type { FakeChannel } from './helpers/channelPair';
import { sleep, until } from './helpers/simulation';

const film = (bytes: number) => new File([new Uint8Array(bytes).map((_, index) => index % 251)], 'film.mp4');
const FILM = film(300_000);
const open: Downloads[] = [];
afterEach(() => open.splice(0).forEach((downloads) => downloads.dispose()));

type Handler = (data: unknown, peerId: string) => void;
type Listeners = { transport(room: unknown): void; peerGone(peerId: string): void };

/** Dev shows a film, Asha watches it. */
async function world({ waitMs = 400, direct = true, oldSharer = false, file = FILM, topId = 65534, busy = [] as number[], both = false } = {}) {
  const channels = new Map<number, { sender: FakeChannel; receiver: FakeChannel }>();
  /** Every channel id asked for, by page: as in a browser, one in use or above `topId` is refused. */
  const used = { dev: new Set(busy), asha: new Set(busy) };
  const handlers: Record<string, Handler> = {};
  const net = { direct };
  const view = { sharer: 'dev', sharerName: 'Dev', title: 'film.mp4', fingerprint: { size: file.size }, ended: false };
  const onShares = new Set<() => void>();
  const page = (me: 'dev' | 'asha') => {
    const other = me === 'dev' ? 'asha' : 'dev';
    let listeners: Listeners;
    const connection = {
      createDataChannel: (_label: string, { id }: { id: number }) => {
        if (id > topId || used[me].has(id)) throw new DOMException('no such channel', 'OperationError');
        used[me].add(id);
        if (!channels.has(id)) channels.set(id, channelPair());
        return channels.get(id)![me === 'dev' ? 'sender' : 'receiver'];
      },
    };
    const transport = {
      on: (_name: string, handler: Handler) => (handlers[me] = handler),
      send: (_name: string, data: unknown) => void setTimeout(() => handlers[other]?.(data, `${me}-peer`)),
      media: { getPeers: () => (net.direct ? { [`${other}-peer`]: connection } : {}) },
    };
    const session = {
      me,
      listen: (given: Listeners) => {
        listeners = given;
        return () => {};
      },
      routeTo: () => ['bus:1', `${other}-peer`],
      memberOfPeer: () => other,
      nameOf: (id: string) => (id === 'asha' ? 'Asha' : 'Dev'),
    } as unknown as RoomSession;
    const shares = {
      subscribe: (listener: () => void) => {
        onShares.add(listener);
        return () => onShares.delete(listener);
      },
      view: () => (me === 'asha' ? view : both ? { ...view, sharer: 'asha', sharerName: 'Asha' } : undefined),
      fileForShare: () => ((me === 'dev' || both) && !view.ended ? file : null),
      isStreamingTo: () => false,
    } as unknown as ShareController;
    const library = new FileLibrary({ store: createMemoryStore(), policy: videoPolicy });
    const downloads = new Downloads(session, shares, library, { setFolderAccess: async () => true }, me === 'dev' && oldSharer ? 1e6 : waitMs);
    open.push(downloads);
    listeners!.transport(transport);
    return { downloads, library, last: () => downloads.getSnapshot().at(-1), gone: () => listeners.peerGone(`${other}-peer`), leave: () => listeners.transport(null) };
  };
  const [dev, asha] = [page('dev'), page('asha')];
  await Promise.all([dev.library.init(), asha.library.init()]);
  return { dev, asha, net, used, stop: () => ((view.ended = true), onShares.forEach((listener) => listener())) };
}

async function asked(options?: Parameters<typeof world>[0]) {
  const all = await world(options);
  await all.asha.downloads.request('s');
  await until(() => all.dev.last()?.status === 'asking', 'the ask arrives');
  return all;
}

// Above the limits of `until`, so that a step that hangs is named.
describe('asking for a copy', { timeout: 20_000 }, () => {
  it('both pages know whose it is, how big, and since when', async () => {
    const { dev, asha } = await asked();
    expect(asha.last()).toMatchObject({ direction: 'in', peer: 'dev', peerName: 'Dev', name: 'film.mp4', size: FILM.size, status: 'asking' });
    expect(dev.last()).toMatchObject({ direction: 'out', peer: 'asha', peerName: 'Asha', name: 'film.mp4', size: FILM.size, status: 'asking' });
    expect(dev.last()!.since).toBeGreaterThanOrEqual(asha.last()!.since);
    await asha.downloads.request('s');
    expect(asha.downloads.getSnapshot()).toHaveLength(1); // one at a time
  });

  it('sent: the same bytes in the library, under the film’s name', async () => {
    const { dev, asha } = await asked();
    dev.downloads.accept(dev.last()!.id);
    await until(() => asha.last()?.status === 'done' && dev.last()?.status === 'done', 'copied');
    const file = await asha.library.getFile(asha.last()!.fileId!);
    expect(file.name).toBe('film.mp4');
    expect(Buffer.compare(Buffer.from(await file.arrayBuffer()), Buffer.from(await FILM.arrayBuffer()))).toBe(0);
  });

  it('no: the asker is told, and can ask again', async () => {
    const { dev, asha } = await asked();
    dev.downloads.decline(dev.last()!.id);
    expect(dev.downloads.getSnapshot()).toEqual([]);
    await until(() => asha.last()?.status === 'declined', 'told');
    await asha.downloads.request('s');
    expect(asha.downloads.getSnapshot().map(({ status }) => status)).toEqual(['asking']);
    await until(() => dev.last()?.status === 'asking', 'asked again');
  });

  it('no answer: it is over on both pages, and an answer after that does nothing', async () => {
    const { dev, asha } = await asked({ waitMs: 60 });
    const { id } = dev.last()!;
    await until(() => asha.last()?.status === 'unanswered' && dev.downloads.getSnapshot().length === 0, 'time is up');
    dev.downloads.accept(id);
    expect(dev.downloads.getSnapshot()).toEqual([]);
    expect(asha.last()!.status).toBe('unanswered');
  });

  it('a sharer’s page without a time limit hears that it was taken back', async () => {
    const { dev, asha } = await asked({ waitMs: 60, oldSharer: true });
    await until(() => asha.last()?.status === 'unanswered', 'time is up');
    await until(() => dev.downloads.getSnapshot().length === 0, 'gone at the sharer');
  });

  it('taken back', async () => {
    const { dev, asha } = await asked();
    asha.downloads.cancel(asha.last()!.id);
    expect(asha.downloads.getSnapshot()).toEqual([]);
    await until(() => dev.downloads.getSnapshot().length === 0, 'gone at the sharer');
  });

  it('stopped half-way: each page knows which side did it, and nothing is left in the library', async () => {
    for (const by of ['asha', 'dev'] as const) {
      const all = await asked({ waitMs: 5000, file: film(12_000_000) });
      all.dev.downloads.accept(all.dev.last()!.id);
      await until(() => all.asha.last()?.status === 'transferring', 'on its way');
      all[by].downloads.cancel(all[by].last()!.id);
      await until(() => all.asha.last()?.status === 'cancelled' && all.dev.last()?.status === 'cancelled', 'stopped');
      expect([all.asha.last()!.byThem, all.dev.last()!.byThem]).toEqual([by === 'dev', by === 'asha']);
      const { tree } = all.asha.library;
      await until(() => (tree.children[tree.rootId] ?? []).length === 0, 'no half a film');
    }
  });

  it('told of the stop while the half film is being thrown away: stopped, not failed', async () => {
    const { asha, dev } = await asked({ waitMs: 5000, file: film(12_000_000) });
    const remove = asha.library.remove.bind(asha.library);
    asha.library.remove = async (ids) => {
      await sleep(60);
      return remove(ids);
    };
    dev.downloads.accept(dev.last()!.id);
    await until(() => asha.last()?.status === 'transferring', 'on its way');
    dev.downloads.cancel(dev.last()!.id);
    await until(() => asha.last()?.status !== 'transferring', 'over');
    expect(asha.last()).toMatchObject({ status: 'cancelled', byThem: true, error: null });
  });

  it('lost contact, the film was stopped, the room was left: no ask stays behind', async () => {
    const lost = await asked();
    lost.dev.gone();
    lost.asha.gone();
    expect(lost.dev.downloads.getSnapshot()).toEqual([]);
    expect(lost.asha.last()).toMatchObject({ status: 'failed', error: 'Lost contact with Dev.' });

    const stopped = await asked();
    stopped.stop();
    await until(() => stopped.asha.last()?.status !== 'asking' && stopped.dev.downloads.getSnapshot().length === 0, 'over');

    const left = await asked();
    left.asha.leave();
    expect(left.asha.downloads.getSnapshot()).toEqual([]);
  });

  it('without a direct connection it says so instead of doing nothing', async () => {
    const { asha, dev, net } = await world({ direct: false });
    await asha.downloads.request('s');
    expect(asha.last()).toMatchObject({ status: 'failed', error: expect.stringMatching(/direct connection to Dev/) });
    net.direct = true;
    await asha.downloads.request('s');
    await until(() => dev.last()?.status === 'asking', 'asked');
    net.direct = false;
    dev.downloads.accept(dev.last()!.id);
    expect(dev.last()).toMatchObject({ status: 'failed', error: expect.stringMatching(/Asha/) });
    await until(() => asha.last()?.status === 'declined', 'told');
  });

  // Chromium allowed channel ids only up to 1023 until 2026.
  it('a browser that has only the low channel ids gets its copy too', async () => {
    const { dev, asha } = await asked({ topId: 1023 });
    dev.downloads.accept(dev.last()!.id);
    await until(() => asha.last()?.status === 'done', 'copied');
  });

  it('ids still in use are passed over', async () => {
    const free = 1013;
    const low = Array.from({ length: 24 }, (_, index) => 1000 + index);
    for (const one of [free, free - 1]) {
      const { asha } = await world({ topId: 1023, busy: low.filter((id) => id !== one) });
      await asha.downloads.request('s');
      // One of the two belongs to the other page's asks.
      if (asha.last()?.status === 'asking') return;
    }
    throw new Error('no free id was found');
  });

  it('with every low id in use, a browser that has more still asks', async () => {
    const { asha, used } = await world({ busy: Array.from({ length: 24 }, (_, index) => 1000 + index) });
    await asha.downloads.request('s');
    expect(asha.last()?.status).toBe('asking');
    const id = Math.max(...used.asha);
    expect(id).toBeGreaterThan(1023);
    expect(id).toBeLessThanOrEqual(65000); // what the other page takes
  });

  // Chromium 147 never gives back the id of a channel that only one side had opened.
  it('asked thirty times without a yes, the next ask still works', async () => {
    const { dev, asha } = await world({ topId: 1023, waitMs: 5000 });
    const ask = async () => {
      await asha.downloads.request('s');
      expect(asha.last()?.status).toBe('asking');
      await until(() => dev.last()?.status === 'asking', 'asked');
    };
    for (let round = 0; round < 30; round += 1) {
      await ask();
      if (round % 2) dev.downloads.decline(dev.last()!.id);
      else asha.downloads.cancel(asha.last()!.id);
      await until(() => asha.last()?.status !== 'asking' && dev.last() === undefined, 'over');
    }
    await ask();
    dev.downloads.accept(dev.last()!.id);
    await until(() => asha.last()?.status === 'done', 'copied');
  });

  it('both ask each other at once: two channels, two copies', async () => {
    for (let round = 0; round < 12; round += 1) {
      const { dev, asha } = await world({ topId: 1023, both: true, waitMs: 5000 });
      await Promise.all([dev.downloads.request('s'), asha.downloads.request('s')]);
      const out = (page: typeof dev) => page.downloads.getSnapshot().find(({ direction }) => direction === 'out');
      await until(() => !!out(dev) && !!out(asha), 'both asks arrive');
      dev.downloads.accept(out(dev)!.id);
      asha.downloads.accept(out(asha)!.id);
      const all = () => [...dev.downloads.getSnapshot(), ...asha.downloads.getSnapshot()];
      await until(() => all().length === 4 && all().every(({ status }) => status === 'done'), 'both copied');
    }
  });
});
