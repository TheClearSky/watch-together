import { useEffect, useState } from 'react';
import type { RoomStatus } from '@theclearsky/easy-peer-room';
import { Button, Paper } from '../ui';

/** A room with somebody in it answers well before this. */
const QUIET_MS = 12_000;

/** Nobody has answered: not a person, and not somebody I cannot reach. */
const isQuiet = (status: RoomStatus, now: number) => status.kind === 'waiting' && status.heard === 0 && (status.unreachable ?? 0) === 0 && now - status.since >= QUIET_MS;

type NobodyHereProps = {
  code: string;
  status: RoomStatus;
  /** Leave the door, and take the room off this device's list. */
  onForget(): void;
};

/** Back at a room I know, and it is empty: say so, and let me go. */
function NobodyHere({ code, status, onForget }: NobodyHereProps) {
  const [now, setNow] = useState(() => Date.now());
  const [waiting, setWaiting] = useState(false);
  const since = status.kind === 'waiting' ? status.since : null;
  useEffect(() => {
    if (since === null) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, since + QUIET_MS - Date.now()) + 50);
    return () => window.clearTimeout(timer);
  }, [since]);
  if (waiting || !isQuiet(status, now)) return null;
  return (
    <Paper body="slip" className="st-nobody" role="status" data-wt="nobody-here">
      <p>
        <b>Nobody is in {code} right now.</b> You’ll be let in when someone opens it.
      </p>
      <Button variant="ink" size="sm" data-wt="keep-waiting" onClick={() => setWaiting(true)}>
        Keep waiting
      </Button>
      <Button variant="act" data-wt="forget-room" onClick={onForget}>
        Forget it
      </Button>
    </Paper>
  );
}

export { isQuiet, NobodyHere, QUIET_MS };
