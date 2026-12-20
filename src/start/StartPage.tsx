import { useImperativeHandle, useRef, useState } from 'react';
import type { Ref } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { newRoomCode, normalizeRoomCode } from '@theclearsky/easy-peer-room';
import { ClosedCard } from '../join/ClosedCard';
import { InvitedCard } from '../join/InvitedCard';
import { KnockingCard } from '../join/KnockingCard';
import { Button, Icon, Kicker } from '../ui';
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
import { NobodyHere } from './NobodyHere';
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
  /** From an invite link (#/room/<code>), until used or dismissed. */
  inviteCode: string | null;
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
  onOpenRoom(): void;
  /** Settings → Connection (the user's own relay server). */
  onOpenConnection(): void;
  recentRooms: readonly RecentRoom[];
  onForgetRoom(code: string): void;
  recent: readonly RecentFilm[];
  /** Film first, like "Pick a film…"; `alone` on the way into someone's room. */
  onOpenRecent(id: string, alone: boolean): void;
  onLinkFolder(): void;
  canLinkFolders: boolean;
};

/**
 * The page with no film open. First screen: tonight's card and what to do with
 * it (or, on the way into a room, the step you are at). Below it: how the
 * evening goes.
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
  // A film on its way keeps the card it was picked on, whatever its room is doing meanwhile.
  const view = filmComing ? 'start' : doorView({ room: status.kind, invited: inviteCode !== null, opening: action.pending === 'create' });
  const behavior = () => (prefersReducedMotion() ? 'auto' : 'smooth') as ScrollBehavior;
  const toHow = () => {
    below.current?.focus({ preventScroll: true });
    below.current?.scrollIntoView({ behavior: behavior(), block: 'start' });
  };
  const toCard = () => scroller.current?.scrollTo({ top: 0, behavior: behavior() });
  const leave = () => action.run('leave', () => session?.leave());
  const join = (target: string) => action.run('join', () => props.onJoin(profile.value(), target));

  const recent = (
    <div className="st-recents" data-rooms={earlier.length > 0 || undefined}>
      <Kicker className="st-recents-k">Recent · Tap to show it tonight</Kicker>
      <div className="st-recents-row">
        {view === 'start' && earlier.length > 0 && <RoomCards rooms={earlier} disabled={!ready || filmComing || action.pending !== null} onRejoin={join} />}
        <RecentFilms
          films={props.recent}
          title={view === 'start' ? 'Recently watched · Click to show it tonight' : 'Recently watched'}
          onOpen={(id) => props.onOpenRecent(id, view !== 'start')}
          onLinkFolder={props.canLinkFolders ? props.onLinkFolder : undefined}
        />
      </div>
    </div>
  );
  const filmLine = filmWords(film);

  let card;
  if (view === 'knocking') {
    card = (
      <>
        <KnockingCard
          code={code}
          status={status}
          profile={profile}
          action={action}
          onCancel={leave}
          onDetails={props.onOpenRoom}
          onOpenConnection={props.onOpenConnection}
        />
        {code && recentRooms.some((room) => room.code === code) && (
          <NobodyHere
            key={code}
            code={code}
            status={status}
            onForget={() => {
              props.onForgetRoom(code);
              leave();
            }}
          />
        )}
      </>
    );
  } else if (view === 'closed') {
    card = <ClosedCard code={code} status={status} action={action} onOk={leave} />;
  } else if (view === 'invited' && inviteCode) {
    card = (
      <InvitedCard
        code={inviteCode}
        profile={profile}
        ready={ready}
        action={action}
        onJoin={() => join(inviteCode)}
        onStartOwn={props.onDismissInvite}
      />
    );
  } else {
    card = (
      <>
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
          onStartWithoutFilm={() => startCode && action.run('create', () => props.onStartRoom(profile.value(), startCode))}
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
      </>
    );
  }

  return (
    <div ref={scroller} className="st-page">
      <div className="st-first">
        <LanternBackdrop page={scroller} />
        <section aria-label="Welcome" data-tour="ticket" data-state={status.kind} data-view={view} className="st-w st-ticket">
          {card}
          {view !== 'start' && (
            <p className="st-roomacts">
              <Button variant="dark" icon="projector" data-tour="open-file" data-wt="pick-film" onClick={props.onWatchAlone}>
                Pick a film…
              </Button>
            </p>
          )}
          {recent}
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
