import type { ReactNode, Ref } from 'react';
import { Button, cx, Diamond, Icon, Kicker, menuButtonKeys, Numeral, popoverAnchorProps, Rules, Stamp, Tab, Tabs, Title, usePopover } from '../ui';
import { LineOfNames } from '../names/LineOfNames';
import type { SheetTab } from '../sheet/tabs';
import { moreTab, underMore } from '../sheet/tabs';
import type { BandWords, Person } from './bandModel';
import { shortKicker } from './bandModel';
import { useProgress } from './useProgress';
import type { FilmClock } from './useProgress';
import { POPOVER } from './useStage';

/** Everything the band and its strip print. */
type BandView = {
  words: BandWords;
  /** "Room plucky-cedar-5059, 3 here"; null without a room. */
  roomLabel: string | null;
  people: readonly Person[];
  /** Who has the remote of the film on screen. */
  holder: string | null;
  onTakeBack?: () => void;
  /** People at the door, waiting for my answer. */
  knocks: number;
  /** People in the room who wait for my answer: the remote, a copy. */
  asks: number;
  /** A copy on its way, for the strip. */
  copying: { label: string; percent: number } | null;
  unread: number;
  /** How many stream MY film on screen; null when I am not showing it. */
  viewers: number | null;
  /** On a film of mine that only I see: show it to the room. */
  onShowToRoom?: () => void;
  /** The film's clock; null when no film is on. */
  clock: FilmClock | null;
  /** On someone else's film: what I can do with it. */
  aside?: ReactNode;
  /** Without a room: the way to one. `busy`: it is being opened. */
  alone?: { label: string; busy?: boolean; run(): void };
  /** Just let in: the slip that lies on the band for a moment. */
  arrival?: ReactNode;
  /** The room is on its way back after a reload: who is in it is not known yet. */
  returning?: boolean;
};

type BandProps = {
  view: BandView;
  folded: boolean;
  ref: Ref<HTMLElement>;
  anchors: { title: Ref<HTMLButtonElement>; invite: Ref<HTMLButtonElement>; chat: Ref<HTMLButtonElement> };
  sheet: SheetTab | null;
  onSheet(tab: SheetTab): void;
  /** The line of names' own box. */
  credsRef: Ref<HTMLDivElement>;
  /** People asking for something, printed under the line of names. */
  requests: ReactNode;
  /** The invitation lies on the film already: INVITE puts it away. */
  inviteOut: boolean;
  onInviteAway(): void;
  /** Not where the chat lies under the film already. */
  chatTab: boolean;
  /** A phone's: the way on from it is the row of pages under it. */
  phone: boolean;
};

/** On my own film without a room: the one way on that matters. */
function Alone({ alone, className }: { alone: NonNullable<BandView['alone']>; className?: string }) {
  return (
    <Button variant='act' cap iconAfter='chevr' data-wt='to-the-door' className={cx('wt-foot-act wt-alone', className)} disabled={alone.busy} aria-busy={alone.busy || undefined} onClick={alone.run}>
      {alone.label}
    </Button>
  );
}

function Count({ n, label, hook }: { n: number; label: string; hook?: string }) {
  if (n <= 0) return null;
  return (
    <span className='wt-count' data-wt={hook} aria-label={`${n} ${label}`}>
      {n}
    </span>
  );
}

/** Everyone who waits for my answer. */
function AsksCount({ view }: { view: BandView }) {
  const { knocks, asks } = view;
  return <Count n={knocks + asks} label={asks === 0 ? 'at the door' : 'waiting for your answer'} hook={knocks > 0 ? 'knocks' : 'asks'} />;
}

function HereCount({ here, clock, large }: { here: number; clock: FilmClock | null; large: boolean }) {
  const fill = useProgress(clock);
  return (
    <span className='wt-band-here'>
      <Numeral size={large ? 't7' : 't6'} fill={clock ? fill : 1}>
        {here}
      </Numeral>
      <Kicker as='span'>
        <span className='wt-sr'>{here} </span>Here
      </Kicker>
    </span>
  );
}

