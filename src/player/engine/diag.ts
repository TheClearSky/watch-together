/**
 * Tiny diagnostics channel for the playback engine. The engine has no logging of
 * its own and this feature's bugs reproduce only in the field, so every
 * meaningful decision (path chosen, failure reason, bytes read, duration source,
 * stalls) is reported here. The host (VideoPlayer) can surface it in the loading
 * UI and/or console; the default is a no-op so nothing logs unless asked.
 */
export type DiagEvent = { phase: string; detail?: unknown };
export type Diag = (event: DiagEvent) => void;

export const noopDiag: Diag = () => {};
