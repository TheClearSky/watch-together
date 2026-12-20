import type { Ref } from 'react';
import { popoverAnchorProps, Tab, Tabs, usePopover } from '../ui';
import { POPOVER } from './useStage';
import type { SheetName } from './useStage';

type FrontDoorProps = {
  /** How many films are open behind this page. */
  films: number;
  filmsRef: Ref<HTMLButtonElement>;
  helpRef: Ref<HTMLButtonElement>;
  onSheet(name: SheetName): void;
};

/** On the pages with no band: a quiet row with the same ways on. */
function FrontDoor({ films, filmsRef, helpRef, onSheet }: FrontDoorProps) {
  const menu = usePopover(POPOVER.films);
  const help = usePopover(POPOVER.tutorials);
  return (
    <Tabs label='Watch Together' layout='band' className='wt-front' data-wt='front-door'>
      {films > 0 && (
        <Tab ref={filmsRef} data-wt='open-films' {...popoverAnchorProps(POPOVER.films, menu.open, 'menu')} onClick={menu.toggle}>
          OPEN FILMS
          <span className='wt-count'>{films}</span>
        </Tab>
      )}
      <Tab data-wt='library' aria-haspopup='dialog' onClick={() => onSheet('library')}>
        LIBRARY
      </Tab>
      <Tab data-wt='more' aria-haspopup='dialog' onClick={() => onSheet('more')}>
        MORE
      </Tab>
      <Tab ref={helpRef} help data-tour='tutorials' {...popoverAnchorProps(POPOVER.tutorials, help.open, 'menu')} onClick={help.toggle} />
    </Tabs>
  );
}

export { FrontDoor };
