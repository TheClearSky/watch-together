import type { Ref } from 'react';
import { Button, cx, Icon, Numeral, Plate, popoverAnchorProps, Tab, Tabs, Title, usePopover } from '../ui';
import type { BandView } from './Band';
import { AsksCount, Count } from './Band';
import { LineOfNames } from '../names/LineOfNames';
import type { SheetTab } from '../sheet/tabs';
import { moreTab } from '../sheet/tabs';
import { showingPlate } from './bandModel';
import { useProgress } from './useProgress';
import { POPOVER } from './useStage';

type FoldedStripProps = {
  view: BandView;
  folded: boolean;
  ref: Ref<HTMLElement>;
  chatRef: Ref<HTMLButtonElement>;
  /** Not where the chat lies under the film already. */
  chatTab: boolean;
  /** A phone's: the title has the room, and the pages are in the row under it. */
  phone: boolean;
  onSheet(tab: SheetTab): void;
  onTitle(): void;
  onUnfold(): void;
};

/** The film's own progress, printed along the strip's top edge. */
function ProgressRule({ clock }: { clock: BandView['clock'] }) {
  const fill = useProgress(clock);
  return (
    <i className='wt-strip-rule' aria-hidden='true'>
      <b style={{ width: `${fill * 100}%` }} />
    </i>
  );
}

/** The band folded to 40 px while the film plays. A press on the paper itself
 *  unfolds it; the title, the tabs and Take back work from here. */
function FoldedStrip({ view, folded, ref, chatRef, chatTab, phone, onSheet, onTitle, onUnfold }: FoldedStripProps) {
  const chat = usePopover(POPOVER.chat);
  const inRoom = view.roomLabel !== null;
  // On a phone with nobody to talk to the title has that room too.
  const chatHere = inRoom && chatTab && (!phone || view.people.length > 1);
  return (
    <section
      ref={ref}
      data-wt='strip'
      aria-label={view.roomLabel ?? 'Your film'}
      className={cx('wt-paper wt-paper--band wt-strip', !folded && 'wt-strip--off')}
      inert={!folded}
      onClick={(event) => {
        if (!(event.target as Element).closest('button')) onUnfold();
      }}
    >
      <ProgressRule clock={view.clock} />
      <div className='wt-strip-in'>
        <button type='button' data-part='title' className='wt-strip-title' title={view.words.title} aria-haspopup='menu' onClick={onTitle}>
          <Title size='t22' as='span'>
            {view.words.title}
          </Title>
          {!phone && <Icon name='chev' size={14} />}
        </button>
        {view.viewers !== null && !phone && (
          <Plate size='sm' icon='projector' className='wt-strip-wide'>
            {showingPlate(view.viewers)}
          </Plate>
        )}
        {view.onShowToRoom && (
          <Button variant='act' cap icon='projector' data-wt='strip-show' className='wt-foot-act wt-strip-show' onClick={view.onShowToRoom}>
            <span>Show to the room</span>
          </Button>
        )}
        {inRoom && !phone && <i className='wt-strip-v wt-strip-wide' aria-hidden='true' />}
        <span className='wt-strip-who'>
          {inRoom && (
            <>
              {!phone && (
                <>
                  <LineOfNames context='strip' people={view.people} holder={view.holder} onTakeBack={view.onTakeBack} onAll={() => onSheet('people')} />
                  <i className='wt-strip-v wt-strip-wide' aria-hidden='true' />
                </>
              )}
              <span className='wt-strip-here'>
                <Numeral size='t22' tight>
                  {view.people.length}
                </Numeral>
                <span className='wt-kicker'>
                  <span className='wt-sr'>{view.people.length} </span>Here
                </span>
              </span>
            </>
          )}
        </span>
        {view.copying && (
          <span className='wt-kicker wt-strip-copy' data-wt='strip-copy' role='img' aria-label={`${view.copying.label}, ${view.copying.percent}%`} title={view.copying.label}>
            <Icon name='download' size={14} />
            {view.copying.percent}%
          </span>
        )}
        {(!phone || chatHere) && (
          <Tabs label={inRoom ? 'Room' : 'Film'} layout='strip' className='wt-strip-tabs'>
            {chatHere && (
              <Tab ref={chatRef} data-part='chat' on={chat.open} {...popoverAnchorProps(POPOVER.chat, chat.open)} onClick={chat.toggle}>
                CHAT
                <Count n={view.unread} label='unread messages' />
              </Tab>
            )}
            {!phone && (
              <>
                <Tab data-part='more' aria-haspopup='dialog' onClick={() => onSheet(moreTab(inRoom))}>
                  MORE
                  <AsksCount view={view} />
                </Tab>
                <Tab help data-part='help' aria-haspopup='dialog' onClick={() => onSheet('help')} />
              </>
            )}
          </Tabs>
        )}
        <Button variant='act' cap iconAfter='chevu' data-wt='unfold' data-part='unfold' aria-label='Unfold the band' className='wt-foot-act wt-unfold' onClick={onUnfold}>
          <span>Unfold</span>
        </Button>
      </div>
    </section>
  );
}

export { FoldedStrip };
