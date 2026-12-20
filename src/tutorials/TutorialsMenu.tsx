import { Component, lazy, Suspense, useEffect, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { Kicker, Menu, MenuItem, MenuSeparator, usePopover } from '../ui';
import { TUTORIAL_META } from './catalog';
import type { TutorialId } from './catalog';
import { tutorialsForContext } from './context';
import type { TutorialContext } from './context';
import { isTutorialDone } from './progress';

/**
 * The tutorials behind the `?`: those for the page you are on first, then the
 * rest. NOTHING starts on its own; a tutorial runs only when picked here. The
 * `?` itself is printed on the band, the strip and the start page; this is
 * mounted once, so a running tutorial outlives all of them.
 *
 * Only the menu, the catalogue (titles) and the context mapping are in the
 * main chunk. Picking a tutorial loads the overlay (the library's controller,
 * the kit, the scripts and Pop) as a separate chunk.
 */

const loadOverlay = () => import('./TutorialOverlay');
const TutorialOverlay = lazy(loadOverlay);

type TutorialsMenuProps = {
  /** The popover id the `?` buttons open. */
  id: string;
  context: TutorialContext;
  anchor: RefObject<HTMLElement | null>;
  side: 'top' | 'bottom';
  container: HTMLElement | null;
  /** A tutorial started (true) or ended. */
  onRunning(running: boolean): void;
};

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

function TutorialsMenu({ id, context, anchor, side, container, onRunning }: TutorialsMenuProps) {
  const menu = usePopover(id);
  const [running, setRunning] = useState<{ id: TutorialId; run: number } | null>(null);
  const { forThisPage, all } = tutorialsForContext(context);
  const rest = all.filter((tutorial) => !forThisPage.includes(tutorial));

  // Warm the overlay chunk while the menu is open.
  useEffect(() => {
    if (menu.open) void loadOverlay().catch(() => {});
  }, [menu.open]);
  const on = running !== null;
  useEffect(() => onRunning(on), [on, onRunning]);

  const item = (tutorial: TutorialId) => {
    const meta = TUTORIAL_META[tutorial];
    const done = isTutorialDone(tutorial);
    return (
      <MenuItem
        key={tutorial}
        icon={done ? 'check' : 'book'}
        aria-label={`${meta.title}, about ${meta.minutes} minute${meta.minutes === 1 ? '' : 's'}${done ? ', done' : ''}`}
        onSelect={() => setRunning((current) => ({ id: tutorial, run: (current?.run ?? 0) + 1 }))}
      >
        <span className='wt-film-menu-name'>{meta.title}</span>
        <span aria-hidden='true' className='wt-tut-time'>
          {meta.minutes} min
        </span>
      </MenuItem>
    );
  };
  const group = (label: string, ids: readonly TutorialId[]) =>
    ids.length > 0 && (
      <div role='group' aria-label={label}>
        <Kicker aria-hidden='true' tone='paper' className='wt-tut-h'>
          {label}
        </Kicker>
        {ids.map(item)}
      </div>
    );

  return (
    <>
      <Menu id={id} open={menu.open} onClose={() => menu.setOpen(false)} anchor={anchor} label='Tutorials' side={side} align='end' gap={10} container={container} className='wt-tut-menu'>
        {running && (
          <>
            <MenuItem danger icon='stop' onSelect={() => setRunning(null)}>
              Stop “{TUTORIAL_META[running.id].title}”
            </MenuItem>
            <MenuSeparator />
          </>
        )}
        {group('For this page', forThisPage)}
        {group('All tutorials', rest)}
      </Menu>
      {running && (
        <OverlayBoundary key={running.run} onError={() => setRunning(null)}>
          <Suspense fallback={null}>
            <TutorialOverlay tutorialId={running.id} onFinish={() => setRunning(null)} />
          </Suspense>
        </OverlayBoundary>
      )}
    </>
  );
}

export { TutorialsMenu };
