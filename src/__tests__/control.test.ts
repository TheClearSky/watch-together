/**
 * Step 4 of the 2026-12-12 review fixes: control handoff and leaving, as
 * mocked simulations (in-memory WebRTC + relay bus).
 * - UI-6 / SYNC-10: a control request is answered, withdrawn or expires —
 *   never stuck; a controller who left (or stays unreachable) loses control.
 * - SYNC-7: an older state arriving late is dropped.
 * - SYNC-11: a sharer who leaves ends the share for viewers at once.
 * - NET-7: a member who missed a handover still accepts the new owner.
 * - SYNC-8: My copy at its end stays on the last frame.
 */
import { describe, expect, it, vi } from 'vitest';
import { createEphemeralIdentity } from '../room/identity';
import { RoomSession } from '../room/session';
import { createMemoryBusNetwork } from '../room/relayBus';
import { createMemoryNetwork } from '../room/transport';
import { ShareController } from '../share/shareController';
import { decideCorrection } from '../sync/driftController';
import { capturableVideo, createMediaWire, fakeTrack, installMediaFakes, sleep, until } from './helpers/simulation';

vi.mock('../player/audioRouting', () => ({
  audioRouteFor: () => ({ context: null, setVolume() {}, streamTrack: () => fakeTrack('audio') }),
}));
installMediaFakes();

const TIMING = { heartbeatMs: 40, healthMs: 200, presenceMs: 150, busPeerTimeoutMs: 1000 };
const SHARE_TIMING = { staleMs: 400, resubscribeMs: 150, lostGraceMs: 900, controlWaitMs: 600, controllerGraceMs: 1500 };

async function makeWorld() {
  const net = createMemoryNetwork();
  const bus = createMemoryBusNetwork();
  const wire = createMediaWire();
  const add = async (name: string) => {
    const identity = await createEphemeralIdentity();
    const session = new RoomSession({ identity, join: net.join, joinBus: bus.joinBus, name, handshakeTimeoutMs: 2000, ...TIMING });
    const shares = new ShareController(session, Date.now, SHARE_TIMING);
    const media = wire.install(shares, () => session.transportRoom?.selfId);
    return { name, session, id: identity.memberId, shares, media, selfId: () => session.transportRoom!.selfId };
  };
  return { net, bus, add };
}
type Member = Awaited<ReturnType<Awaited<ReturnType<typeof makeWorld>>['add']>>;

async function room(owner: Member, ...guests: Member[]) {
  const code = await owner.session.create();
  owner.media.register();
  for (const guest of guests) {
    await guest.session.join(code);
    guest.media.register();
    await until(() => owner.session.getSnapshot().requests.some((r) => r.memberId === guest.id), `${guest.name} asks`, 6000);
    await owner.session.approve(guest.id);
    await until(() => guest.session.getSnapshot().status.kind === 'in-room', `${guest.name} in`, 6000);
  }
  const everyone = [owner, ...guests];
  await until(() => everyone.every((m) => m.session.getSnapshot().online.size === everyone.length), 'all online', 8000);
  return code;
}

function share(sharer: Member) {
  const video = capturableVideo();
  return sharer.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: video as unknown as HTMLVideoElement, file: null })!;
}

async function leaveAll(...members: Member[]) {
  for (const member of members) await member.session.leave();
}

