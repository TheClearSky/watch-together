import type { Ref } from 'react';
import { AsksCount, Count } from '../stage/Band';
import type { BandView } from '../stage/Band';
import type { StageState } from '../stage/useStage';
import { cx } from '../ui';
import './phone.css';

type PhoneNavProps = {
  view: BandView;
  stage: Pick<StageState, 'sheet' | 'leaf' | 'chatUnder' | 'openSheet' | 'openInvite' | 'toStage'>;
  inviteRef: Ref<HTMLButtonElement>;
  inert: boolean;
};

type PageProps = { label: string; on: boolean; hook: string; onPress(): void; dialog?: boolean; tour?: string; ref?: Ref<HTMLButtonElement>; children?: React.ReactNode };

function Page({ label, on, hook, onPress, dialog, tour, ref, children }: PageProps) {
  return (
    <button ref={ref} type='button' data-wt={hook} data-tour={tour} className={cx('wt-nav-b', on && 'wt-nav-b--on')} aria-current={on ? 'page' : undefined} aria-haspopup={dialog ? 'dialog' : undefined} onClick={onPress}>
      {label}
      {children}
    </button>
  );
}

/**
 * The foot of a phone held upright: where I am, and the ways on.
 *   WATCH   the film and the chat, with nothing over them
 *   ROOM    who is here, who is at the door, the room's rule and the way out
 *   INVITE  the invitation
 *   MORE    the room's card: films, connection, help …
 * Without a room there is nobody to see or to ask: the library and help stand there.
 */
function PhoneNav({ view, stage, inviteRef, inert }: PhoneNavProps) {
  const { sheet, leaf, openSheet } = stage;
  const inRoom = view.roomLabel !== null;
  const card = sheet !== null && leaf === null;
  return (
    <nav className='wt-paper wt-paper--flat wt-nav' aria-label='Pages' inert={inert}>
      <Page label='Watch' hook='watch-page' on={leaf === null && !card} onPress={stage.toStage}>
        {leaf !== null && stage.chatUnder && <Count n={view.unread} label='unread messages' hook='unread' />}
      </Page>
      {inRoom ? (
        <>
          <Page label='Room' hook='people' on={leaf === 'room'} onPress={() => openSheet('people')}>
            <AsksCount view={view} />
          </Page>
          <Page ref={inviteRef} label='Invite' hook='invite' on={leaf === 'invite'} onPress={stage.openInvite} />
          <Page label='More' hook='more' dialog on={card} onPress={() => openSheet('films', true)} />
        </>
      ) : (
        <>
          <Page label='Library' hook='library' dialog on={sheet === 'films'} onPress={() => openSheet('films', true)} />
          <Page label='Help' hook='help' tour='tutorials' dialog on={sheet === 'help'} onPress={() => openSheet('help', true)} />
          <Page label='More' hook='more' dialog on={card && sheet !== 'films' && sheet !== 'help'} onPress={() => openSheet('connection', true)} />
        </>
      )}
    </nav>
  );
}

export { PhoneNav };
