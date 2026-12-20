import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Toast } from '@theclearsky/easy-folder-management-ui/ui';
import { toaster } from '../app/toaster';
import { Icon } from '../ui';
import { SettledButton } from './SettledButton';

/** One notice: paper, its words, at most one thing to do. It waits while it is being read or reached for. */
function Notice({ notice, spot }: { notice: Toast; spot: string }) {
  const [held, setHeld] = useState(false);
  const { id, message, action, timeoutMs } = notice;
  useEffect(() => {
    if (held) return;
    const timer = window.setTimeout(() => toaster.dismiss(id), timeoutMs);
    return () => window.clearTimeout(timer);
  }, [held, id, timeoutMs]);
  return (
    <div
      role='status'
      data-wt='notice'
      className='wt-paper wt-paper--slip wt-notice'
      onPointerEnter={(event) => setHeld(event.pointerType === 'mouse')}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span className='wt-notice-t'>{message}</span>
      {action && (
        <>
          <SettledButton
            place={`${id} ${spot}`}
            variant='ink'
            size='sm'
            cap
            onClick={() => {
              action.run();
              toaster.dismiss(id);
            }}
          >
            {action.label}
          </SettledButton>
          <button type='button' className='wt-ib-ink wt-notice-x' aria-label='Dismiss' onClick={() => toaster.dismiss(id)}>
            <Icon name='close' size={14} />
          </button>
        </>
      )}
    </div>
  );
}

/** What the app has to say, the oldest nearest the foot so that nothing moves when more comes. */
function Notices({ spot }: { spot: string }) {
  const notices = useSyncExternalStore(toaster.subscribe, toaster.getSnapshot, toaster.getSnapshot);
  return notices.map((notice, index) => <Notice key={notice.id} notice={notice} spot={`${spot} ${index}`} />);
}

export { Notices };
