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

  return (
    <div className='fixed bottom-2 left-2 z-[9999] flex flex-col items-start gap-1 text-[12px]'>
      {open && (
        <textarea
          readOnly
          className='h-48 w-[min(90vw,40rem)] rounded border border-secondary-dark-gray bg-primary-black p-2 font-mono text-[11px] text-primary-white'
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
          {state === 'copied' ? 'Copied ✓' : state === 'failed' ? 'Copy failed: select below' : `🐞 Copy debug log (${size})`}
        </button>
        <button type='button' className='rounded bg-secondary-black/90 px-2 py-1 text-primary-light-gray shadow' onClick={() => setOpen(!open)}>
          {open ? 'Hide' : 'Show'}
        </button>
        <button type='button' className='rounded bg-secondary-black/90 px-2 py-1 text-primary-light-gray shadow' onClick={clearDebugLog}>
          Clear
        </button>
      </div>
    </div>
  );
}

export { DebugLogButton };
