import { useImperativeHandle, useRef, useState } from 'react';
import type { Ref } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { newRoomCode, normalizeRoomCode } from '@theclearsky/easy-peer-room';
import { JoinPage } from '../join/JoinPage';
import { Icon, Kicker } from '../ui';
import { prefersReducedMotion } from '../ui/motion';
import { ActionRow } from './ActionRow';
import { doorView } from './doorView';
import { FilmFirstLine, filmWords } from './FilmFirstLine';
import type { FilmWay } from './FilmFirstLine';
import { isUnderWay } from './filmFirst';
import type { FilmFirstState } from './filmFirst';
import { HeroCard } from './HeroCard';
import { HowItGoes } from './HowItGoes';
import { LanternBackdrop } from './LanternBackdrop';
import { RecentFilms } from './RecentFilms';
import type { RecentFilm } from './RecentFilms';
import type { RecentRoom } from './recentRooms';
import { RoomCards } from './RoomCards';
import { useDoorAction } from './useDoorAction';
import { useProfile } from './useProfile';
import type { Profile } from './useProfile';
import './start.css';

/** What is printed on the card, for a room opened from outside it (a dropped film). */
type DoorCardValues = { profile: Profile; code: string };
type DoorHandle = { values(): DoorCardValues };

type StartPageProps = {
  ref?: Ref<DoorHandle>;
  session: RoomSession | null;
  snapshot: RoomSnapshot | null;
  /** From an invite link (#/room/<code>), until I am in or it is dismissed. */
  inviteCode: string | null;
  /** The page came back to a knock that was out: its room. */
  knockedAt: string | null;
  onDismissInvite(): void;
  /** "Pick a film…": choose a film; the room opens around it. */
  onPickFilm(): void;
  /** Where that film has got to, and the ways on from there. */
  film: FilmFirstState;
  onFilmWay(way: FilmWay): void;
  /** "Watch just for me": choose a video file, no room. */
  onWatchAlone(): void;
  /** "Start without a film": open a room under this name. */
  onStartRoom(profile: Profile, code: string): Promise<void>;
  onJoin(profile: Profile, code: string): Promise<void>;
  /** Settings → Connection (the user's own relay server). */
  onOpenConnection(): void;
  recentRooms: readonly RecentRoom[];
  onForgetRoom(code: string): void;
  recent: readonly RecentFilm[];
  /** Film first, like "Pick a film…". */
  onOpenRecent(id: string): void;
  onLinkFolder(): void;
  canLinkFolders: boolean;
};

/**
 * The page with no film open. First screen: tonight's card and what to do with
 * it. Below it: how the evening goes. On the way into somebody's room the whole
 * page is that room's door instead.
 *
 * Nothing here waits for anything heavy: it is plain HTML and CSS. The ink of
 * the title, the lanterns behind the first screen and the stage below it are
 * drawn later, once the page is up and idle, and the page is whole without
 * them.
 */
