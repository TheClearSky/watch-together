import { createProgressStore } from '@theclearsky/easy-tutorial-builder';
import type { ProgressStore } from '@theclearsky/easy-tutorial-builder';
import type { TutorialId } from './catalog';

/**
 * Which tutorials were finished — the library's progress store, under the
 * app's storage namespace. Storage may be refused (private windows, blocked
 * site data): the store already falls back to memory, and reaching
 * `localStorage` at all is guarded here.
 */

function safeLocalStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const stored = createProgressStore(safeLocalStorage(), 'watch-together.tutorials');

/** What was finished once stays finished: looking in again and leaving halfway takes no tick away. */
const tutorialProgress: ProgressStore = {
  ...stored,
  markFinished(id, revision, outcome) {
    if (outcome === 'completed' || !stored.isCompleted(id)) stored.markFinished(id, revision, outcome);
    else stored.clearCheckpoint();
  },
};

/** Gone through to the end once, however the tutorial has been reworded since. */
function isTutorialDone(id: TutorialId): boolean {
  try {
    return tutorialProgress.isCompleted(id);
  } catch {
    return false;
  }
}

export { isTutorialDone, tutorialProgress };
