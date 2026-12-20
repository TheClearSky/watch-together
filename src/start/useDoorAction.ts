import { useRef, useState } from 'react';

type DoorActionKind = 'create' | 'join' | 'leave';

/**
 * One action in flight at a time (start, join, leave), and the last failure to
 * say under it. Leaving does not wait for the others: a knock can be taken back
 * while its connections are still being made.
 */
function useDoorAction() {
  const [pending, setPending] = useState<DoorActionKind | null>(null);
  const [failure, setFailure] = useState<{ kind: DoorActionKind; message: string } | null>(null);
  const latest = useRef(0);
  const run = (kind: DoorActionKind, action: () => Promise<unknown> | undefined) => {
    if (pending && (kind !== 'leave' || pending === 'leave')) return;
    const turn = ++latest.current;
    const still = () => turn === latest.current;
    setPending(kind);
    setFailure(null);
    void Promise.resolve()
      .then(action)
      .catch((error: unknown) => still() && setFailure({ kind, message: error instanceof Error ? error.message : String(error) }))
      .finally(() => still() && setPending(null));
  };
  return { pending, failure, run };
}

type DoorAction = ReturnType<typeof useDoorAction>;

export { useDoorAction };
export type { DoorAction };
