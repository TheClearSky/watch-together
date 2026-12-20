import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Sheet, Tab, Tabs } from '../ui';
import { useKeepFocus } from './keepFocus';
import { SHEET_TABS } from './tabs';
import type { SheetTab } from './tabs';
import './sheet.css';

/** The room's card: what it is called, and its pages. A page that is not there has no tab. */
type SheetView = { heading: string; pages: Partial<Record<SheetTab, ReactNode>> };

type RoomSheetProps = SheetView & {
  /** The page on show; null while the card is away. */
  tab: SheetTab | null;
  onTab(tab: SheetTab): void;
  onClose(): void;
  container: HTMLElement | null;
  /** Stays at the foot whichever page is on show. */
  foot: ReactNode;
};

function RoomSheet({ tab, onTab, onClose, heading, pages, container, foot }: RoomSheetProps) {
  const ids = useId();
  const page = useRef<HTMLDivElement>(null);
  const shown = SHEET_TABS.filter(({ id }) => id in pages);
  const on = tab !== null && tab in pages ? tab : null;
  useKeepFocus(page);
  // Each page starts at its top.
  useEffect(() => {
    page.current?.closest('.wt-sheet')?.scrollTo(0, 0);
  }, [on]);
  return (
    <Sheet open={on !== null} onClose={onClose} label={heading} heading={heading} container={container} className='wt-stage-sheet'>
      <Tabs label={heading} mode='tablist' layout='sheet'>
        {shown.map(({ id, label }) => (
          <Tab key={id} id={`${ids}${id}`} on={id === on} aria-controls={`${ids}page`} data-wt={`tab-${id}`} onClick={() => onTab(id)}>
            {label}
          </Tab>
        ))}
      </Tabs>
      <div ref={page} id={`${ids}page`} role='tabpanel' aria-labelledby={`${ids}${on}`} className='wt-sheet-page' data-page={on}>
        {on && pages[on]}
      </div>
      {foot}
    </Sheet>
  );
}

export { RoomSheet };
export type { SheetView };
