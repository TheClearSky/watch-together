import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../ui';
import './invite.css';

/** Long enough to read "Copied" before the card goes. */
const SENT_MS = 2200;

/**
 * Whether the invitation still lies on the stage: a room nobody was asked into
 * yet, and it goes for good once it is copied, sent or put away.
 */
function useInvitationOut(code: string | null, alone: boolean) {
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set());
  const timer = useRef<number | undefined>(undefined);
  const finish = (after: number) => {
    if (!code) return;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDone((current) => new Set(current).add(code)), after);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Somebody came: it did its work, however they got the link.
  useEffect(() => {
    if (code && !alone) setDone((current) => (current.has(code) ? current : new Set(current).add(code)));
  }, [code, alone]);
  return {
    out: code !== null && alone && !done.has(code),
    sent: () => finish(SENT_MS),
    putAway: () => finish(0),
  };
}

/** The invitation over my film. `note` is what to know before inviting anyone. */
function InviteDock({ note, onPutAway, children }: { note?: string; onPutAway(): void; children: ReactNode }) {
  return (
    <section
      className="wt-dock"
      data-wt="invite-dock"
      aria-label="The invitation"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onPutAway();
      }}
    >
      {note && (
        <p className="wt-dock-note" role="status">
          <Icon name="info" size={14} />
          {note}
        </p>
      )}
      {children}
    </section>
  );
}

export { InviteDock, useInvitationOut };
