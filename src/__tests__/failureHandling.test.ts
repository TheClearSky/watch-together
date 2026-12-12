/**
 * Step 3 of the 2026-12-12 review fixes: failures are shown, never swallowed.
 * - UI-3: a room that fails to open ends in an error status, with the
 *   half-built transport torn down (not "in the room" forever).
 * - UI-9: leave() finishes its reset even when a network step throws.
 * - UI-2: a failed identity READ never overwrites the stored identity.
 * - UI-8: a chat line sent while nobody is reachable is marked and sent again.
 */
import { describe, expect, it, vi } from 'vitest';
import type { KeyValueStore } from '@theclearsky/easy-folder-management-ui';
import { createEphemeralIdentity, loadIdentity } from '../room/identity';
import { RoomSession } from '../room/session';
import { createMemoryBusNetwork } from '../room/relayBus';
import { createMemoryNetwork } from '../room/transport';
import type { JoinTransport, TransportRoom } from '../room/transport';
import { RoomChat } from '../room/chat';
import { until } from './helpers/simulation';

function stubRoom(overrides: Partial<TransportRoom> = {}): TransportRoom {
  return {
    selfId: `stub-${Math.random().toString(36).slice(2)}`,
    send: async () => {},
    on: () => {},
    onPeerJoin: () => {},
    onPeerLeave: () => {},
    peers: () => [],
    closePeer: () => {},
    leave: async () => {},
    media: null,
    ...overrides,
  };
}

describe('opening a room that fails', () => {
  it('ends in an error status and tears the half-built transport down', async () => {
    const left = vi.fn(async () => {});
    const join: JoinTransport = async () => stubRoom({ leave: left });
    const session = new RoomSession({
      identity: await createEphemeralIdentity(),
      join,
      name: 'Deepak',
      // The rescue factory throws after WebRTC exists.
      joinBus: createMemoryBusNetwork().joinBus,
      rescue: () => {
        throw new Error('rescue exploded');
      },
    });
    await session.create('merry-otter-4821');
    const status = session.getSnapshot().status;
    expect(status.kind).toBe('error');
    expect(status.kind === 'error' && status.message).toContain('rescue exploded');
    expect(left).toHaveBeenCalled();
    expect(session.getSnapshot().code).toBeNull();
    // And it can be left and started again.
    await session.leave();
    expect(session.getSnapshot().status.kind).toBe('idle');
  });

  it('a transport that cannot be joined also ends in an error', async () => {
    const session = new RoomSession({
      identity: await createEphemeralIdentity(),
      join: async () => {
        throw new Error('no WebRTC here');
      },
      name: 'Deepak',
    });
    await session.join('merry-otter-4821');
    const status = session.getSnapshot().status;
    expect(status.kind === 'error' && status.message).toContain('no WebRTC here');
  });
});

describe('leaving when a step throws', () => {
  it('still resets to idle', async () => {
    const join: JoinTransport = async () =>
      stubRoom({
        leave: async () => {
          throw new Error('close failed');
        },
      });
    const session = new RoomSession({ identity: await createEphemeralIdentity(), join, name: 'Deepak' });
    await session.create('merry-otter-4821');
    expect(session.getSnapshot().status.kind).toBe('in-room');
    await session.leave();
    expect(session.getSnapshot().status.kind).toBe('idle');
    expect(session.getSnapshot().code).toBeNull();
    expect(session.transportRoom).toBeNull();
  });
});

function memoryStore(behaviour: { getFails?: number; hang?: boolean } = {}) {
  const data = new Map<string, unknown>();
  let failures = behaviour.getFails ?? 0;
  const sets: string[] = [];
  const store = {
    get: async <T>(key: string) => {
      if (behaviour.hang) return new Promise<T | undefined>(() => {});
      if (failures > 0) {
        failures -= 1;
        throw new Error('IndexedDB read failed');
      }
      return data.get(key) as T | undefined;
    },
    set: async (key: string, value: unknown) => {
      sets.push(key);
      data.set(key, value);
    },
    delete: async (key: string) => void data.delete(key),
    keys: async () => [...data.keys()],
  } as unknown as KeyValueStore;
  return { store, data, sets };
}

describe('loading the identity', () => {
  it('a read failure keeps the stored identity (a page-only key, nothing written)', async () => {
    const { store, data, sets } = memoryStore();
    const first = await loadIdentity(store);
    expect(sets).toEqual(['identity']);
    const stored = data.get('identity');
    const failing = memoryStore({ getFails: 2 });
    failing.data.set('identity', stored);
    const fallback = await loadIdentity(failing.store);
    expect(fallback.memberId).not.toBe(first.memberId);
    expect(failing.sets).toEqual([]);
    expect(failing.data.get('identity')).toBe(stored);
  });

  it('one failed read is retried and finds the real identity', async () => {
    const { store, data } = memoryStore();
    const first = await loadIdentity(store);
    const flaky = memoryStore({ getFails: 1 });
    flaky.data.set('identity', data.get('identity'));
    expect((await loadIdentity(flaky.store)).memberId).toBe(first.memberId);
  });

  it('storage that never answers times out to a page-only key', async () => {
    const { store, sets } = memoryStore({ hang: true });
    const identity = await loadIdentity(store, { timeoutMs: 50 });
    expect(identity.memberId).toBeTruthy();
    expect(sets).toEqual([]);
  });
});

describe('chat while nobody is reachable', () => {
  it('keeps the text when not connected at all', async () => {
    const session = new RoomSession({ identity: await createEphemeralIdentity(), join: createMemoryNetwork().join, name: 'Deepak' });
    const chat = new RoomChat(session);
    expect(chat.send('hello?')).toBe(false);
    expect(chat.getSnapshot().lines).toHaveLength(0);
  });

  it('marks a line sent into silence and sends it again when someone is back', async () => {
    const net = createMemoryNetwork();
    const owner = new RoomSession({ identity: await createEphemeralIdentity(), join: net.join, name: 'Deepak', heartbeatMs: 40, healthMs: 200 });
    const guest = new RoomSession({ identity: await createEphemeralIdentity(), join: net.join, name: 'Asha', heartbeatMs: 40, healthMs: 200 });
    const ownerChat = new RoomChat(owner);
    const guestChat = new RoomChat(guest);
    const code = await owner.create();
    await guest.join(code);
    await until(() => owner.getSnapshot().requests.length === 1, 'request', 6000);
    await owner.approve(guest.getSnapshot().me.memberId);
    await until(() => guest.getSnapshot().status.kind === 'in-room' && owner.getSnapshot().online.size === 2, 'in', 6000);
    // Kill the only path silently; wait until the owner notices.
    const [a, b] = [owner.transportRoom!.selfId, guest.transportRoom!.selfId];
    net.sim.kill(a, b);
    await until(() => owner.routeTo(guest.getSnapshot().me.memberId).length === 0, 'owner notices', 4000);
    expect(ownerChat.send('are you there?')).toBe(true);
    expect(ownerChat.getSnapshot().lines.at(-1)?.unsent).toBe(true);
    net.sim.heal(a, b);
    await until(() => guestChat.getSnapshot().lines.some((line) => line.text === 'are you there?'), 'resent', 6000);
    expect(ownerChat.getSnapshot().lines.at(-1)?.unsent).toBe(false);
    expect(guestChat.getSnapshot().lines.filter((line) => line.text === 'are you there?')).toHaveLength(1);
    await owner.leave();
    await guest.leave();
  });
});