/** The paper band under the film: what is on, who is here, and every way on from it. */
function Band({ view, folded, ref, anchors, sheet, onSheet, credsRef, requests, inviteOut, onInviteAway, chatTab, phone }: BandProps) {
  const title = usePopover(POPOVER.title);
  const invite = usePopover(POPOVER.invite);
  const chat = usePopover(POPOVER.chat);
  const inRoom = view.roomLabel !== null;
  const me = view.people.find((person) => person.me);
  return (
    <section
      ref={ref}
      data-wt={inRoom ? 'room' : 'band'}
      aria-label={view.roomLabel ?? 'Your film'}
      className={cx('wt-band', folded && 'wt-band--folded')}
      data-arrival={view.arrival ? true : undefined}
      inert={folded}
    >
      <div className='wt-paper wt-paper--band wt-band-ground' aria-hidden='true'>
        <Rules edge='top' y={4} full />
      </div>
      <div className='wt-paper wt-paper--flat wt-band-in'>
        {view.arrival}
        <div className='wt-band-left'>
          <Kicker className='wt-band-kicker'>{(phone ? shortKicker(view.words.kicker) : view.words.kicker).join(' · ')}</Kicker>
          <button
            ref={anchors.title}
            type='button'
            data-wt='film-title'
            data-part='title'
            className='wt-band-title'
            title={view.words.title}
            {...popoverAnchorProps(POPOVER.title, title.open, 'menu')}
            onClick={title.toggle}
            onKeyDown={menuButtonKeys(() => title.setOpen(true))}
          >
            <Title size='t6' as='span'>
              {view.words.title}
            </Title>
            <Icon name='chev' size={24} />
          </button>
          {!phone && (
            <Tabs label={inRoom ? 'Room' : 'Film'} layout='band' className='wt-band-tabs'>
              {inRoom && (
                <>
                  <Tab ref={anchors.invite} data-wt='invite' on={invite.open || inviteOut} {...popoverAnchorProps(POPOVER.invite, invite.open)} onClick={inviteOut ? onInviteAway : invite.toggle}>
                    INVITE
                  </Tab>
                  <Tab data-wt='people' on={sheet === 'people'} aria-haspopup='dialog' onClick={() => onSheet('people')}>
                    PEOPLE
                    <AsksCount view={view} />
                  </Tab>
                  {chatTab && (
                    <Tab ref={anchors.chat} data-wt='chat' data-part='chat' on={chat.open} {...popoverAnchorProps(POPOVER.chat, chat.open)} onClick={chat.toggle}>
                      CHAT
                      <Count n={view.unread} label='unread messages' hook='unread' />
                    </Tab>
                  )}
                </>
              )}
              <Tab data-wt='library' on={sheet === 'films'} aria-haspopup='dialog' onClick={() => onSheet('films')}>
                LIBRARY
              </Tab>
              <Tab data-wt='more' data-part='more' on={underMore(sheet)} aria-haspopup='dialog' onClick={() => onSheet(moreTab(inRoom))}>
                MORE
              </Tab>
              <Tab help data-tour='tutorials' data-part='help' aria-haspopup='dialog' onClick={() => onSheet('help')} />
            </Tabs>
          )}
        </div>
        <i className='wt-band-v' aria-hidden='true' />
        <div ref={credsRef} className='wt-creds'>
          <div className='wt-cred'>
            <span className='wt-cred-k'>With</span>
            <span className='wt-cred-n'>
              {inRoom ? <LineOfNames context='line' people={view.people} holder={view.holder} onTakeBack={view.onTakeBack} onAll={() => onSheet('people')} /> : null}
              {view.people.length < 2 && !view.returning && (
                inRoom ? (
                  // As much of it as there is room for: a name is never cut for it.
                  <span className='wt-cred-tail'>
                    <i />
                    <span className='wt-cred-bit'>
                      <Diamond tight />
                      <Kicker as='span'>Nobody yet</Kicker>
                    </span>
                    <Kicker as='span'>&nbsp;· The invitation is ready</Kicker>
                  </span>
                ) : (
                  <Kicker as='span'>Nobody yet</Kicker>
                )
              )}
              {view.alone && <Alone alone={view.alone} />}
            </span>
          </div>
          {requests}
        </div>
        {view.alone && <Alone alone={view.alone} className='wt-alone--narrow' />}
        {inRoom && (
          <>
            <i className='wt-band-v' aria-hidden='true' />
            <div className='wt-band-right'>
              {phone && chatTab && view.people.length > 1 && (
                <Button ref={anchors.chat} variant='act' cap data-wt='chat' data-part='chat' className='wt-foot-act wt-band-chat' {...popoverAnchorProps(POPOVER.chat, chat.open)} onClick={chat.toggle}>
                  Chat
                  <Count n={view.unread} label='unread messages' hook='unread' />
                </Button>
              )}
              <HereCount here={view.people.length} clock={view.clock} large={phone} />
              {view.aside && me && (
                <span className='wt-band-aside'>
                  <span className='wt-name'>
                    <Stamp name={me.name} seed={me.seed} owner={me.owner} size='xs' />
                    <b>{me.name}</b>
                    <span className='wt-name-you'>You</span>
                  </span>
                  {view.aside}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export { AsksCount, Band, Count };
export type { BandView };
