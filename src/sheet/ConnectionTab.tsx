import { useSyncExternalStore } from 'react';
import { validateRelay } from '@theclearsky/easy-peer-room';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { relayForm, relayUse } from '../connection/relay';
import { RelayForm } from '../connection/RelayForm';
import { printable, sameRelay } from '../connection/relayModel';
import { Rejoin } from '../connection/Rejoin';
import { TestCard } from '../connection/TestCard';
import { testCard } from '../connection/cardLines';
import { useRoomFacts } from '../connection/useRoomFacts';
import { NetworkCheck } from './NetworkCheck';
import { Kicker } from '../ui';
import '../connection/connection.css';

/** How this browser reaches the others, and a relay server for when it can't. */
function ConnectionTab({ session, snapshot }: { session: RoomSession | null; snapshot: RoomSnapshot | null }) {
  const { room, now } = useRoomFacts(session, snapshot);
  const { saved } = useSyncExternalStore(relayForm.subscribe, relayForm.getSnapshot);
  const inUse = useSyncExternalStore(relayUse.subscribe, relayUse.getSnapshot);
  const lines = testCard({
    room,
    now,
    relay: {
      saved: saved && printable(saved.url),
      problem: saved && validateRelay(saved),
      inUse: inUse === null ? 'none' : sameRelay(inUse, saved) ? 'saved' : 'another',
    },
  });
  return (
    <div className='wt-card-page' data-wt='connection-page'>
      <TestCard lines={lines} />
      <p className='wt-card-p wt-conn-intro'>
        Rooms connect people directly. Some networks can’t do that: many mobile carriers, some offices. A relay (TURN) server you have an account with then carries the film, still encrypted from end to end, and only where there is no direct way. The same
        Wi-Fi or one phone’s hotspot helps, too.
      </p>
      <RelayForm inside={room.kind !== 'none'} />
      <Rejoin session={session} inside={room.kind !== 'none'} atDoor={room.kind === 'door' || room.kind === 'entering'} />
      <NetworkCheck />
      <section className='wt-card-sec wt-card-hair'>
        <Kicker as='h3'>What this card prints</Kicker>
        <p className='wt-card-p'>Only what the app knows: whether the room answers, each direct link, who can’t be reached, and whether a relay is set. Nothing is guessed.</p>
      </section>
    </div>
  );
}

export { ConnectionTab };
