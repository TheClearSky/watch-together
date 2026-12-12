/**
 * Mocked network simulations (2026-12-12 review: "stops working when I switch
 * wifi <-> mobile data", "joined while sharing, saw nothing", "a broken stream
 * never reconnects"). In-memory WebRTC + in-memory relay bus, with the
 * network's sim controls: kill a direct path silently, heal it, drop it,
 * re-form it, take a member's relay socket offline.
 */
import { describe, expect, it, vi } from 'vitest';
import { createEphemeralIdentity } from '../room/identity';
import type { Identity } from '../room/identity';
import { RoomSession } from '../room/session';
import { createMemoryBusNetwork } from '../room/relayBus';
import { createMemoryNetwork } from '../room/transport';
import type { JoinTransport, TransportRoom } from '../room/transport';
import { RoomChat } from '../room/chat';
import { ShareController } from '../share/shareController';
import { capturableVideo, createMediaWire, fakeTrack, installMediaFakes, sleep, until } from './helpers/simulation';

vi.mock('../player/audioRouting', () => ({
  audioRouteFor: () => ({ context: null, setVolume() {}, streamTrack: () => fakeTrack('audio') }),
}));
installMediaFakes();

const TIMING = { heartbeatMs: 40, healthMs: 200 };
const SHARE_TIMING = { staleMs: 400, resubscribeMs: 150, lostGraceMs: 900 };

/** A WebRTC transport that never connects anyone: the bus is the only path. */
const isolatedJoin: JoinTransport = async () => {
  const room: TransportRoom = {
    selfId: `iso-${Math.random().toString(36).slice(2)}`,
    send: async () => {},
    on: () => {},
    onPeerJoin: () => {},
    onPeerLeave: () => {},
    peers: () => [],
    closePeer: () => {},
    leave: async () => {},
    media: null,
  };
  return room;
};

type Member = Awaited<ReturnType<typeof makeWorld>>['add'] extends (...args: never[]) => Promise<infer M> ? M : never;

async function makeWorld(options: { direct: boolean }) {
  const net = createMemoryNetwork();
  const bus = createMemoryBusNetwork();
  const wire = createMediaWire();
  const add = async (name: string, identity?: Identity) => {
    const id = identity ?? (await createEphemeralIdentity());
    const session = new RoomSession({
      identity: id,
      join: options.direct ? net.join : isolatedJoin,
      joinBus: bus.joinBus,
      name,
      handshakeTimeoutMs: 2000,
      ...TIMING,
    });
    const shares = new ShareController(session, Date.now, SHARE_TIMING);
    const media = wire.install(shares, () => session.transportRoom?.selfId);
    const chat = new RoomChat(session);
    return { name, session, id: id.memberId, identity: id, shares, chat, media, selfId: () => session.transportRoom!.selfId };
  };
  return { net, bus, wire, add };
}

async function admitted(owner: Member, guest: Member) {
  const code = await owner.session.create();
  owner.media.register();
  await guest.session.join(code);
  guest.media.register();
  await until(() => owner.session.getSnapshot().requests.length === 1, 'join request', 6000);
  await owner.session.approve(guest.id);
  await until(() => guest.session.getSnapshot().status.kind === 'in-room', 'guest in', 6000);
  await until(() => owner.session.getSnapshot().online.size === 2 && guest.session.getSnapshot().online.size === 2, 'both online', 6000);
  return code;
}

const chatCount = (m: Member, text: string) => m.chat.getSnapshot().lines.filter((line) => line.text === text).length;

