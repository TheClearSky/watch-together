/** The chat on real room sessions, over an in-memory network and relay bus. */
import { describe, expect, it, vi } from 'vitest';
import { createEphemeralIdentity, createMemoryBusNetwork, createMemoryNetwork, RoomSession } from '@theclearsky/easy-peer-room';
import type { Identity, StoredRoom } from '@theclearsky/easy-peer-room';
import { capturableVideo, fakeTrack, installMediaFakes, sleep, until } from '../../__tests__/helpers/simulation';
import { RoomChat } from '../../room/chat';
import { ShareController } from '../../share/shareController';
import { isNews, messagesOf } from '../model';
import { newsWords } from '../news';

vi.mock('../../player/audioRouting', () => ({
  audioRouteFor: () => ({ context: null, setVolume() {}, streamTrack: () => fakeTrack('audio') }),
}));
installMediaFakes();

const TIMING = { heartbeatMs: 40, healthMs: 200, presenceMs: 150, busPeerTimeoutMs: 1000, handshakeTimeoutMs: 2000 };

function makeWorld() {
  const net = createMemoryNetwork();
  const bus = createMemoryBusNetwork();
  const add = async (name: string, page: { identity?: Identity; stored?: StoredRoom | null } = {}) => {
    const identity = page.identity ?? (await createEphemeralIdentity());
    const store = { room: page.stored ?? null };
    const storage = { load: () => store.room, save: (room: StoredRoom | null) => void (store.room = room) };
    const session = new RoomSession({ identity, join: net.join, joinBus: bus.joinBus, name, storage, ...TIMING });
    const shares = new ShareController(session);
    const chat = new RoomChat(session, shares);
    return { name, id: identity.memberId, identity, store, session, shares, chat };
  };
  return { net, add };
}
type Person = Awaited<ReturnType<ReturnType<typeof makeWorld>['add']>>;

const inRoom = ({ session }: Person) => session.getSnapshot().status.kind === 'in-room';
const online = ({ session }: Person) => session.getSnapshot().online.size;
async function letIn(owner: Person, code: string, guest: Person, here: number) {
  await guest.session.join(code);
  await until(() => owner.session.getSnapshot().requests.some((ask) => ask.memberId === guest.id), `${guest.name} asks`, 6000);
  await owner.session.approve(guest.id);
  await until(() => inRoom(guest) && online(owner) === here && online(guest) === here, `${guest.name} in`, 8000);
}
const leave = async (...people: Person[]) => {
  for (const person of people) await person.session.leave();
};
const news = ({ chat }: Person) =>
  chat.getSnapshot().lines.filter(isNews).map((line) => {
    const { before, holder = '', after } = newsWords(line.news);
    return before + holder + after;
  });
const texts = ({ chat }: Person) => messagesOf(chat.getSnapshot().lines).map((line) => line.text);

