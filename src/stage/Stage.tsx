import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { ShellMode } from '../app/shellMode';
import { useMediaQuery } from '../app/useMediaQuery';
import { useWidth } from '../app/useWidth';
import { ChatPopover } from '../chat/ChatPopover';
import type { ChatDesk } from '../chat/model';
import { PhoneChat } from '../chat/PhoneChat';
import { useBackCloses } from '../phone/back';
import { DoorCards } from '../phone/DoorCards';
import { PageHead, PhonePage } from '../phone/PhonePage';
import { PhoneNav } from '../phone/PhoneNav';
import { RemoteTold } from '../phone/RemoteTold';
import { playerKey } from '../player/keys';
import { BandRequests, bandUse, SheetRequests, SlipRequest } from '../requests/AskPlaces';
import { BAND_LINES } from '../requests/line';
import { BandLines, SlipLines } from '../requests/LinePlaces';
import { Notices } from '../requests/Notices';
import { requestPlace, zoneSpot } from '../requests/place';
import { useAim } from '../requests/useAim';
import type { LineDesk } from '../requests/useLines';
import type { RequestDesk } from '../requests/useRequests';
import '../requests/requests.css';
import { RoomSheet } from '../sheet/RoomSheet';
import type { SheetView } from '../sheet/RoomSheet';
import type { TutorialContext } from '../tutorials/context';
import { popovers, Popover, usePopover } from '../ui';
import type { BandView } from './Band';
import { Band } from './Band';
import { FilmMenu } from './FilmMenu';
import type { FilmActions } from './FilmMenu';
import { FoldedStrip } from './FoldedStrip';
import { FrontDoor } from './FrontDoor';
import { POPOVER } from './useStage';
import type { StageState } from './useStage';
import './stage.css';

type StageProps = {
  stage: StageState;
  mode: ShellMode;
  /** What is on it: a film fills it, a page stands above the band. */
  page: TutorialContext['page'];
  /** The band's print; null on the pages that have none. */
  band: BandView | null;
  films: FilmActions;
  /** Set down over the film from INVITE; on a phone it is on a page of its own. */
  invite(ground: 'paper' | 'dark'): ReactNode;
  /** The room's people, as a phone's page of their own around who is at the door. */
  room(doors: ReactNode): ReactNode;
  /** Whom the remote of the film on screen was given to, if not to me. */
  remoteWith: string | null;
  /** The room's chat: over the film from CHAT, or under it on a phone. */
  chat: ChatDesk | null;
  /** The invitation, lying on my film until it is sent; null when it does not. */
  dock: ReactNode;
  onDockAway(): void;
  /** The start page still lies over the stage (its room is open underneath). */
  covered: boolean;
  /** What happens to a film dropped here. */
  dropWords: string;
  /** The room's card, which slides over the stage. */
  card: SheetView;
  /** People asking for something I may answer. */
  requests: RequestDesk;
  /** What I asked for, and what is on its way to or from me. */
  lines: LineDesk;
  onDropFiles(files: DataTransfer): void;
  /** The page or the film, and every player that must stay alive. */
  children: ReactNode;
  /** Dialogs: above everything, outside the film's own layers. */
  dialogs: ReactNode;
};

/** Keeps an element's height in a variable on the stage; none while the element is not there. */
function useHeightIn(root: HTMLElement | null, name: `--${string}`, element: HTMLElement | null) {
  useLayoutEffect(() => {
    if (!root || !element) return undefined;
    const read = () => root.style.setProperty(name, `${element.offsetHeight}px`);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty(name);
    };
  }, [root, name, element]);
}

/**
 * The whole window: the film (or a page) at the back, the paper band folding
 * into its strip over the film's foot, and everything that is set down on top.
 * The film's box never changes size: it stands on the strip, and the band and
 * the player's bar come up over its foot.
 */
