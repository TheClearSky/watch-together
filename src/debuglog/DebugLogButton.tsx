import { useState, useSyncExternalStore } from 'react';
import { clearDebugLog, debugLogSize, dumpDebugLog, subscribeDebugLog } from './log';

/**
 * TEMPORARY floating button (2026-12-12 field tests): copies the whole debug
 * log to paste into chat. Remove by deleting its one mount in main.tsx.
 */
function DebugLogButton() {
  const size = useSyncExternalStore(subscribeDebugLog, debugLogSize);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  const copy = async () => {
    const text = dumpDebugLog();
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      // Clipboard blocked (no gesture / permissions): show it to copy by hand.
      setState('failed');
      setOpen(true);
    }
    setTimeout(() => setState('idle'), 2000);
  };

  // One small tab on the left edge, half-way down: the full bar at the bottom
  // sat on top of the phone player's controls and the panel's "Leave room"
  // (a tap there hit Clear). The actions open from the tab.
  return (
    <div className='fixed top-1/2 left-0 z-[9999] flex -translate-y-1/2 items-center gap-1 text-[12px]'>
      <button
        type='button'
        aria-expanded={menu}
        aria-label={`Debug log (${size} entries)`}
        title='Debug log'
        className='rounded-r bg-secondary-black/80 px-1 py-2 text-primary-light-gray shadow hover:text-accent'
        onClick={() => setMenu(!menu)}
      >
        🐞
      </button>
      {menu && (
        <div className='flex flex-col items-start gap-1'>
          {open && (
            <textarea
              readOnly
              className='h-48 w-[min(85vw,40rem)] rounded border border-secondary-dark-gray bg-primary-black p-2 font-mono text-[11px] text-primary-white'
              value={dumpDebugLog()}
              onFocus={(event) => event.currentTarget.select()}
            />
          )}
          <div className='flex gap-1'>
            <button
              type='button'
              className='rounded bg-secondary-black/90 px-2 py-1 text-primary-light-gray shadow hover:text-accent'
              onClick={() => void copy()}
              title='Copy the debug log to paste into chat'
            >
              {state === 'copied' ? 'Copied ✓' : state === 'failed' ? 'Copy failed: select below' : `Copy debug log (${size})`}
            </button>
            <button type='button' className='rounded bg-secondary-black/90 px-2 py-1 text-primary-light-gray shadow' onClick={() => setOpen(!open)}>
              {open ? 'Hide' : 'Show'}
            </button>
            <button type='button' className='rounded bg-secondary-black/90 px-2 py-1 text-primary-light-gray shadow' onClick={clearDebugLog}>
              Clear
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export { DebugLogButton };
