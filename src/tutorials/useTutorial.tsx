import { Component, lazy, Suspense, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { TutorialId } from './catalog';

/**
 * The tutorial going on, if any. NOTHING starts on its own; a tutorial runs
 * only when it is picked (on the Help page of the room's card), and outlives
 * the page it was picked on.
 *
 * Only the catalogue (titles) and the context mapping are in the main chunk.
 * Picking a tutorial loads the overlay (the library's controller, the kit,
 * the scripts and Pop) as a separate chunk.
 */

const loadOverlay = () => import('./TutorialOverlay');
const TutorialOverlay = lazy(loadOverlay);

/** Fetches the overlay ahead of the press that will need it. */
const warmTutorials = () => void loadOverlay().catch(() => {});

/** A failed chunk load (offline after a deploy) must not take the app down. */
class OverlayBoundary extends Component<{ onError(): void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('[tutorials] the tutorial could not start', error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** `onRunning`: a tutorial started (true) or ended. */
function useTutorial(onRunning: (running: boolean) => void) {
  const [running, setRunning] = useState<{ id: TutorialId; run: number } | null>(null);
  const on = running !== null;
  useEffect(() => onRunning(on), [on, onRunning]);
  const stop = () => setRunning(null);
  return {
    running: running?.id ?? null,
    start: (id: TutorialId) => setRunning((current) => ({ id, run: (current?.run ?? 0) + 1 })),
    stop,
    element: running && (
      <OverlayBoundary key={running.run} onError={stop}>
        <Suspense fallback={null}>
          <TutorialOverlay tutorialId={running.id} onFinish={stop} />
        </Suspense>
      </OverlayBoundary>
    ),
  };
}

export { useTutorial, warmTutorials };
