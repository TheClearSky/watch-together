/**
 * Lets the page answer taps between the heavy steps of building the scene:
 * every texture is a per-pixel loop, and in one go they are a freeze of
 * seconds on a phone.
 */
export function breathe(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (scheduler?.yield) return scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}
