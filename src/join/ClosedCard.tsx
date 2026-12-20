import type { RoomStatus } from '@theclearsky/easy-peer-room';
import { Button } from '../ui';
import type { DoorAction } from '../start/useDoorAction';
import { DoorCard } from './DoorCard';

/** Why the door is closed, in one sentence. */
function closedText(status: RoomStatus): string {
  switch (status.kind) {
    case 'rejected':
      if (status.reason === 'banned') return 'You were removed from that room.';
      if (status.reason === 'timeout') return 'Nobody let you in in time.';
      return 'Your request to join was declined.';
    case 'kicked':
      return 'You were removed from the room.';
    case 'ended':
      return 'The owner ended the room.';
    default:
      return 'Something went wrong connecting to the room.';
  }
}

/** Turned away, removed, ended or failed: the reason, and OK back to the start card. */
function ClosedCard({ code, status, action, onOk }: { code: string | null; status: RoomStatus; action: DoorAction; onOk(): void }) {
  const leaving = action.pending === 'leave';
  return (
    <DoorCard kicker={code ? `Room ${code}` : 'Watch together'} title="The doors are closed">
      <div role="alert">
        <p className="st-strong">{closedText(status)}</p>
        {status.kind === 'error' && status.message && <p className="st-soft">{status.message} — try again; if it keeps happening, reload the page.</p>}
      </div>
      <div className="st-door-acts">
        <Button variant="ink" data-wt="closed-ok" disabled={leaving} aria-busy={leaving || undefined} onClick={onOk}>
          {leaving && <i className="st-busy" aria-hidden="true" />}
          OK
        </Button>
      </div>
    </DoorCard>
  );
}

export { ClosedCard, closedText };
