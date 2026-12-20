import { useEffect, useState } from 'react';
import { Button } from '../ui';
import type { ButtonProps } from '../ui';

/** Nobody presses on purpose sooner than this after a button turns up. */
const SETTLE_MS = 600;

/** False for a moment whenever `place` changes: it has just appeared, or moved. */
function useSettled(place: string): boolean {
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(place), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [place]);
  return settled === place;
}

/**
 * A button for what comes up on its own. It may land under a finger or a mouse
 * that was about to press something else, so for a moment a press does nothing.
 */
function SettledButton({ place, onClick, ...rest }: ButtonProps & { place: string }) {
  const settled = useSettled(place);
  return (
    <Button
      {...rest}
      aria-disabled={!settled || rest['aria-disabled'] || undefined}
      onClick={(event) => {
        if (settled) onClick?.(event);
      }}
    />
  );
}

export { SettledButton };
