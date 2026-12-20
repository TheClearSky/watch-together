import { createToaster } from '@theclearsky/easy-folder-management-ui/ui';
import type { ToastStore } from '@theclearsky/easy-folder-management-ui/ui';
import { noticeMs } from '../requests/noticeTime';

const store = createToaster();

/** The app's one notice store; `requests/Notices.tsx` prints what is in it. */
const toaster: ToastStore = {
  ...store,
  show: (notice) => store.show({ ...notice, timeoutMs: notice.timeoutMs ?? noticeMs(notice.message, notice.action !== undefined) }),
};

export { toaster };
