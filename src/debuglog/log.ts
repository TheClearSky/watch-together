/**
 * The app's one debug log: the library's log buffer plus the window's own
 * errors. `debugLog('scope', 'event', data)` from anywhere; the room's
 * connection events and the console land in the same buffer, so one paste
 * carries everything. The buffer masks IPv4 addresses when it is copied.
 */
import { createLogBuffer } from '@theclearsky/easy-peer-room';

const buffer = createLogBuffer({ title: 'watch-together debug log', maxEntries: 3000 });

const { log: debugLog, text: dumpDebugLog, size: debugLogSize, clear: clearDebugLog, subscribe: subscribeDebugLog } = buffer;

let hooked = false;

/** Mirror the console and uncaught errors into the log (idempotent). */
function captureConsole() {
  if (hooked) return;
  hooked = true;
  buffer.captureConsole();
  if (typeof window === 'undefined') return;
  // Also reachable from DevTools: `copy(__wtDebugLog())`.
  (window as unknown as { __wtDebugLog?: () => string }).__wtDebugLog = dumpDebugLog;
  window.addEventListener('error', (event) => debugLog('window', 'error', { message: event.message, at: `${event.filename}:${event.lineno}` }));
  window.addEventListener('unhandledrejection', (event) => debugLog('window', 'unhandledrejection', event.reason));
}

export { captureConsole, clearDebugLog, debugLog, debugLogSize, dumpDebugLog, subscribeDebugLog };
