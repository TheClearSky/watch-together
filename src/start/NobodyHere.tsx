import { useState } from 'react';
import { Button, Paper } from '../ui';

type NobodyHereProps = {
  code: string;
  /** Nobody has answered for a while. */
  quiet: boolean;
  /** Leave the door, and take the room off this device's list. */
  onForget(): void;
};

/** Back at a room I know, and it is empty: say so, and let me go. */
function NobodyHere({ code, quiet, onForget }: NobodyHereProps) {
  const [waiting, setWaiting] = useState(false);
  if (waiting || !quiet) return null;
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

export { NobodyHere };
