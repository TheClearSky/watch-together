import { useEffect, useState, useSyncExternalStore } from 'react';
import { getLinkStatus, linkStatusVersion, subscribeLinkStatus } from '@theclearsky/easy-peer-room';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { wayOf } from './linkWay';
import type { PersonFacts, RoomFacts, Way } from './cardLines';

/** How often the open connections are asked which way they go. */
const ASK_MS = 3000;

type Media = { getPeers?(): Record<string, RTCPeerConnection> } | null;

/** What each connection said last. */
const said = new WeakMap<RTCPeerConnection, Way>();

function connectionsOf(session: RoomSession, memberId: string): RTCPeerConnection[] {
  const peers = (session.media as Media)?.getPeers?.() ?? {};
  return session.routeTo(memberId).flatMap((peerId) => peers[peerId] ?? []);
}

const othersIn = (snapshot: RoomSnapshot | null) =>
  Object.values(snapshot?.room?.members ?? {})
    .filter(({ id }) => id !== snapshot?.me.memberId)
    .sort((a, b) => a.admittedAt - b.admittedAt);

/** What this browser sees of the room right now. It asks nobody but its own connections. */
function useRoomFacts(session: RoomSession | null, snapshot: RoomSnapshot | null): { room: RoomFacts; now: number } {
  useSyncExternalStore(subscribeLinkStatus, linkStatusVersion);
  const [now, setNow] = useState(() => Date.now());
  const inside = snapshot?.status.kind === 'in-room';
  useEffect(() => {
    if (!session || !inside) return;
    let gone = false;
    const ask = async () => {
      const open = othersIn(session.getSnapshot()).flatMap(({ id }) => connectionsOf(session, id));
      await Promise.all(
        open.map(async (connection) => {
          try {
            const report = await connection.getStats();
            said.set(connection, wayOf(report.values() as Iterable<{ id: string; type: string }>));
          } catch {
            // Closed in the meantime.
          }
        }),
      );
      if (!gone) setNow(Date.now());
    };
    void ask();
    const asking = setInterval(() => void ask(), ASK_MS);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      gone = true;
      clearInterval(asking);
      clearInterval(clock);
    };
  }, [session, inside, snapshot]);

  const status = snapshot?.status;
  const room: RoomFacts =
    !session || !snapshot || !status
      ? { kind: 'none' }
      : status.kind === 'connecting'
        ? { kind: 'entering' }
        : status.kind === 'waiting'
          ? { kind: 'door', heard: status.heard, unreachable: status.unreachable ?? 0 }
          : status.kind === 'in-room'
            ? { kind: 'in', people: othersIn(snapshot).map(({ id, name }) => personFacts(session, snapshot, id, name)) }
            : { kind: 'none' };
  return { room, now };
}

function personFacts(session: RoomSession, snapshot: RoomSnapshot, id: string, name: string): PersonFacts {
  const here = snapshot.online.has(id);
  const direct = here && session.isDirect(id);
  const way: Way = direct ? (connectionsOf(session, id).map((connection) => said.get(connection)).find(Boolean) ?? 'linked') : here && session.routeTo(id).length > 0 ? 'messages' : 'none';
  return { id, name, way, dropped: snapshot.departed.get(id) === 'dropped', link: direct ? null : getLinkStatus(id) };
}

export { useRoomFacts };