function StartPage(props: StartPageProps) {
  const { session, snapshot, inviteCode, film, recentRooms } = props;
  const status = snapshot?.status ?? { kind: 'idle' as const };
  const code = snapshot?.code ?? null;
  const profile = useProfile(snapshot?.me);
  const action = useDoorAction();
  const [roomCode, setRoomCode] = useState(() => newRoomCode());
  const scroller = useRef<HTMLDivElement>(null);
  const below = useRef<HTMLElement>(null);

  const ready = session !== null;
  const startCode = normalizeRoomCode(roomCode);
  // A room name that cannot be one is fixed on the card; a film in hand does not wait for it.
  useImperativeHandle(props.ref, () => ({ values: () => ({ profile: profile.value(), code: startCode ?? newRoomCode() }) }));
  const filmComing = isUnderWay(film);
  // The room just opened from this card is not one from before.
  const earlier = status.kind === 'in-room' ? recentRooms.filter((room) => room.code !== snapshot?.code) : recentRooms;
  const anyRecent = earlier.length > 0 || props.recent.length > 0;
  // A film on its way keeps the card it was picked on, whatever its room is doing meanwhile.
  const room = status.kind === 'idle' && props.knockedAt !== null ? 'waiting' : status.kind;
  const view = filmComing ? 'start' : doorView({ room, invited: inviteCode !== null, opening: action.pending === 'create' });
  // A connection that failed no longer knows its room: what was tried last does.
  const [tried, setTried] = useState<{ kind: 'create' | 'join'; code: string } | null>(null);
  const doorCode = view === 'invited' ? inviteCode : (code ?? props.knockedAt ?? tried?.code ?? null);
  const behavior = () => (prefersReducedMotion() ? 'auto' : 'smooth') as ScrollBehavior;
  const toHow = () => {
    below.current?.focus({ preventScroll: true });
    below.current?.scrollIntoView({ behavior: behavior(), block: 'start' });
  };
  const toCard = () => scroller.current?.scrollTo({ top: 0, behavior: behavior() });
  const leave = () => action.run('leave', () => session?.leave());
  const join = (target: string) => {
    setTried({ kind: 'join', code: target });
    action.run('join', () => props.onJoin(profile.value(), target));
  };
  const create = (target: string) => {
    setTried({ kind: 'create', code: target });
    action.run('create', () => props.onStartRoom(profile.value(), target));
  };

  const filmLine = filmWords(film);

  if (view !== 'start') {
    return (
      <div className="st-page">
        <div className="st-first">
          <section aria-label="The way in" data-tour="ticket" data-state={room} data-view={view} className="st-w st-ticket">
            <JoinPage
              view={view}
              session={session}
              snapshot={snapshot}
              code={doorCode}
              invited={inviteCode !== null && inviteCode === doorCode}
              known={recentRooms.some((room) => room.code === doorCode)}
              profile={profile}
              action={action}
              onJoin={() => inviteCode && join(inviteCode)}
              onAgain={() => doorCode && (tried?.kind === 'create' ? create(doorCode) : join(doorCode))}
              onCancel={leave}
              onLeave={() => {
                props.onDismissInvite();
                if (status.kind !== 'idle') leave();
              }}
              onOpenMyself={() => action.run('create', () => session?.createInstead())}
              onForget={() => {
                if (doorCode) props.onForgetRoom(doorCode);
                props.onDismissInvite();
                leave();
              }}
              onOpenConnection={props.onOpenConnection}
              onPickFilm={props.onWatchAlone}
            />
          </section>
        </div>
      </div>
    );
  }

  return (
    <div ref={scroller} className="st-page">
      <div className="st-first">
        <LanternBackdrop page={scroller} />
        <section aria-label="Welcome" data-tour="ticket" data-state={status.kind} data-view={view} className="st-w st-ticket">
          <HeroCard
            profile={profile}
            roomCode={roomCode}
            onRoomCode={setRoomCode}
            onNewRoomCode={() => setRoomCode(newRoomCode())}
            roomCodeValid={startCode !== null}
          />
          <ActionRow
            ready={ready}
            canStart={startCode !== null}
            filmComing={filmComing}
            action={action}
            onPickFilm={props.onPickFilm}
            onStartWithoutFilm={() => startCode && create(startCode)}
            onWatchAlone={props.onWatchAlone}
            onJoin={join}
            onHowItWorks={toHow}
          />
          {filmLine ? (
            <FilmFirstLine words={filmLine} onWay={props.onFilmWay} />
          ) : (
            <p className="st-drop">
              <Icon name="file" size={14} />
              Or drop a film anywhere on this page. It opens paused, with the invitation ready to copy.
            </p>
          )}
          <div className="st-recents" data-rooms={earlier.length > 0 || undefined} data-empty={!anyRecent || undefined}>
            {anyRecent && <Kicker className="st-recents-k">Recent · Tap to show it tonight</Kicker>}
            <div className="st-recents-row">
              {earlier.length > 0 && <RoomCards rooms={earlier} disabled={!ready || filmComing || action.pending !== null} onRejoin={join} />}
              <RecentFilms films={props.recent} title="Recently watched · Click to show it tonight" onOpen={props.onOpenRecent} onLinkFolder={props.canLinkFolders ? props.onLinkFolder : undefined} />
            </div>
          </div>
        </section>
        <button type="button" className="wt-kicker st-cue" onClick={toHow}>
          How the evening goes
          <Icon name="chev" size={14} />
        </button>
      </div>
      <HowItGoes ref={below} onBackToCard={toCard} />
    </div>
  );
}

export { StartPage };
export type { DoorHandle };