describe('a room’s chat', () => {
  it('a new room has lost nothing; whoever comes later has', async () => {
    const world = makeWorld();
    const dev = await world.add('Dev');
    const asha = await world.add('Asha');
    expect(dev.chat.getSnapshot().connected).toBe(false);
    const code = await dev.session.create();
    expect(dev.chat.getSnapshot()).toMatchObject({ connected: true, earlierGone: false });
    await letIn(dev, code, asha, 2);
    expect(dev.chat.getSnapshot().earlierGone).toBe(false);
    expect(asha.chat.getSnapshot()).toMatchObject({ connected: true, earlierGone: true, lines: [] });
    await leave(dev, asha);
    expect(dev.chat.getSnapshot()).toMatchObject({ connected: false, lines: [] });
  }, 20_000);

  it('each page writes the room’s own lines for itself, once', async () => {
    const world = makeWorld();
    const [dev, asha, meera] = [await world.add('Dev'), await world.add('Asha'), await world.add('Meera')];
    const code = await dev.session.create();
    await letIn(dev, code, asha, 2);
    const shareId = dev.shares.startShare({ tabId: 'file:x', title: 'film.mp4', element: capturableVideo() as unknown as HTMLVideoElement, file: null })!;
    await until(() => !!asha.shares.view(shareId), 'the film is seen');
    dev.shares.grantControl(shareId, asha.id);
    await until(() => asha.shares.hasControl(shareId), 'Asha has the remote');
    await letIn(dev, code, meera, 3);
    await until(() => online(asha) === 3, 'Asha sees Meera');
    await dev.session.transferOwnership(asha.id);
    await until(() => asha.session.getSnapshot().room?.owner === asha.id && meera.session.getSnapshot().room?.owner === asha.id, 'Asha owns the room', 4000);
    // Every direct line dies and heals: said already.
    world.net.sim.kill(dev.session.transportRoom!.selfId, asha.session.transportRoom!.selfId);
    await until(() => !asha.session.isDirect(dev.id), 'gone quiet', 3000);
    world.net.sim.heal(dev.session.transportRoom!.selfId, asha.session.transportRoom!.selfId);
    await until(() => asha.session.isDirect(dev.id), 'back', 3000);
    await sleep(300);
    expect(news(dev)).toEqual(['Asha is at the door', 'Asha came in', 'Dev gave Asha the remote', 'Meera is at the door', 'Meera came in', 'Asha is now the room owner']);
    // Only those who may answer know who is at the door.
    expect(news(asha)).toEqual(['Dev gave Asha the remote', 'Meera came in', 'Asha is now the room owner']);
    expect(news(meera)).toEqual(['Asha is now the room owner']);
    for (const person of [dev, asha, meera]) expect(texts(person)).toEqual([]);
    expect(asha.chat.getSnapshot().unread).toBe(0);
    await leave(dev, asha, meera);
  }, 30_000);

  it('a page that was reloaded says nothing about what was so before', async () => {
    const world = makeWorld();
    const dev = await world.add('Dev');
    const asha = await world.add('Asha');
    const code = await dev.session.create();
    await letIn(dev, code, asha, 2);
    await until(() => asha.store.room?.envelope != null, 'the room is kept for a reload');
    const stored = asha.store.room;
    world.net.sim.kill(dev.session.transportRoom!.selfId, asha.session.transportRoom!.selfId);
    const again = await world.add('Asha', { identity: asha.identity, stored });
    await again.session.resume();
    await until(() => inRoom(again) && online(again) === 2, 'back in', 6000);
    dev.chat.send('there you are');
    await until(() => texts(again).length === 1, 'the chat goes on', 4000);
    expect(news(again)).toEqual([]);
    expect(again.chat.getSnapshot().earlierGone).toBe(true);
    expect(news(dev)).toEqual(['Asha is at the door', 'Asha came in']);
    await leave(dev, again);
  }, 20_000);

  it('sends a message’s id, words and time, and nothing of its own lines', async () => {
    const world = makeWorld();
    const dev = await world.add('Dev');
    const asha = await world.add('Asha');
    const code = await dev.session.create();
    const sent = vi.spyOn(dev.session.transportRoom!, 'send');
    await letIn(dev, code, asha, 2);
    dev.chat.send('  popcorn ready?  ');
    await until(() => texts(asha).length === 1, 'it arrives');
    const onWire = sent.mock.calls.filter(([action]) => action === 'chat').map(([, data]) => data);
    expect(onWire).toEqual([{ id: expect.any(String), text: 'popcorn ready?', at: expect.any(Number) }]);
    expect(news(dev)).toHaveLength(2);
    await leave(dev, asha);
  }, 20_000);

  it('counts what came while nobody looked, and nothing while somebody does', async () => {
    const world = makeWorld();
    const dev = await world.add('Dev');
    const asha = await world.add('Asha');
    await letIn(dev, await dev.session.create(), asha, 2);
    const say = async (text: string) => {
      asha.chat.send(text);
      await until(() => texts(dev).includes(text), text);
      return dev.chat.getSnapshot().unread;
    };
    expect(await say('one')).toBe(1);
    expect(await say('two')).toBe(2);
    dev.chat.look(true);
    expect(dev.chat.getSnapshot().unread).toBe(0);
    expect(await say('three')).toBe(0);
    dev.chat.look(false); // closed, covered, or the page went to the back
    expect(await say('four')).toBe(1);
    expect(dev.chat.send('mine')).toBe(true);
    expect(dev.chat.getSnapshot().unread).toBe(1);
    await leave(dev, asha);
  }, 20_000);

  it('a message to a friend who lost the connection waits for them, though nobody else is here', async () => {
    const world = makeWorld();
    const dev = await world.add('Dev');
    const asha = await world.add('Asha');
    const code = await dev.session.create();
    expect(dev.chat.send('anybody?')).toBe(true);
    expect(messagesOf(dev.chat.getSnapshot().lines)[0].unsent).toBeUndefined(); // nobody to miss it
    await letIn(dev, code, asha, 2);
    await until(() => asha.store.room?.envelope != null, 'the room is kept for a reload');
    const stored = asha.store.room;
    await sleep(100); // the decision that let her in is still being checked
    await asha.session.leave({ silent: true });
    await until(() => online(dev) === 1, 'Asha is gone', 6000);
    dev.chat.send('are you there?');
    expect(messagesOf(dev.chat.getSnapshot().lines).at(-1)!.unsent).toBe(true);
    const again = await world.add('Asha', { identity: asha.identity, stored });
    await again.session.resume();
    await until(() => texts(again).length > 0, 'it went out by itself', 8000);
    expect(texts(again)).toEqual(['are you there?']);
    await until(() => messagesOf(dev.chat.getSnapshot().lines).at(-1)!.unsent === false, 'and says so', 4000);
    await leave(dev, again);
  }, 30_000);

  it('forgets the draft with the room, not before', async () => {
    const world = makeWorld();
    const dev = await world.add('Dev');
    await dev.session.create();
    dev.chat.draft = 'half a sent';
    dev.chat.look(false);
    expect(dev.chat.draft).toBe('half a sent');
    await dev.session.leave();
    expect(dev.chat.draft).toBe('');
  });
});
