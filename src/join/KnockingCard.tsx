import { useEffect, useState } from 'react';
import type { RoomStatus } from '@theclearsky/easy-peer-room';
import { Button, Stamp } from '../ui';
import type { DoorAction } from '../start/useDoorAction';
import type { ProfileState } from '../start/useProfile';
import { DoorCard } from './DoorCard';
import { roomTitle } from './roomTitle';

/** Before this, silence is normal: the room is still being looked for. */
const NOBODY_YET_MS = 15_000;

function knockText(waiting: Extract<RoomStatus, { kind: 'waiting' }> | null, now: number): string {
  if (!waiting) return 'Looking for the room…';
  if (waiting.heard > 0) return 'Someone’s there — waiting for them to let you in.';
  if ((waiting.unreachable ?? 0) > 0)
    return 'Found the room, but your network and theirs can’t connect directly (common with mobile data). Join the same Wi-Fi, use one phone’s hotspot, or add a relay in Connection settings.';
  if (now - waiting.since > NOBODY_YET_MS)
    return 'Nobody from this room is online yet. The person who made it needs to keep the page open (on a phone: screen on, browser in front) — or check the code.';
  return 'Looking for the room…';
}

type KnockingCardProps = {
  code: string | null;
  status: RoomStatus;
  profile: ProfileState;
  action: DoorAction;
  onCancel(): void;
  onDetails(): void;
  onOpenConnection(): void;
};

/** The knock is out: who was heard, what is in the way, and the way back. */
function KnockingCard({ code, status, profile, action, onCancel, onDetails, onOpenConnection }: KnockingCardProps) {
  const waiting = status.kind === 'waiting' ? status : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one clock per knock
  }, [waiting?.since]);
  const noPath = waiting !== null && (waiting.unreachable ?? 0) > 0 && waiting.heard === 0;
  const cancelling = action.pending === 'leave';
  return (
    <DoorCard kicker="Knock, knock" title={code ? roomTitle(code) : 'Looking for the room'}>
      <div className="st-knock">
        <Stamp name={profile.name} seed={profile.avatar} size="md" />
        <div role="status">
          <p className="st-strong">Asking to join {code}…</p>
          <p className="st-soft">{knockText(waiting, now)}</p>
        </div>
      </div>
      <div className="st-door-acts">
        <Button variant={noPath ? 'line' : 'ink'} data-wt="cancel-knock" disabled={cancelling} aria-busy={cancelling || undefined} onClick={onCancel}>
          {cancelling && <i className="st-busy" aria-hidden="true" />}
          {cancelling ? 'Cancelling…' : 'Cancel'}
        </Button>
        {noPath ? (
          <Button variant="ink" onClick={onOpenConnection}>
            Connection settings
          </Button>
        ) : (
          <Button variant="line" onClick={onDetails}>
            Details
          </Button>
        )}
      </div>
    </DoorCard>
  );
}

export { KnockingCard, knockText };