describe('resilience simulations', () => {
  it('a silently dead direct path loses nothing: the bus carries on at once, and the healed path takes over again', async () => {
    const world = await makeWorld({ direct: true });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    await admitted(deepak, asha);
    await until(() => asha.session.isDirect(deepak.id) && deepak.session.isDirect(asha.id), 'direct both ways', 6000);

    deepak.chat.send('before');
    await until(() => chatCount(asha, 'before') === 1, 'before arrives');

    // The phone switches networks: the direct path dies, nobody knows yet.
    world.net.sim.kill(deepak.selfId(), asha.selfId());
    deepak.chat.send('during'); // sent BEFORE the death is detected
    await until(() => chatCount(asha, 'during') === 1, 'message sent into the dead path still arrives (bus copy)', 2000);

    // Within the health window the member falls back to the bus.
    await until(() => !asha.session.isDirect(deepak.id), 'Asha sees the direct path as dead', 2000);
    expect(asha.session.routeTo(deepak.id)).toEqual(['bus:' + deepak.id]);
    expect(asha.session.getSnapshot().online.has(deepak.id)).toBe(true);
    asha.chat.send('reply over bus');
    await until(() => chatCount(deepak, 'reply over bus') === 1, 'replies flow over the bus');

    // The path heals: direct again, bus peer gone, nothing doubled.
    world.net.sim.heal(deepak.selfId(), asha.selfId());
    await until(() => asha.session.isDirect(deepak.id) && deepak.session.isDirect(asha.id), 'direct again', 2000);
    await until(() => !asha.session.peersOfMember(deepak.id).some((p) => p.startsWith('bus:')), 'bus peer dropped');
    deepak.chat.send('after');
    await until(() => chatCount(asha, 'after') === 1, 'after arrives');
    await sleep(200);
    for (const text of ['before', 'during', 'after']) expect(chatCount(asha, text)).toBe(1);
    expect(chatCount(deepak, 'reply over bus')).toBe(1);
    await deepak.session.leave();
    await asha.session.leave();
  }, 20000);

  it('the stream comes back by itself after the direct connection drops and re-forms', async () => {
    const world = await makeWorld({ direct: true });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    await admitted(deepak, asha);
    await until(() => asha.session.isDirect(deepak.id), 'direct', 6000);
    const video = capturableVideo();
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: video as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.view(shareId)?.streamable === true, 'share seen');
    asha.shares.watchStream(shareId);
    await until(() => asha.shares.getSnapshot().streams.has(shareId), 'stream arrives');
    const sentBefore = world.wire.log.added.length;

    world.net.sim.drop(deepak.selfId(), asha.selfId());
    await until(() => !asha.shares.getSnapshot().streams.has(shareId), 'dead stream removed');
    // The share itself stays (state keeps coming over the bus).
    await sleep(600);
    expect(asha.shares.view(shareId)?.ended).toBe(false);
    expect(asha.shares.view(shareId)?.lost).toBe(false);

    await world.net.sim.reconnect(deepak.selfId(), asha.selfId());
    await until(() => asha.shares.getSnapshot().streams.has(shareId), 'stream back after the connection re-forms', 4000);
    expect(world.wire.log.added.length).toBeGreaterThan(sentBefore);
    await deepak.session.leave();
    await asha.session.leave();
  }, 20000);

  it('Reconnect sends the viewer a NEW stream object (a reused one arrives empty in Chrome)', async () => {
    const world = await makeWorld({ direct: true });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    await admitted(deepak, asha);
    await until(() => asha.session.isDirect(deepak.id), 'direct', 6000);
    const video = capturableVideo();
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: video as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.view(shareId)?.streamable === true, 'share seen');
    asha.shares.watchStream(shareId);
    await until(() => asha.shares.getSnapshot().streams.has(shareId), 'stream arrives');
    const first = asha.shares.getSnapshot().streams.get(shareId);
    asha.shares.reconnectStream(shareId);
    await until(() => {
      const now = asha.shares.getSnapshot().streams.get(shareId);
      return now !== undefined && now !== first;
    }, 'a different stream object after Reconnect', 4000);
    const sent = world.wire.log.added.filter((entry) => entry.to === asha.selfId()).map((entry) => entry.stream);
    expect(new Set(sent).size).toBe(sent.length);
    expect(world.wire.log.removed).toBeGreaterThan(0);
    // The viewer's stream carries the share's live tracks.
    const latest = asha.shares.getSnapshot().streams.get(shareId)!;
    expect(latest.getVideoTracks()[0].readyState).toBe('live');
    await deepak.session.leave();
    await asha.session.leave();
  }, 20000);

  it('a stream over a silently dead path is dropped and comes back when the path heals', async () => {
    const world = await makeWorld({ direct: true });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    await admitted(deepak, asha);
    await until(() => asha.session.isDirect(deepak.id), 'direct', 6000);
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: capturableVideo() as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.view(shareId)?.streamable === true, 'share seen');
    asha.shares.watchStream(shareId);
    await until(() => asha.shares.getSnapshot().streams.has(shareId), 'stream arrives');

    world.net.sim.kill(deepak.selfId(), asha.selfId());
    await until(() => !asha.shares.getSnapshot().streams.has(shareId), 'stream dropped once the path is known dead', 2000);
    world.net.sim.heal(deepak.selfId(), asha.selfId());
    await until(() => asha.shares.getSnapshot().streams.has(shareId), 'stream back after healing', 4000);
    await deepak.session.leave();
    await asha.session.leave();
  }, 20000);

  it('a late joiner over the bus sees a running share even when its announces are lost', async () => {
    const world = await makeWorld({ direct: false });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    // Lose the first two announces Deepak sends (start + newcomer greeting).
    let dropped = 0;
    const internals = deepak.shares as unknown as { send(message: { t: string }, target?: unknown): void };
    const realSend = internals.send.bind(deepak.shares);
    internals.send = (message, target) => {
      if (message.t === 'announce' && dropped < 2) {
        dropped += 1;
        return;
      }
      realSend(message, target);
    };
    const code = await deepak.session.create();
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'late.mp4', element: capturableVideo() as unknown as HTMLVideoElement, file: null })!;
    await asha.session.join(code);
    await until(() => deepak.session.getSnapshot().requests.length === 1, 'request', 6000);
    await deepak.session.approve(asha.id);
    await until(() => asha.session.getSnapshot().status.kind === 'in-room', 'in', 6000);
    await until(() => asha.shares.view(shareId)?.title === 'late.mp4', 'Asha learns the share by asking', 6000);
    expect(dropped).toBe(2);
    await deepak.session.leave();
    await asha.session.leave();
  }, 20000);

  it('a viewer who reloads (same person, new page, no goodbye) gets the running share again', async () => {
    const world = await makeWorld({ direct: false });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    const code = await admitted(deepak, asha);
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: capturableVideo() as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.view(shareId) !== undefined, 'share seen');
    // The page goes away without a goodbye (its socket simply dies)…
    world.bus.setOffline(1, true);
    // …and the same person opens the room again in a new page.
    const again = await world.add('Asha', asha.identity);
    await again.session.join(code);
    await until(() => again.session.getSnapshot().status.kind === 'in-room', 'back in the room', 6000);
    await until(() => again.shares.view(shareId)?.title === 'film.mp4', 'the new page sees the share', 6000);
    await deepak.session.leave();
    await again.session.leave();
  }, 20000);

  it('a member whose relay socket was down while the room changed is resynced when back', async () => {
    const world = await makeWorld({ direct: false });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    await admitted(deepak, asha);
    world.bus.setOffline(1, true); // Asha's socket dies
    deepak.session.setShareRule(asha.id, 'deny');
    await sleep(300);
    expect(asha.session.getSnapshot().room?.shareRules[asha.id]).toBeUndefined(); // she missed it
    world.bus.setOffline(1, false); // back: she announces herself, Deepak sees she is behind
    await until(() => asha.session.getSnapshot().room?.shareRules[asha.id] === 'deny', 'Asha resynced', 4000);
    await deepak.session.leave();
    await asha.session.leave();
  }, 20000);

  it('a sharer that goes quiet shows as lost, ends after the grace, and comes back when it is heard again', async () => {
    const world = await makeWorld({ direct: false });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    await admitted(deepak, asha);
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: capturableVideo() as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.view(shareId)?.state != null, 'state flowing');
    world.bus.setOffline(0, true); // Deepak's socket dies
    await until(() => asha.shares.view(shareId)?.lost === true, 'lost after silence', 3000);
    await until(() => asha.shares.view(shareId)?.ended === true, 'ended after the grace', 3000);
    world.bus.setOffline(0, false);
    await until(() => asha.shares.view(shareId)?.ended === false && asha.shares.view(shareId)?.lost === false, 'back when heard again', 4000);
    await deepak.session.leave();
    await asha.session.leave();
  }, 20000);

  it('a stream request over the bus (no media path) is ignored, and a real end stays ended', async () => {
    const world = await makeWorld({ direct: false });
    const deepak = await world.add('Deepak');
    const asha = await world.add('Asha');
    await admitted(deepak, asha);
    const shareId = deepak.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: capturableVideo() as unknown as HTMLVideoElement, file: null })!;
    await until(() => asha.shares.view(shareId) !== undefined, 'share seen');
    asha.shares.watchStream(shareId);
    await sleep(400);
    expect(world.wire.log.added).toHaveLength(0);
    expect(deepak.shares.isStreamingTo(shareId, 'bus:' + asha.id)).toBe(false);
    deepak.shares.stopShare(shareId);
    await until(() => asha.shares.view(shareId)?.ended === true, 'ended');
    await sleep(300);
    expect(asha.shares.view(shareId)?.ended).toBe(true);
    await deepak.session.leave();
    await asha.session.leave();
  }, 20000);
});