describe('asking for control', () => {
  it('"No" ends the request on both sides, with a note for the asker', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const closed = vi.fn();
    pc.shares.onControlRequestClosed = closed;
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    phone.shares.requestControl(shareId);
    expect(phone.shares.getSnapshot().controlPending.has(shareId)).toBe(true);
    await until(() => pc.shares.getSnapshot().mine[0]?.controlRequests.length === 1, 'request arrives');
    pc.shares.denyControl(shareId, phone.id);
    await until(() => !phone.shares.getSnapshot().controlPending.has(shareId), 'no longer pending');
    expect(phone.shares.getSnapshot().controlNotes.get(shareId)).toMatch(/didn’t give you control/);
    expect(closed).toHaveBeenCalledWith(shareId, phone.id);
    await leaveAll(pc, phone);
  }, 20000);

  it('an unanswered request is withdrawn after the wait, on both sides', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const closed = vi.fn();
    pc.shares.onControlRequestClosed = closed;
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    phone.shares.requestControl(shareId);
    await until(() => pc.shares.getSnapshot().mine[0]?.controlRequests.length === 1, 'request arrives');
    await until(() => !phone.shares.getSnapshot().controlPending.has(shareId), 'withdrawn', 4000);
    expect(phone.shares.getSnapshot().controlNotes.get(shareId)).toMatch(/No answer/);
    await until(() => pc.shares.getSnapshot().mine[0]?.controlRequests.length === 0, 'gone at the sharer', 4000);
    expect(closed).toHaveBeenCalled();
    await leaveAll(pc, phone);
  }, 20000);

  it('Cancel withdraws it at the sharer', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    phone.shares.requestControl(shareId);
    await until(() => pc.shares.getSnapshot().mine[0]?.controlRequests.length === 1, 'request arrives');
    phone.shares.cancelControlRequest(shareId);
    expect(phone.shares.getSnapshot().controlPending.has(shareId)).toBe(false);
    await until(() => pc.shares.getSnapshot().mine[0]?.controlRequests.length === 0, 'cancelled at the sharer');
    await leaveAll(pc, phone);
  }, 20000);

  it('a sharer that cannot be reached is said so, not left pending', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    world.net.sim.kill(pc.selfId(), phone.selfId());
    world.bus.setOffline(0, true);
    await until(() => phone.session.routeTo(pc.id).length === 0, 'unreachable', 6000);
    phone.shares.requestControl(shareId);
    expect(phone.shares.getSnapshot().controlPending.has(shareId)).toBe(false);
    expect(phone.shares.getSnapshot().controlNotes.get(shareId)).toMatch(/Can’t reach/);
    world.bus.setOffline(0, false);
    world.net.sim.heal(pc.selfId(), phone.selfId());
    await leaveAll(pc, phone);
  }, 20000);
});

describe('a controller who goes away', () => {
  it('loses control at once when they leave the room', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    pc.shares.grantControl(shareId, phone.id);
    await until(() => phone.shares.hasControl(shareId), 'phone has control');
    await phone.session.leave();
    await until(() => pc.shares.getSnapshot().mine[0]?.controller === null, 'control back with the sharer', 4000);
    await pc.session.leave();
  }, 20000);

  it('loses control after the grace when they stay unreachable', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    pc.shares.grantControl(shareId, phone.id);
    await until(() => phone.shares.hasControl(shareId), 'phone has control');
    world.net.sim.kill(pc.selfId(), phone.selfId());
    world.bus.setOffline(1, true);
    const cut = Date.now();
    await until(() => pc.shares.getSnapshot().mine[0]?.controller === null, 'control back after the grace', 6000);
    expect(Date.now() - cut).toBeGreaterThanOrEqual(SHARE_TIMING.controllerGraceMs);
    world.bus.setOffline(1, false);
    world.net.sim.heal(pc.selfId(), phone.selfId());
    await leaveAll(pc, phone);
  }, 20000);

  it('keeps control through a short blip', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    pc.shares.grantControl(shareId, phone.id);
    await until(() => phone.shares.hasControl(shareId), 'phone has control');
    world.net.sim.kill(pc.selfId(), phone.selfId());
    await sleep(300); // the bus still carries Asha
    world.net.sim.heal(pc.selfId(), phone.selfId());
    await sleep(800);
    expect(pc.shares.getSnapshot().mine[0]?.controller).toBe(phone.id);
    await leaveAll(pc, phone);
  }, 20000);
});

