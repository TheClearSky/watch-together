import { useRef, useState } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { newRoomCode, normalizeRoomCode } from '@theclearsky/easy-peer-room';
import { ClosedCard } from '../join/ClosedCard';
import { InvitedCard } from '../join/InvitedCard';
import { KnockingCard } from '../join/KnockingCard';
import { avatarSeed } from '../social/Avatar';
import { Button, Icon } from '../ui';
import { prefersReducedMotion } from '../ui/motion';
import { ActionRow } from './ActionRow';
import { doorView } from './doorView';
import { HeroCard } from './HeroCard';
import { HowItGoes } from './HowItGoes';
import { InRoomCard } from './InRoomCard';
import type { FrontShare } from './InRoomCard';
import { LanternBackdrop } from './LanternBackdrop';
import { RecentFilms } from './RecentFilms';
import type { RecentFilm } from './RecentFilms';
import { useDoorAction } from './useDoorAction';
import { useProfile } from './useProfile';
import type { Profile } from './useProfile';
import './start.css';

type StartPageProps = {
  session: RoomSession | null;
  snapshot: RoomSnapshot | null;
  /** From an invite link (#/room/<code>), until used or dismissed. */
  inviteCode: string | null;
  onDismissInvite(): void;
  /** "Pick a film…": choose a video file. */
  onPickFilm(): void;
  /** "Watch just for me": choose a video file, no room. */
  onWatchAlone(): void;
  /** "Start without a film": open a room under this name. */
  onStartRoom(profile: Profile, code: string): Promise<void>;
  onJoin(profile: Profile, code: string): Promise<void>;
  onOpenRoom(): void;
  /** Settings → Connection (the user's own relay server). */
  onOpenConnection(): void;
  shares: readonly FrontShare[];
  onWatch(shareId: string): void;
  recent: readonly RecentFilm[];
  onOpenRecent(id: string): void;
  onLinkFolder(): void;
  canLinkFolders: boolean;
  onNotice(message: string): void;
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
  const { session, snapshot, inviteCode } = props;
  const status = snapshot?.status ?? { kind: 'idle' as const };
  const code = snapshot?.code ?? null;
  const profile = useProfile(snapshot?.me);
  const action = useDoorAction();
  const [roomCode, setRoomCode] = useState(() => newRoomCode());
  const scroller = useRef<HTMLDivElement>(null);
  const below = useRef<HTMLElement>(null);

  const ready = session !== null;
  const startCode = normalizeRoomCode(roomCode);
  const view = doorView({ room: status.kind, invited: inviteCode !== null, opening: action.pending === 'create' });
  const behavior = () => (prefersReducedMotion() ? 'auto' : 'smooth') as ScrollBehavior;
  const toHow = () => {
    below.current?.focus({ preventScroll: true });
    below.current?.scrollIntoView({ behavior: behavior(), block: 'start' });
  };
  const toCard = () => scroller.current?.scrollTo({ top: 0, behavior: behavior() });
  const leave = () => action.run('leave', () => session?.leave());
  const join = (target: string) => action.run('join', () => props.onJoin(profile.value(), target));

  const recent = (
    <RecentFilms films={props.recent} onOpen={props.onOpenRecent} onLinkFolder={props.canLinkFolders ? props.onLinkFolder : undefined} />
  );

  let card;
  if (view === 'in-room' && snapshot && code && snapshot.link) {
    card = (
      <InRoomCard
        code={code}
        link={snapshot.link}
        myName={snapshot.me.name}
        people={[...snapshot.online].map((id) => ({
          id,
          name: session?.nameOf(id) ?? '…',
          seed: avatarSeed(session?.avatarOf(id), id),
          owner: snapshot.room?.owner === id,
        }))}
        shares={props.shares}
        onWatch={props.onWatch}
        onNotice={props.onNotice}
      />
    );
  } else if (view === 'knocking') {
    card = (
      <KnockingCard
        code={code}
        status={status}
        profile={profile}
        action={action}
        onCancel={leave}
        onDetails={props.onOpenRoom}
        onOpenConnection={props.onOpenConnection}
      />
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
          action={action}
          onPickFilm={props.onPickFilm}
          onStartWithoutFilm={() => startCode && action.run('create', () => props.onStartRoom(profile.value(), startCode))}
          onWatchAlone={props.onWatchAlone}
          onJoin={join}
          onHowItWorks={toHow}
        />
        <p className="st-drop">
          <Icon name="file" size={14} />
          Or drop a film anywhere on this page. It opens paused.
        </p>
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
              <Button variant={view === 'in-room' ? 'gold' : 'dark'} icon="projector" data-tour="open-file" data-wt="pick-film" onClick={props.onPickFilm}>
                Pick a film…
              </Button>
              {view === 'in-room' && (
                <Button variant="dark" onClick={props.onOpenRoom}>
                  People, chat & settings
                </Button>
              )}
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
