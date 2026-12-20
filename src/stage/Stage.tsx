import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { ShellMode } from '../app/shellMode';
import { useMediaQuery } from '../app/useMediaQuery';
import { useWidth } from '../app/useWidth';
import { ChatPopover } from '../chat/ChatPopover';
import type { ChatDesk } from '../chat/model';
import { PhoneChat } from '../chat/PhoneChat';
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
import type { TutorialContext } from '../tutorials/context';
import { TutorialsMenu } from '../tutorials/TutorialsMenu';
import { Popover, Sheet, usePopover } from '../ui';
import type { BandView } from './Band';
import { Band } from './Band';
import { FilmMenu } from './FilmMenu';
import type { FilmActions } from './FilmMenu';
import { FoldedStrip } from './FoldedStrip';
import { FrontDoor } from './FrontDoor';
import { POPOVER } from './useStage';
import type { SheetName, StageState } from './useStage';
import './stage.css';

type StageProps = {
  stage: StageState;
  mode: ShellMode;
  /** What is on it: a film fills it, a page stands above the band. */
  page: TutorialContext['page'];
  /** The band's print; null on the pages that have none. */
  band: BandView | null;
  films: FilmActions;
  tutorials: TutorialContext;
  /** Set down over the film from INVITE. */
  invite: ReactNode;
  /** The room's chat: over the film from CHAT, or under it on a phone. */
  chat: ChatDesk | null;
  /** The invitation, lying on my film until it is sent; null when it does not. */
  dock: ReactNode;
  onDockAway(): void;
  /** The start page still lies over the stage (its room is open underneath). */
  covered: boolean;
  /** What happens to a film dropped here. */
  dropWords: string;
  sheets: Record<SheetName, { label: string; heading: string; body: ReactNode }>;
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

/**
 * The whole window: the film (or a page) at the back, the paper band folding
 * into its strip over the film's foot, and everything that is set down on top.
 * The film's box never changes size: it stands on the strip, and the band and
 * the player's bar come up over its foot.
 */
function Stage({ stage, mode, page, band, films, tutorials, invite, chat, dock, onDockAway, covered, dropWords, sheets, requests, lines, onDropFiles, children, dialogs }: StageProps) {
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const title = useRef<HTMLButtonElement>(null);
  const inviteTab = useRef<HTMLButtonElement>(null);
  const chatTab = useRef<HTMLButtonElement>(null);
  const help = useRef<HTMLButtonElement>(null);
  const stripChat = useRef<HTMLButtonElement>(null);
  const filmsTab = useRef<HTMLButtonElement>(null);
  const frontHelp = useRef<HTMLButtonElement>(null);
  const edge = useRef<HTMLElement>(null);
  const invitePop = usePopover(POPOVER.invite);
  const chatPop = usePopover(POPOVER.chat);
  const titleMenu = usePopover(POPOVER.title);
  const helpMenu = usePopover(POPOVER.tutorials);

  const { folded, sizes, sheet, keyboard } = stage;
  const under = stage.chatUnder && chat !== null;
  const onFilm = page === 'video' || page === 'share';
  const open = sheet === null ? null : sheets[sheet];
  const bare = band === null;

  // A request is in one place at a time: at the foot of an open sheet, under
  // the line of names while the band is open and wide enough, or on a slip
  // over the film's foot.
  const [creds, credsWidth] = useWidth();
  const finger = useMediaQuery('(pointer: coarse)');
  const wide = useMediaQuery('(min-width: 1024px)');
  const named = useMediaQuery('(min-width: 900px)'); // the open band has its line of names
  const place = requestPlace({ sheet: open !== null, band: band !== null, folded, finger, credsWidth });
  const setDown = invitePop.open || chatPop.open || titleMenu.open;
  // The docked invitation comes and goes with the band, and makes way for whatever else is set down there.
  const dockUp = dock !== null && band !== null && !folded && !covered && !setDown && open === null;
  const spot = zoneSpot({ sheet: open !== null, band: band !== null, folded, wide, popover: setDown || (dockUp && wide), under });
  const zone = useRef<HTMLDivElement>(null);
  const aim = useAim(zone, folded);
  useEffect(() => {
    root?.style.setProperty('--wt-page-y', '0px');
  }, [root, bare, page]);
  // A phone prints where the film comes from between the film and the chat.
  const [source, setSource] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setSource(under ? (root?.querySelector<HTMLElement>('.wt-share-top') ?? null) : null));
  useLayoutEffect(() => {
    if (!root || !source) return undefined;
    const read = () => root.style.setProperty('--wt-source-h', `${source.offsetHeight}px`);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(source);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--wt-source-h');
    };
  }, [root, source]);
  return (
    <div
      ref={setRoot}
      className='wt-stage'
      data-mode={mode}
      data-page={page}
      data-band={band ? (folded ? 'folded' : 'open') : 'none'}
      data-chat={under ? 'under' : undefined}
      data-keyboard={keyboard === 'down' ? undefined : keyboard}
      style={{ '--wt-strip-h': `${sizes.strip}px`, '--wt-band-h': `${sizes.band}px`, '--wt-bar-up': onFilm && !under ? `${sizes.bar}px` : '0px', '--wt-bar-under': under && keyboard === 'down' ? `${sizes.bar}px` : '0px' } as CSSProperties}
      // Keys pressed on what lies over the film are not the player's.
      onKeyDown={(event) => {
        if ((event.target as Element).closest('.wt-pop, .wt-phone-chat, .wt-menu, .wt-sheet, .wt-lower-zone, .wt-dock') && playerKey(event)) event.stopPropagation();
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
      {!band && <FrontDoor films={films.films.length} filmsRef={filmsTab} helpRef={frontHelp} onSheet={stage.openSheet} />}
      <div
        id='content'
        data-wt='content'
        data-page={page}
        className='wt-stage-content'
        {...(onFilm ? { ...stage.wakeProps, onPointerMoveCapture: aim } : {})}
        onPointerDown={stage.rest}
        onScrollCapture={(event) => {
          // The front row belongs to the top of the page and goes up with it.
          if (!band && event.target instanceof HTMLElement) root?.style.setProperty('--wt-page-y', `${event.target.scrollTop}px`);
        }}
      >
        {children}
      </div>
      {under && <PhoneChat chat={chat} onShow={open === null && !covered} />}
      {band && (
        <div className='wt-foot' inert={covered} {...stage.footProps}>
          <div {...stage.wakeProps}>
            <Band
              ref={stage.bandRef}
              view={band}
              folded={folded}
              anchors={{ title, invite: inviteTab, chat: chatTab, help }}
              sheet={sheet}
              onSheet={stage.openSheet}
              credsRef={creds}
              requests={
                place === 'band' && (
                  <>
                    <BandRequests desk={requests} onAll={() => stage.openSheet('room')} />
                    <BandLines desk={lines} room={BAND_LINES - bandUse(requests)} onAll={() => stage.openSheet('room')} />
                  </>
                )
              }
              inviteOut={dockUp}
              onInviteAway={onDockAway}
              chatTab={!under}
            />
          </div>
          {onFilm && (
            <FoldedStrip
              ref={stage.stripRef}
              view={band}
              folded={folded}
              chatRef={stripChat}
              chatTab={!under}
              onSheet={stage.openSheet}
              onTitle={() => titleMenu.setOpen(true)}
              onHelp={() => helpMenu.setOpen(true)}
              onUnfold={stage.unfold}
            />
          )}
        </div>
      )}
      {dockUp && dock}
      <p className='wt-sr' role='status'>
        {requests.spoken} {lines.spoken}
      </p>
      <div ref={zone} className='wt-lower-zone wt-stage-lower' data-spot={spot}>
        {place === 'slip' && (
          <>
            <SlipRequest desk={requests} spot={spot} />
            <SlipLines desk={lines} folded={folded} named={named && band !== null} yields={under || setDown} spot={spot} onAll={() => stage.openSheet('room')} />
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
            open={invitePop.open}
            onClose={() => invitePop.setOpen(false)}
            anchor={inviteTab}
            edge={edge}
            align='start'
            container={root}
            label='Invite people'
            heading='The invitation'
            className='wt-invite-pop'
          >
            {invite}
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
              onShow={open === null && !covered}
            />
          )}
        </>
      )}
      {!band && <FilmMenu id={POPOVER.films} anchor={filmsTab} side='bottom' align='end' container={root} {...films} />}
      <TutorialsMenu
        id={POPOVER.tutorials}
        context={tutorials}
        anchor={band ? help : frontHelp}
        side={band ? 'top' : 'bottom'}
        container={root}
        onRunning={stage.setTour}
      />
      <Sheet open={open !== null} onClose={stage.closeSheet} label={open?.label ?? ''} heading={open?.heading} container={root} className='wt-stage-sheet'>
        {open?.body}
        <SheetRequests desk={requests} everyone={sheet === 'room'} lines={lines} />
      </Sheet>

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
