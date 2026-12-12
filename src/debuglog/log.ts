/**
 * A tiny in-memory debug log (2026-12-12: "make it such that i can paste
 * console output on pc to you or any debug info from the website directly
 * temporary copy button for logs").
 *
 * Standalone: no app imports. Anything can write `debugLog('scope', 'event',
 * {data})`; the console is mirrored in too (log/info/warn/error/debug), so a
 * paste carries both. A ring buffer keeps memory bounded. Public IPs must be
 * masked by the caller (see `maskIp`) — this module stores what it is given.
 */

type DebugEntry = { t: number; scope: string; event: string; data?: unknown };

const MAX_ENTRIES = 3000;
const entries: DebugEntry[] = [];
const listeners = new Set<() => void>();
const startedAt = Date.now();

function push(entry: DebugEntry) {
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
  listeners.forEach((listener) => listener());
}

function debugLog(scope: string, event: string, data?: unknown) {
  push({ t: Date.now(), scope, event, ...(data === undefined ? {} : { data }) });
}

/** `203.0.113.84` → `*.*.*.84`; IPv6 keeps only its last group. */
function maskIp(ip: string): string {
  if (ip.includes(':')) return `*:${ip.split(':').filter(Boolean).pop() ?? ''}`;
  const parts = ip.split('.');
  return parts.length === 4 ? `*.*.*.${parts[3]}` : ip;
}

function safe(value: unknown): unknown {
  if (value instanceof Error) return { error: value.name, message: value.message };
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
  try {
    return JSON.parse(JSON.stringify(value)) as unknown;
  } catch {
    return String(value);
  }
}

let consoleHooked = false;

/** Mirror console output into the log (idempotent). */
function captureConsole() {
  if (consoleHooked || typeof console === 'undefined') return;
  consoleHooked = true;
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      push({ t: Date.now(), scope: 'console', event: level, data: args.map(safe) });
    };
  }
  if (typeof window !== 'undefined') {
    // Also reachable from DevTools: `copy(__wtDebugLog())`.
    (window as unknown as { __wtDebugLog?: () => string }).__wtDebugLog = dumpDebugLog;
    window.addEventListener('error', (event) => debugLog('window', 'error', { message: event.message, at: `${event.filename}:${event.lineno}` }));
    window.addEventListener('unhandledrejection', (event) => debugLog('window', 'unhandledrejection', safe(event.reason)));
  }
}

/** Everything, as plain text ready to paste. */
function dumpDebugLog(): string {
  const head = [
    `watch-together debug log — ${new Date().toISOString()}`,
    `page: ${typeof location === 'undefined' ? '' : location.pathname + location.search}`,
    `ua: ${typeof navigator === 'undefined' ? '' : navigator.userAgent}`,
    `entries: ${entries.length} (max ${MAX_ENTRIES})`,
    '',
  ];
  const lines = entries.map((entry) => {
    const time = ((entry.t - startedAt) / 1000).toFixed(2).padStart(8);
    const data = entry.data === undefined ? '' : ' ' + (typeof entry.data === 'string' ? entry.data : JSON.stringify(entry.data));
    return `${time}s [${entry.scope}] ${entry.event}${data}`;
  });
  return head.concat(lines).join('\n');
}

function clearDebugLog() {
  entries.length = 0;
  listeners.forEach((listener) => listener());
}

function debugLogSize(): number {
  return entries.length;
}

function subscribeDebugLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export { captureConsole, clearDebugLog, debugLog, debugLogSize, dumpDebugLog, maskIp, subscribeDebugLog };
export type { DebugEntry };
