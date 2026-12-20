/** What the relays tell at the door when there is no direct connection: somebody who knocked and went, and a "no". */
import { describe, expect, it } from 'vitest';
import { createEphemeralIdentity, createMemoryBusNetwork, RoomSession, seal } from '@theclearsky/easy-peer-room';
import type { JoinTransport, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { NO_NEWS, watchDoor, withDoorNews } from '../room/doorWatch';

async function until(check: () => boolean, label: string) {
  const end = Date.now() + 4000;
  while (!check()) {
    if (Date.now() > end) throw new Error(`timed out waiting for: ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

const isolatedJoin: JoinTransport = async () => ({ selfId: `iso-${Math.random()}`, send: async () => {}, on: () => {}, onPeerJoin: () => {}, onPeerLeave: () => {}, peers: () => [], closePeer: () => {}, leave: async () => {}, media: null });

async function member(network: ReturnType<typeof createMemoryBusNetwork>, name: string) {
  const identity = await createEphemeralIdentity();
  const door = watchDoor(network.joinBus, identity.memberId);
  const session = new RoomSession({ identity, join: isolatedJoin, joinBus: door.join, name, handshakeTimeoutMs: 2000 });
  return { identity, session, door, id: identity.memberId, now: () => withDoorNews(session.getSnapshot(), door.getSnapshot()) };
}

async function knocking() {
  const network = createMemoryBusNetwork();
  const asha = await member(network, 'Asha');
  const meera = await member(network, 'Meera');
  const code = await asha.session.create();
  await meera.session.join(code);
  await until(() => asha.now().requests.length === 1 && meera.now().room !== null, 'the knock arrives');
  return { network, asha, meera, code };
}

describe('at the door, over the relays only', () => {
  it('a knock that was taken back is gone on the other side, and one that comes again is new', async () => {
    const { asha, meera, code } = await knocking();
    const first = asha.now().requests[0].since;
    await meera.session.leave();
    await until(() => asha.now().requests.length === 0, 'the knock is withdrawn');
    await new Promise((resolve) => setTimeout(resolve, 20));
    await meera.session.join(code);
    await until(() => asha.now().requests.length === 1, 'the knock is back');
    expect(asha.now().requests[0].since).toBeGreaterThan(first);
    await asha.session.approve(meera.id);
    await until(() => meera.now().status.kind === 'in-room', 'let in');
  });
  it('a "no" reaches whoever knocked, and not the next time they knock', async () => {
    const { asha, meera, code } = await knocking();
    await asha.session.reject(meera.id);
    await until(() => meera.now().status.kind === 'rejected', 'turned away');
    await meera.session.leave();
    expect(meera.now().status.kind).toBe('idle');
    await meera.session.join(code);
    expect(meera.now().status.kind).toBe('waiting');
  });
  it('a knock is heard only while somebody who may have heard it is there', async () => {
    const { asha, meera } = await knocking();
    await until(() => meera.door.getSnapshot().inside.size > 0, 'she says she is in the room');
    const door = meera.door.getSnapshot();
    expect([...door.inside]).toEqual([asha.id]);
    const heard = { ...meera.session.getSnapshot(), status: { kind: 'waiting' as const, since: Date.now(), heard: 1 } };
    expect(withDoorNews(heard, door).status).toMatchObject({ heard: 1 });
    expect(withDoorNews(heard, NO_NEWS).status).toMatchObject({ heard: 1 });
    expect(withDoorNews(heard, { ...door, gone: new Set([asha.id]) }).status).toMatchObject({ heard: 0 });
    expect(withDoorNews(heard, { ...door, gone: new Set([asha.id]), inside: new Set([asha.id, 'ravi']) }).status).toMatchObject({ heard: 1 });
  });
  it('somebody in the room who stops answering is not there, until they speak again', async () => {
    const network = createMemoryBusNetwork();
    const [asha, meera] = [await createEphemeralIdentity(), await createEphemeralIdentity()];
    const door = watchDoor(network.joinBus, meera.memberId);
    const bus = await door.join('room', 'x', { onMessage: () => {} });
    const say = async (who: typeof asha, data: object) => bus.send(JSON.stringify(await seal(who, 'wt-bus', { room: 'room', action: 'bus-presence', data, at: Date.now() })));
    await say(asha, { inRoom: true });
    await until(() => door.getSnapshot().inside.has(asha.memberId), 'she is in the room');
    for (let i = 0; i < 3; i++) await say(meera, { inRoom: false });
    for (let i = 0; i < 9; i++) await say(meera, { inRoom: false, reply: true });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(door.getSnapshot().silent).toBe(false);
    await say(meera, { inRoom: false });
    await until(() => door.getSnapshot().silent, 'she is silent');
    const heard = { status: { kind: 'waiting', since: 1, heard: 1 }, requests: [] } as unknown as RoomSnapshot;
    expect(withDoorNews(heard, door.getSnapshot()).status).toMatchObject({ heard: 0 });
    door.answered(); // over a direct connection
    expect(withDoorNews(heard, door.getSnapshot()).status).toMatchObject({ heard: 1 });
    for (let i = 0; i < 4; i++) await say(meera, { inRoom: false });
    await until(() => door.getSnapshot().silent, 'silent again');
    await say(asha, { inRoom: true });
    await until(() => !door.getSnapshot().silent, 'she is back');
  });
  it('believes nobody who speaks for somebody else', async () => {
    const { network, asha, meera } = await knocking();
    const stranger = await createEphemeralIdentity();
    const room = (asha.session as unknown as { roomId: string }).roomId;
    const bus = await network.joinBus(room, 'x', { onMessage: () => {} });
    const goodbye = await seal(stranger, 'wt-bus', { room, action: 'bus-bye', data: {}, at: Date.now() });
    bus.send(JSON.stringify({ ...goodbye, by: meera.id }));
    const no = await seal(stranger, 'wt-decision', { kind: 'rejected', room, member: meera.id });
    bus.send(JSON.stringify(await seal(stranger, 'wt-bus', { room, action: 'decision', data: { d: no }, at: Date.now() })));
    bus.send('not ours');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(asha.now().requests).toHaveLength(1);
    expect(meera.now().status.kind).toBe('waiting');
  });
});
