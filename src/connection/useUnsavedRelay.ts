import { useEffect, useRef } from 'react';
import { toaster } from '../app/toaster';
import { relayForm } from './relay';

/**
 * What was typed about the relay server and not saved is never lost without a
 * word: it waits in its fields, a notice says so when the page goes away, and
 * the browser asks before the window itself is closed.
 */
function useUnsavedRelay(onPage: boolean, goBack: () => void) {
  const back = useRef(goBack);
  const notice = useRef<ReturnType<typeof toaster.show> | null>(null);
  useEffect(() => {
    back.current = goBack;
  });
  useEffect(() => {
    if (!onPage) return;
    if (notice.current !== null) toaster.dismiss(notice.current);
    notice.current = null;
    return () => {
      if (!relayForm.getSnapshot().dirty) return;
      notice.current = toaster.show({ message: 'The changes to your relay server are not saved.', action: { label: 'Back to them', run: () => back.current() } });
    };
  }, [onPage]);
  useEffect(() => {
    const ask = (event: BeforeUnloadEvent) => {
      if (relayForm.getSnapshot().dirty) event.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, []);
}

export { useUnsavedRelay };
