import { useState, useSyncExternalStore } from 'react';
import { Button } from '../ui';
import { clearDebugLog, debugLogSize, dumpDebugLog, subscribeDebugLog } from './log';

/** Copy, read or clear the connection log (it helps when a room will not
 *  connect). On paper: it lives in the stage's MORE sheet. */
function DebugLogActions() {
  const size = useSyncExternalStore(subscribeDebugLog, debugLogSize);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [open, setOpen] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(dumpDebugLog());
      setState('copied');
    } catch {
      // Clipboard blocked (no gesture / permissions): show it to copy by hand.
      setState('failed');
      setOpen(true);
    }
    setTimeout(() => setState('idle'), 2000);
  };

  return (
    <div className='wt-log'>
      <div className='wt-log-acts'>
        <Button variant='line' size='sm' onClick={() => void copy()}>
          {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed: select it below' : `Copy debug log (${size})`}
        </Button>
        <Button variant='act' onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? 'Hide' : 'Show'}
        </Button>
        <Button variant='act' onClick={clearDebugLog}>
          Clear
        </Button>
      </div>
      {open && <textarea readOnly aria-label='Debug log' value={dumpDebugLog()} onFocus={(event) => event.currentTarget.select()} />}
    </div>
  );
}

/** The same as a floating tab, for the pages that have no stage (the network check). */
function DebugLogButton() {
  const [menu, setMenu] = useState(false);
  return (
    <div className='wt-log-tab'>
      <Button variant='dark' size='sm' icon='bug' aria-expanded={menu} aria-label='Debug log' onClick={() => setMenu(!menu)} />
      {menu && (
        <div className='wt-paper wt-paper--slip wt-log-slip'>
          <DebugLogActions />
        </div>
      )}
    </div>
  );
}

export { DebugLogActions, DebugLogButton };
