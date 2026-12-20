/**
 * Which shares this browser tab was watching from my own file, so that a
 * reload goes on with it. Kept with the film's fingerprint: the share may
 * have moved to another film in between, and that one is a new choice.
 */
const KEY = 'watch-together.own-copy';
/** Shares of rooms long gone are not collected for ever. */
const MAX_KEPT = 20;

type Kept = [shareId: string, film: string][];

function read(): Kept {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(kept)) return [];
    return kept.filter((one): one is Kept[number] => Array.isArray(one) && typeof one[0] === 'string' && typeof one[1] === 'string');
  } catch {
    return [];
  }
}

/** The film (its fingerprint's key) I was watching from my own file in this share. */
function ownCopyOf(shareId: string): string | null {
  return read().find(([id]) => id === shareId)?.[1] ?? null;
}

/** I watch this film from my own file now; null: not (any more). */
function keepOwnCopy(shareId: string, film: string | null): void {
  const others = read().filter(([id]) => id !== shareId);
  try {
    sessionStorage.setItem(KEY, JSON.stringify(film === null ? others : [...others, [shareId, film]].slice(-MAX_KEPT)));
  } catch {
    // After a reload it is offered again instead.
  }
}

export { keepOwnCopy, ownCopyOf };
