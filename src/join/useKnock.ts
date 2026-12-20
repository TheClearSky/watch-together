import { useEffect, useState, useSyncExternalStore } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import type { KnockFacts } from './door';

const onlineChanges = (listener: () => void) => {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
};

/** The room's owner, once the room has answered; `here` while they still are. */
function hostOf(session: RoomSession | null, snapshot: RoomSnapshot | null): { name: string; here: boolean } | null {
  const owner = snapshot?.room?.owner;
  if (!session || !snapshot || !owner || owner === snapshot.me.memberId) return null;
  return { name: session.nameOf(owner), here: snapshot.online.has(owner) };
}

/** What is known about my knock, read again every second while it is out. */
function useKnock(session: RoomSession | null, snapshot: RoomSnapshot | null): Pick<KnockFacts, 'waiting' | 'sent' | 'offline' | 'host' | 'heardAt' | 'left' | 'now'> {
  const waiting = snapshot?.status.kind === 'waiting' ? snapshot.status : null;
  const since = waiting?.since ?? null;

  // Once out it stays sent, also while its connections are being taken down or made anew.
  const [up, setUp] = useState(false);
  const [sentAt, setSentAt] = useState<number | null>(null);
  useEffect(() => session?.listen({ transport: (transport) => setUp(transport !== null) }), [session]);
  useEffect(() => {
    if (up && since !== null) setSentAt(since);
  }, [up, since]);
  const offline = useSyncExternalStore(onlineChanges, () => !navigator.onLine, () => false);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (since === null) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [since]);

  const host = hostOf(session, snapshot);
  const known = waiting !== null && (waiting.heard > 0 || host?.here === true);
  const [heard, setHeard] = useState<{ since: number; at: number } | null>(null);
  useEffect(() => {
    if (known && since !== null) setHeard({ since, at: Date.now() });
  }, [known, since]);

  const heardAt = heard !== null && heard.since === since ? heard.at : null;
  return { waiting, sent: since !== null && sentAt === since, offline, host: host?.here ? host.name : null, heardAt, left: heardAt !== null && !known, now };
}

export { hostOf, useKnock };