function Stage({ stage, mode, page, band, films, invite, room, remoteWith, chat, dock, onDockAway, covered, dropWords, card, requests, lines, onDropFiles, children, dialogs }: StageProps) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const title = useRef<HTMLButtonElement>(null);
  const inviteTab = useRef<HTMLButtonElement>(null);
  const chatTab = useRef<HTMLButtonElement>(null);
  const stripChat = useRef<HTMLButtonElement>(null);
  const filmsTab = useRef<HTMLButtonElement>(null);
  const edge = useRef<HTMLElement>(null);
  const invitePop = usePopover(POPOVER.invite);
  const chatPop = usePopover(POPOVER.chat);
  const titleMenu = usePopover(POPOVER.title);

  const { folded, sizes, sheet, keyboard, nav, leaf } = stage;
  const under = stage.chatUnder && chat !== null;
  const onFilm = page === 'video' || page === 'share';
  const open = sheet !== null && leaf === null && sheet in card.pages;
  // Nothing behind the sheet can be reached. (Once it is up: it first takes note of where the keyboard was.)
  const [up, setUp] = useState(false);
  useEffect(() => setUp(open), [open]);
  const behind = open && up;
  const bare = band === null;
  // A phone's Back closes these before it leaves the page.
  const menu = useSyncExternalStore(popovers.subscribe, popovers.current, () => null);
  useBackCloses(open || leaf !== null, stage.toStage);
  useBackCloses(menu !== null && leaf !== 'invite', () => popovers.close());

  // A request is in one place at a time: at the foot of an open sheet, under
  // the line of names while the band is open and wide enough, or on a slip
  // over the film's foot.
  const [creds, credsWidth] = useWidth();
  const finger = useMediaQuery('(pointer: coarse)');
  const wide = useMediaQuery('(min-width: 1024px)');
  const named = useMediaQuery('(min-width: 900px)'); // the open band has its line of names
  const place = requestPlace({ sheet: open, band: band !== null, folded, finger, credsWidth });
  const setDown = invitePop.open || chatPop.open || titleMenu.open;
  // The docked invitation comes and goes with the band, and makes way for whatever else is set down there.
  const dockUp = dock !== null && band !== null && !folded && !covered && !setDown && !open;
  // (A phone on its side while somebody types: the chat has all of the page but its head.)
  const spot = leaf !== null ? 'leaf' : keyboard === 'low' ? 'top' : zoneSpot({ sheet: open, band: band !== null, folded, wide, popover: setDown || (dockUp && wide), under });
  const zone = useRef<HTMLDivElement>(null);
  const aim = useAim(zone, folded);
  const scroller = useRef<HTMLElement>(null);
  useEffect(() => {
    root?.style.setProperty('--wt-page-y', '0px');
  }, [root, bare, page]);
  // A phone prints the remote, and where the film comes from, between the film and the chat.
  const [source, setSource] = useState<HTMLElement | null>(null);
  const [told, setTold] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setSource(under ? (root?.querySelector<HTMLElement>('.wt-share-top') ?? null) : null));
  useHeightIn(root, '--wt-source-h', source);
  useHeightIn(root, '--wt-told-h', told);
  const aboutRemote = under ? lines.lines.filter((line) => line.underFilm) : [];
  const slipLines = aboutRemote.length === 0 ? lines : { ...lines, lines: lines.lines.filter((line) => !line.underFilm) };
  return (
    <div
      ref={setRoot}
      className='wt-stage'
      data-mode={mode}
      data-page={page}
      data-band={band ? (folded ? 'folded' : 'open') : 'none'}
      data-chat={under ? 'under' : undefined}
      data-keyboard={keyboard === 'down' ? undefined : keyboard}
      data-nav={nav || undefined}
      style={{ '--wt-strip-h': `${sizes.strip}px`, '--wt-band-h': `${sizes.band}px`, '--wt-bar-up': onFilm && !under ? `${sizes.bar}px` : '0px', '--wt-bar-under': under && keyboard === 'down' ? `${sizes.bar}px` : '0px' } as CSSProperties}
      // Keys pressed on what lies over the film are not the player's.
      onKeyDown={(event) => {
        if ((event.target as Element).closest('.wt-pop, .wt-phone-chat, .wt-menu, .wt-sheet, .wt-leaf, .wt-nav, .wt-told, .wt-lower-zone, .wt-dock') && playerKey(event)) event.stopPropagation();
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDragging(false);
        onDropFiles(event.dataTransfer);
      }}
    >
      {!band && <FrontDoor inert={behind} films={films.films.length} filmsRef={filmsTab} onSheet={stage.openSheet} onReach={() => scroller.current?.scrollTo(0, 0)} />}
      <div
        id='content'
        data-wt='content'
        data-page={page}
        className='wt-stage-content'
        inert={behind || leaf !== null}
        {...(onFilm ? { ...stage.wakeProps, onPointerMoveCapture: aim } : {})}
        onPointerDown={stage.onFilmDown}
        onScrollCapture={(event) => {
          // The front row belongs to the top of the page and goes up with it.
          if (band || !(event.target instanceof HTMLElement)) return;
          scroller.current = event.target;
          root?.style.setProperty('--wt-page-y', `${event.target.scrollTop}px`);
        }}
      >
        {children}
      </div>
      {under && <RemoteTold ref={setTold} line={aboutRemote.find((line) => !line.unlessNamed) ?? null} holder={remoteWith} onTakeBack={band?.onTakeBack} inert={behind || leaf !== null} />}
      {under && <PhoneChat chat={chat} onShow={!open && leaf === null && !covered} inert={behind || leaf !== null} />}
      {leaf === 'room' && (
        <PhonePage name='room' label='The room'>
          {room(<DoorCards desk={requests} lines={lines} />)}
        </PhonePage>
      )}
      {leaf === 'invite' && (
        <PhonePage name='invite' label='Invite people'>
          <PageHead title='Invite people' aside={band?.roomLabel ? `${band.people.length} here` : ''} />
          <div className='wt-leaf-in'>
            {invite('dark')}
            <p className='wt-leaf-p'>The link leads to the door of this room. Whoever opens it knocks, and somebody in here lets them in.</p>
          </div>
        </PhonePage>
      )}
      {band && (
        <div className='wt-foot' inert={covered || behind} {...stage.footProps}>
          <div {...stage.wakeProps}>
            <Band
              ref={stage.bandRef}
              view={band}
              folded={folded}
              anchors={{ title, invite: inviteTab, chat: chatTab }}
              sheet={sheet}
              onSheet={stage.openSheet}
              credsRef={creds}
              requests={
                place === 'band' && (
                  <>
                    <BandRequests desk={requests} onAll={() => stage.openSheet('people')} />
                    <BandLines desk={lines} room={BAND_LINES - bandUse(requests)} onAll={() => stage.openSheet('people')} />
                  </>
                )
              }
              inviteOut={dockUp}
              onInviteAway={onDockAway}
              chatTab={!under}
              phone={nav}
            />
          </div>
          {onFilm && (
            <FoldedStrip
              ref={stage.stripRef}
              view={band}
              folded={folded}
              chatRef={stripChat}
              chatTab={!under}
              phone={nav}
              onSheet={stage.openSheet}
              onTitle={() => titleMenu.setOpen(true)}
              onUnfold={stage.unfold}
            />
          )}
        </div>
      )}
      {band && nav && <PhoneNav view={band} stage={stage} inviteRef={inviteTab} inert={covered || behind} />}
      {dockUp && dock}
      <p className='wt-sr' role='status'>
        {requests.spoken} {lines.spoken}
      </p>
      <div ref={zone} className='wt-lower-zone wt-stage-lower' data-spot={spot}>
        {place === 'slip' && leaf !== 'room' && (
          <>
            <SlipRequest desk={requests} spot={spot} phone={nav} />
            <SlipLines desk={slipLines} folded={folded} named={named && band !== null} yields={under || setDown} spot={spot} onAll={() => stage.openSheet('people')} />
          </>
        )}
        <Notices spot={spot} />
      </div>
      {/* What popovers stand off: the top of whatever paper or bar is up. */}
      <i ref={edge} className='wt-stage-edge' aria-hidden='true' />

      {band && (
        <>
          <FilmMenu id={POPOVER.title} anchor={title} side='top' align='start' container={root} {...films} />
          <Popover
            id={POPOVER.invite}
            open={invitePop.open && !nav}
            onClose={() => invitePop.setOpen(false)}
            anchor={inviteTab}
            edge={edge}
            align='start'
            container={root}
            label='Invite people'
            heading='The invitation'
            className='wt-invite-pop'
          >
            {invite('paper')}
          </Popover>
          {chat && (
            <ChatPopover
              id={POPOVER.chat}
              open={chatPop.open && !under}
              onClose={() => chatPop.setOpen(false)}
              chat={chat}
              anchor={folded ? stripChat : chatTab}
              edge={edge}
              container={root}
              onShow={!open && !covered}
            />
          )}
        </>
      )}
      {!band && <FilmMenu id={POPOVER.films} anchor={filmsTab} side='bottom' align='end' container={root} {...films} />}
      <RoomSheet {...card} tab={leaf === null ? sheet : null} onTab={(tab) => stage.openSheet(tab, true)} onClose={stage.closeSheet} container={root} foot={<SheetRequests desk={requests} everyone={sheet === 'people'} lines={lines} />} />

      {dragging && (
        <div className='wt-drop' aria-hidden='true'>
          <span className='wt-paper wt-paper--slip wt-drop-words'>{dropWords}</span>
        </div>
      )}
      {dialogs}
    </div>
  );
}

export { Stage };
