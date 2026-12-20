import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Outbox } from '../outbox';
import type { Outgoing } from '../outbox';

type Reach = 'direct' | 'relay' | null;
const hello: Outgoing = { id: 'm1', text: 'pause at the bridge?', at: 1 };
const flush = () => vi.advanceTimersByTimeAsync(0);

function setUp(people: Record<string, Reach | 'away'>) {
  const room = new Map(Object.entries(people));
  const sent: string[] = [];
  const turns: [string, boolean][] = [];
  const state = { broken: false };
  const box = new Outbox(
    {
      members: () => [...room.keys()],
      here: () => [...room].filter(([, how]) => how !== 'away').map(([id]) => id),
      reach: (id) => {
        const how = room.get(id);
        return how === 'away' || how === undefined ? null : how;
      },
      send: async ({ id }, to = 'all') => {
        if (state.broken) throw new Error('closed');
        sent.push(`${id} ${to}`);
      },
    },
    (id, out) => turns.push([id, out]),
    { sureMs: 40_000, retryMs: 5_000 },
  );
  /** Somebody (re)appears. */
  const back = (id: string, how: Reach) => {
    room.set(id, how);
    box.reached(id);
  };
  return { box, room, sent, turns, state, back };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('my messages on their way', () => {
  it('go to everyone at once; a direct line that stays is enough', async () => {
    const { box, sent, back } = setUp({ asha: 'direct' });
    expect(box.post(hello)).toBe(true);
    await vi.advanceTimersByTimeAsync(41_000);
    back('asha', 'direct');
    await flush();
    expect(sent).toEqual(['m1 all']);
  });
  it('with nobody else in the room there is nobody to miss it', () => {
    expect(setUp({}).box.post(hello)).toBe(true);
  });
  it('are not sent yet while nobody can be reached, and go out when somebody can', async () => {
    const { box, sent, turns, back } = setUp({ asha: null, ravi: 'away' });
    expect(box.post(hello)).toBe(false);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(turns).toEqual([]);
    back('asha', 'direct');
    await flush();
    expect(turns).toEqual([['m1', true]]);
    // ... and to the other one too, whenever that is.
    await vi.advanceTimersByTimeAsync(600_000);
    back('ravi', 'direct');
    await flush();
    expect(sent.filter((line) => line !== 'm1 all')).toEqual(['m1 asha', 'm1 ravi']);
    expect(turns).toHaveLength(1);
  });
  it('reach somebody whose line was dead already when they went out', async () => {
    const { box, room, sent, back } = setUp({ asha: 'direct' });
    box.post(hello);
    await vi.advanceTimersByTimeAsync(6_000);
    back('asha', 'relay'); // the direct line fell silent; the relays do not know yet
    room.set('asha', null);
    await vi.advanceTimersByTimeAsync(120_000);
    back('asha', 'direct');
    await flush();
    expect(sent).toEqual(['m1 all', 'm1 asha', 'm1 asha']);
  });
  it('are not kept for somebody who was not there', async () => {
    const { box, sent, back } = setUp({ asha: 'direct', ravi: 'away' });
    box.post(hello);
    back('ravi', 'direct');
    await flush();
    expect(sent).toEqual(['m1 all']);
  });
  it('never go to somebody who was let in later', async () => {
    const { box, sent, back } = setUp({ asha: 'direct' });
    box.post(hello);
    back('meera', 'direct');
    await flush();
    expect(sent).toEqual(['m1 all']);
  });
  it('over the relays they go twice', async () => {
    const { box, sent } = setUp({ asha: 'relay' });
    box.post(hello);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(sent).toEqual(['m1 all', 'm1 asha']);
  });
  it('one that could not go out says so and is tried again', async () => {
    const { box, sent, turns, state } = setUp({ asha: 'direct' });
    state.broken = true;
    expect(box.post(hello)).toBe(true);
    await flush();
    expect(turns).toEqual([['m1', false]]);
    await vi.advanceTimersByTimeAsync(11_000);
    expect(turns).toEqual([['m1', false]]);
    state.broken = false;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(turns).toEqual([['m1', false], ['m1', true]]);
    expect(sent).toEqual(['m1 asha']);
  });
  it('are dropped with the room', async () => {
    const { box, sent, turns, back } = setUp({ asha: null });
    box.post(hello);
    box.clear();
    back('asha', 'direct');
    await vi.advanceTimersByTimeAsync(600_000);
    expect(sent).toEqual(['m1 all']);
    expect(turns).toEqual([]);
  });
});
