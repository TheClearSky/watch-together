import type { Ref } from 'react';
import { popoverAnchorProps, Tab, Tabs, usePopover } from '../ui';
import type { SheetTab } from '../sheet/tabs';
import { moreTab } from '../sheet/tabs';
import { POPOVER } from './useStage';

type FrontDoorProps = {
  /** How many films are open behind this page. */
  films: number;
  filmsRef: Ref<HTMLButtonElement>;
  onSheet(tab: SheetTab): void;
  /** The keyboard came to the row, which may have gone up with the page. */
  onReach(): void;
  /** Something lies over the whole page. */
  inert: boolean;
};

/** On the pages with no band: a quiet row with the same ways on. */
function FrontDoor({ films, filmsRef, onSheet, onReach, inert }: FrontDoorProps) {
  const menu = usePopover(POPOVER.films);
  return (
    <Tabs label='Watch Together' layout='band' className='wt-front' data-wt='front-door' inert={inert} onFocus={(event) => event.target.matches(':focus-visible') && onReach()}>
      {films > 0 && (
        <Tab ref={filmsRef} data-wt='open-films' {...popoverAnchorProps(POPOVER.films, menu.open, 'menu')} onClick={menu.toggle}>
          OPEN FILMS
          <span className='wt-count'>{films}</span>
        </Tab>
      )}
      <Tab data-wt='library' aria-haspopup='dialog' onClick={() => onSheet('films')}>
        LIBRARY
      </Tab>
      <Tab data-wt='more' aria-haspopup='dialog' onClick={() => onSheet(moreTab(false))}>
        MORE
      </Tab>
      <Tab help data-tour='tutorials' aria-haspopup='dialog' onClick={() => onSheet('help')} />
    </Tabs>
  );
}

export { FrontDoor };
