import { useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { Button } from '../ui';
import { clearDebugLog, debugLogSize, dumpDebugLog, subscribeDebugLog } from './log';
import './log.css';

/** Copy, read or clear the connection log (it helps when a room will not connect). On paper. */
function DebugLogActions() {
  const size = useSyncExternalStore(subscribeDebugLog, debugLogSize);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  /** The log as it was when it was asked for: it would move on while it is read. */
  const [text, setText] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const copy = async () => {
    const log = dumpDebugLog();
    try {
      await navigator.clipboard.writeText(log);
      setState('copied');
    } catch {
      // Clipboard blocked (no gesture / permissions): show it to copy by hand.
      setState('failed');
      setText(log);
    }
    setTimeout(() => setState('idle'), 2000);
  };
  /** The button pressed makes way for another: the keyboard goes along. */
  const turn = (asking: boolean) => {
    flushSync(() => setClearing(asking));
    box.current?.querySelector<HTMLElement>(asking ? '[data-wt="log-keep"]' : '[data-wt="log-clear"]')?.focus();
  };

  return (
    <div ref={box} className='wt-log'>
      <div className='wt-log-acts'>
        <Button variant='line' size='sm' icon='copy' data-wt='log-copy' onClick={() => void copy()}>
          {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed: select it below' : `Copy debug log (${size})`}
        </Button>
        <Button variant='act' data-wt='log-show' onClick={() => setText(text === null ? dumpDebugLog() : null)} aria-expanded={text !== null}>
          {text === null ? 'Show' : 'Hide'}
        </Button>
        {clearing ? (
          <span role='group' aria-label='Clear the debug log?' className='wt-log-ask'>
            <span>Clear it? It can’t be brought back.</span>
            <Button
              variant='act'
              danger
              data-wt='log-clear-yes'
              onClick={() => {
                clearDebugLog();
                setText(null);
                turn(false);
              }}
            >
              Clear it
            </Button>
            <Button variant='act' data-wt='log-keep' onClick={() => turn(false)}>
              Keep it
            </Button>
          </span>
        ) : (
          <Button variant='act' data-wt='log-clear' onClick={() => turn(true)}>
            Clear…
          </Button>
        )}
      </div>
      {text !== null && <textarea readOnly aria-label='Debug log' value={text} onFocus={(event) => event.currentTarget.select()} />}
    </div>
  );
}

/** The same as a floating tab, for the page that has no room's card (the network check). */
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