describe('states and leaving', () => {
  it('an older state that arrives late is ignored', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const shareId = share(pc);
    await until(() => phone.shares.view(shareId)?.state !== null && !!phone.shares.view(shareId), 'state seen');
    const handle = (phone.shares as unknown as { onShareMessage(data: unknown, peerId: string): void }).onShareMessage.bind(phone.shares);
    const peer = phone.session.routeTo(pc.id)[0];
    const newer = { playing: true, t: 50, at: Date.now(), rate: 1 };
    const older = { playing: true, t: 10, at: Date.now() - 1000, rate: 1 };
    handle({ t: 'state', shareId, seq: 1_000_000, state: newer }, peer);
    expect(phone.shares.view(shareId)?.state?.t).toBe(50);
    handle({ t: 'state', shareId, seq: 999_999, state: older }, peer);
    expect(phone.shares.view(shareId)?.state?.t).toBe(50);
    await leaveAll(pc, phone);
  }, 20000);

  it('an older announce arriving after a grant does not take control away', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    pc.shares.grantControl(shareId, phone.id);
    await until(() => phone.shares.hasControl(shareId), 'phone has control');
    const handle = (phone.shares as unknown as { onShareMessage(data: unknown, peerId: string): void }).onShareMessage.bind(phone.shares);
    const view = phone.shares.view(shareId)!;
    // The announce sent before the grant (cseq 0), delivered late by a relay.
    handle({ t: 'announce', shareId, title: view.title, fingerprint: null, duration: null, streamable: true, controller: null, cseq: 0 }, phone.session.routeTo(pc.id)[0]);
    expect(phone.shares.hasControl(shareId)).toBe(true);
    await leaveAll(pc, phone);
  }, 20000);

  it('a sharer who leaves ends the share for viewers at once (no 30 s frozen frame)', async () => {
    const world = await makeWorld();
    const pc = await world.add('Deepak');
    const phone = await world.add('Asha');
    await room(pc, phone);
    const shareId = share(pc);
    await until(() => !!phone.shares.view(shareId), 'share seen');
    await pc.session.leave();
    await until(() => phone.shares.view(shareId)?.ended === true, 'ended', 2000);
    expect(phone.shares.getSnapshot().shares.some((view) => view.shareId === shareId)).toBe(false);
    await phone.session.leave();
  }, 20000);
});

describe('a missed handover', () => {
  it('a member offline during "Make owner" accepts the new owner when back', async () => {
    const world = await makeWorld();
    const a = await world.add('Deepak');
    const c = await world.add('Asha');
    const d = await world.add('Ravi');
    await room(a, c, d);
    // Ravi drops off completely (direct paths and relay socket).
    world.net.sim.kill(a.selfId(), d.selfId());
    world.net.sim.kill(c.selfId(), d.selfId());
    world.bus.setOffline(2, true);
    await until(() => a.session.routeTo(d.id).length === 0 && c.session.routeTo(d.id).length === 0, 'ravi unreachable', 6000);
    await a.session.transferOwnership(c.id);
    await until(() => c.session.getSnapshot().room?.owner === c.id && a.session.getSnapshot().room?.owner === c.id, 'handover done', 6000);
    // The new owner changes something after the handover (signed by Asha).
    c.session.setApprover(a.id, true);
    await sleep(300);
    expect(d.session.getSnapshot().room?.owner).toBe(a.id);
    // Ravi is back.
    world.bus.setOffline(2, false);
    world.net.sim.heal(a.selfId(), d.selfId());
    world.net.sim.heal(c.selfId(), d.selfId());
    await until(() => d.session.getSnapshot().room?.owner === c.id, 'ravi accepts the new owner', 8000);
    await until(
      () => d.session.getSnapshot().room?.version === c.session.getSnapshot().room?.version,
      'ravi has the new owner’s latest state',
      8000,
    );
    await leaveAll(a, c, d);
  }, 30000);
});

describe('My copy at its end', () => {
  const sharer = { playing: true, t: 99.9, at: 1000, rate: 1 };
  it('stays on the last frame instead of restarting from 0', () => {
    const correction = decideCorrection({ sharer, remoteNow: 1000, position: 100, playing: false, duration: 100 });
    expect(correction.kind).toBe('none');
  });
  it('a copy not yet at the end is paused at the end, not played', () => {
    const correction = decideCorrection({ sharer, remoteNow: 1000, position: 90, playing: false, duration: 100 });
    expect(correction).toMatchObject({ kind: 'pause', to: 100 });
  });
  it('far from the end it still starts playing with the sharer', () => {
    const correction = decideCorrection({ sharer: { ...sharer, t: 40 }, remoteNow: 1000, position: 39, playing: false, duration: 100 });
    expect(correction.kind).toBe('play');
  });
});
