import { useLayoutEffect, useRef } from 'react';
import { toaster } from '../app/toaster';
import { SettledButton } from '../requests/SettledButton';
import type { RemoteFacts } from './remoteModel';
import { remoteButton, remoteWhy } from './remoteModel';
import './remote.css';

type RemoteAskProps = { facts: RemoteFacts; onAsk(): void; onCancel(): void };

/**
 * In the bar of somebody else's film: ask for its remote, or take the ask
 * back (the same button, so the keyboard stays on it). When there is nothing
 * to ask for it is off and says why beside it; a phone's bar has no room for
 * that, so there a press says it.
 */
function AskButton({ facts, onAsk, onCancel }: RemoteAskProps) {
  const button = useRef<HTMLButtonElement>(null);
  // It goes away when I get the remote. The keyboard, if it was here, moves on
  // to Play, which works from now on.
  useLayoutEffect(() => {
    const element = button.current;
    return () => {
      if (element === null || document.activeElement !== element) return;
      const bar = element.closest('.wt-bar');
      queueMicrotask(() => {
        if (bar?.isConnected) bar.querySelector<HTMLElement>('.wt-bar-btn')?.focus({ preventScroll: true });
      });
    };
  }, []);

  const does = remoteButton(facts);
  const why = remoteWhy(facts);
  const asking = does === 'cancel';
  const words = asking ? 'Cancel asking' : `Ask ${facts.sharer} for the remote`;
  return (
    <span className='wt-remote'>
      <SettledButton
        ref={button}
        place={does}
        variant='dark'
        size='sm'
        icon='hand'
        data-wt={asking ? 'ask-cancel' : 'ask-control'}
        data-on={asking || undefined}
        className='wt-remote-btn'
        title={why ?? (asking ? undefined : 'With the remote you can pause and seek for everyone')}
        aria-disabled={why !== null || undefined}
        aria-label={why === null ? words : `${words}. ${why}`}
        onClick={() => {
          if (why !== null) toaster.show({ message: `${why}.` });
          else if (asking) onCancel();
          else onAsk();
        }}
      >
        <span className='wt-remote-words'>{words}</span>
      </SettledButton>
      {why !== null && <span className='wt-remote-why'>{why}</span>}
    </span>
  );
}

function RemoteAsk(props: RemoteAskProps) {
  return remoteButton(props.facts) === 'none' ? null : <AskButton {...props} />;
}

export { RemoteAsk };
