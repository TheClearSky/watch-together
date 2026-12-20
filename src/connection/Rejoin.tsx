import { useRef, useState, useSyncExternalStore } from 'react';
import type { RoomSession } from '@theclearsky/easy-peer-room';
import { Button } from '../ui';
import { relayForm, relayUse } from './relay';
import { sameRelay } from './relayModel';

type Going = { kind: 'idle' } | { kind: 'busy' } | { kind: 'done' } | { kind: 'failed'; why: string };

/** Whether the room I am in was entered with another relay server than the saved one. */
function useNeedsRejoin(inside: boolean): boolean {
  const { saved } = useSyncExternalStore(relayForm.subscribe, relayForm.getSnapshot);
  const inUse = useSyncExternalStore(relayUse.subscribe, relayUse.getSnapshot);
  return inside && !sameRelay(saved, inUse);
}

/**
 * Makes the room's connections again with the relay server that is saved now:
 * the same room, the same people, the same film. Nothing is asked twice, and
 * nobody has to let me in again.
 */
function Rejoin({ session, inside, atDoor }: { session: RoomSession | null; inside: boolean; atDoor: boolean }) {
  const behind = useNeedsRejoin(inside);
  const { saved, dirty } = useSyncExternalStore(relayForm.subscribe, relayForm.getSnapshot);
  const needed = behind && !dirty; // (first things first: what is typed gets saved or undone)
  const [going, setGoing] = useState<Going>({ kind: 'idle' });
  const busy = useRef(false);
  const rejoin = async () => {
    if (!session || busy.current) return;
    busy.current = true;
    setGoing({ kind: 'busy' });
    try {
      // (Without servers given, the room reads the saved one again.)
      const made = await session.restartTransport();
      setGoing(made ? { kind: 'done' } : { kind: 'failed', why: 'there was no connection to make again' });
    } catch (error) {
      setGoing({ kind: 'failed', why: error instanceof Error ? error.message : String(error) });
    } finally {
      busy.current = false;
    }
  };
  if (!inside || (!needed && going.kind === 'idle')) return null;
  const again = (
    <Button variant='act' data-wt='rejoin-now' onClick={() => void rejoin()}>
      {going.kind === 'failed' ? 'Try again' : 'Rejoin now'}
    </Button>
  );
  return (
    <p role='status' className='wt-card-p' data-wt='rejoin-line'>
      {going.kind === 'busy' && 'Rejoining…'}
      {going.kind === 'done' && !needed && 'Rejoined, with what is saved here.'}
      {going.kind === 'failed' && (
        <>
          Rejoining did not work ({going.why}). {atDoor ? 'Your knock is still out.' : 'You are still in the room.'} · {again}
        </>
      )}
      {needed && (going.kind === 'idle' || going.kind === 'done') && (
        <>
          {saved ? 'Saved. Rejoin to use it' : 'Rejoin to stop using it'} · {again}
          <br />
          {atDoor ? 'Your knock goes out again.' : 'You stay in the room and keep your film; the picture may stop for a few seconds.'}
        </>
      )}
    </p>
  );
}

export { Rejoin, useNeedsRejoin };
