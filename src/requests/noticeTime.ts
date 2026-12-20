/** A notice stays 4 s, longer when there is more to read, longer still with something to press. */
const SHORTEST_MS = 4_000;
const LONGEST_MS = 12_000;
const READ_MS_PER_LETTER = 60;
const WITH_ACTION_MS = 15_000;

function noticeMs(message: unknown, hasAction: boolean): number {
  if (hasAction) return WITH_ACTION_MS;
  const letters = typeof message === 'string' ? message.length : 0;
  return Math.min(LONGEST_MS, Math.max(SHORTEST_MS, letters * READ_MS_PER_LETTER));
}

export { noticeMs };
