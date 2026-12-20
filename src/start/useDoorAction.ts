import { useState } from 'react';

type DoorActionKind = 'create' | 'join' | 'leave';

/** One action in flight at a time (start, join, leave), and the last failure to say under it. */
function useDoorAction() {
  const [pending, setPending] = useState<DoorActionKind | null>(null);
  const [failure, setFailure] = useState<{ kind: DoorActionKind; message: string } | null>(null);
  const run = (kind: DoorActionKind, action: () => Promise<unknown> | undefined) => {
    if (pending) return;
    setPending(kind);
    setFailure(null);
    void Promise.resolve()
      .then(action)
      .catch((error: unknown) => setFailure({ kind, message: error instanceof Error ? error.message : String(error) }))
      .finally(() => setPending(null));
  };
  return { pending, failure, run };
}

type DoorAction = ReturnType<typeof useDoorAction>;

export { useDoorAction };
export type { DoorAction };
