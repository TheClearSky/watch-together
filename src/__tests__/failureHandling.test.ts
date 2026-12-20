/**
 * Step 3 of the 2026-12-12 review fixes: failures are shown, never swallowed.
 * - UI-8: a chat line sent while nobody is reachable is marked and sent again.
 *
 * (UI-3, UI-9 and UI-2 — the room and identity parts — moved to
 * @theclearsky/easy-peer-room with the room code.)
 */
import { describe, expect, it } from 'vitest';
import { createEphemeralIdentity, createMemoryNetwork, RoomSession } from '@theclearsky/easy-peer-room';
import { messagesOf } from '../chat/model';
import { RoomChat } from '../room/chat';
import { until } from './helpers/simulation';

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
    expect(messagesOf(ownerChat.getSnapshot().lines).at(-1)?.unsent).toBe(true);
    net.sim.heal(a, b);
    await until(() => messagesOf(guestChat.getSnapshot().lines).some((line) => line.text === 'are you there?'), 'resent', 6000);
    expect(messagesOf(ownerChat.getSnapshot().lines).at(-1)?.unsent).toBe(false);
    expect(messagesOf(guestChat.getSnapshot().lines).filter((line) => line.text === 'are you there?')).toHaveLength(1);
    await owner.leave();
    await guest.leave();
  });
});
