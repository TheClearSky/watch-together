import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { RoomSession, RoomSnapshot } from '@theclearsky/easy-peer-room';
import { formatTime } from '../player/time';
import { SettledButton } from '../requests/SettledButton';
import type { DoorView } from '../start/doorView';
import { HostName } from '../start/HostName';
import { NobodyHere } from '../start/NobodyHere';
import type { DoorAction } from '../start/useDoorAction';
import type { ProfileState } from '../start/useProfile';
import { Button, Kicker, knockFill, Numeral, Stamp } from '../ui';
import { cardToBand } from './ceremony';
import { endingWords, knockWords } from './door';
import { DoorCard } from './DoorCard';
import { KnockSteps } from './KnockSteps';
import { roomTitle } from './roomTitle';
import { hostOf, useKnock } from './useKnock';
import './join.css';

/** The room turns everybody at its door away as its owner goes; the two pieces of news arrive this close together. */
const SAME_NEWS_MS = 4000;

type JoinPageProps = {
  view: Exclude<DoorView, 'start'>;
  session: RoomSession | null;
  snapshot: RoomSnapshot | null;
  /** The room it is about; a failed connection no longer knows. */
  code: string | null;
  /** Came with an invite link, not with a typed code. */
  invited: boolean;
  /** I have been in this room before. */
  known: boolean;
  profile: ProfileState;
  action: DoorAction;
  onJoin(): void;
  /** Once more, whatever was being tried: the same room, joined or opened. */
  onAgain(): void;
  /** Take the knock back. */
  onCancel(): void;
  /** Away from this door, to the start card. */
  onLeave(): void;
  /** Nobody answered: be the one who opens it. */
  onOpenMyself(): void;
  /** Leave, and take the room off this device's list. */
  onForget(): void;
  onOpenConnection(): void;
  /** A film of mine, for me, whatever the door does. */
  onPickFilm(): void;
};

/** A room's door, from the invitation to the way in: one card, reprinted as the knock gets on. */
function JoinPage(props: JoinPageProps) {
  const { view, session, snapshot, code, invited, known, profile, action } = props;
  const status = snapshot?.status ?? { kind: 'idle' as const };
  const room = code ?? 'the room';
  const knock = useKnock(session, snapshot);
  const words = knockWords({ ...knock, code: room, invited, known });
  const { phase } = words;
  const box = useRef<HTMLDivElement>(null);

  // Whose door it was, and whether they went as it closed.
  const host = hostOf(session, snapshot);
  const [hostLeft, setHostLeft] = useState(false);
  const closedAt = useRef(0);
  const seen = useRef(false); // an owner I only know of has not left
  const here = host?.here ?? null;
  useEffect(() => {
    closedAt.current = Date.now();
    setHostLeft(false);
    if (view !== 'closed') seen.current = false;
  }, [view]);
  useEffect(() => {
    if (view === 'knocking' && here) seen.current = true;
    if (view === 'closed' && here === false && seen.current && Date.now() - closedAt.current < SAME_NEWS_MS) setHostLeft(true);
  }, [view, here]);
  const ending = endingWords({ status, host: host?.name ?? null, hostLeft });

  // The button that was just pressed goes with its step: the keyboard stays with the card.
  const step = `${view}:${phase === 'blocked'}`;
  const before = useRef(view === 'closed' ? null : step); // the room just ended under me: its words come first
  useLayoutEffect(() => {
    if (before.current === step) return;
    before.current = step;
    const active = document.activeElement;
    if (!active || active === document.body) box.current?.querySelector<HTMLElement>('#door-title')?.focus({ preventScroll: true });
  }, [step]);

  // Let in: the card becomes the band.
  const onMyWay = useRef(false);
  onMyWay.current = view === 'knocking';
  useLayoutEffect(() => {
    const here = box.current;
    return () => {
      if (here && onMyWay.current && session?.getSnapshot().status.kind === 'in-room') cardToBand(here);
    };
  }, [session]);

  const leaving = action.pending === 'leave';
  const film = (
    <Button variant='act-dark' data-tour='open-file' data-wt='pick-film' onClick={props.onPickFilm}>
      Pick a film for yourself…
    </Button>
  );

  let kicker = `${invited ? 'You’re invited · ' : ''}Room ${room}`;
  let title = code ? roomTitle(code) : 'Watch Together';
  let aside: ReactNode = null;
  let body: ReactNode;
  let below: ReactNode;
  let spoken = '';
  if (view === 'invited') {
    const ready = session !== null;
    const joining = action.pending === 'join';
    body = (
      <>
        <div className='st-door-row'>
          <div className='wt-kicker st-joinas'>
            <Kicker as='span'>Join as</Kicker>
            <HostName profile={profile} />
          </div>
          <Button
            variant='ink'
            iconAfter={ready && !joining ? 'chevr' : undefined}
            iconSize={14}
            data-tour='join-invite'
            data-wt='join'
            disabled={!ready || action.pending !== null}
            aria-busy={!ready || joining || undefined}
            onClick={props.onJoin}
          >
            {(!ready || joining) && <i className='st-busy' aria-hidden='true' />}
            {!ready ? 'Getting ready…' : joining ? 'Joining…' : 'Join the room'}
          </Button>
        </div>
        {action.failure?.kind === 'join' && (
          <p role='alert' className='st-strong'>
            Couldn’t join: {action.failure.message}
          </p>
        )}
        <p className='st-soft'>You knock, and someone in the room lets you in.</p>
      </>
    );
    below = (
      <div className='wt-door-acts'>
        <Button variant='act-dark' data-wt='start-own' disabled={action.pending !== null} onClick={props.onLeave}>
          Start my own room instead
        </Button>
        {film}
      </div>
    );
  } else if (view === 'knocking') {
    spoken = words.spoken;
    aside = (
      <>
        <Numeral size='t7' fill={knockFill(words.seconds)}>
          {formatTime(words.seconds)}
        </Numeral>
        <Kicker>{words.kicker}</Kicker>
      </>
    );
    const settings = (
      <Button variant={phase === 'blocked' ? 'ink' : 'act-dark'} data-wt='connection' onClick={props.onOpenConnection}>
        Connection settings
      </Button>
    );
    body = (
      <>
        <KnockSteps steps={words.steps} seconds={words.seconds} />
        <div className='wt-door-note'>
          <p className='st-soft'>{words.note}</p>
          {phase === 'blocked' && settings}
          {phase === 'overdue' && (
            <Button variant='ink' data-wt='knock-again' onClick={props.onAgain}>
              Knock again
            </Button>
          )}
        </div>
      </>
    );
    below = (
      <>
        <div className='wt-door-acts'>
          <span className='wt-door-me'>
            <Stamp name={profile.name} seed={profile.avatar} size='md' />
            <span>
              <b>{profile.name}</b>
              <Kicker as='span'>You · Knocking</Kicker>
            </span>
          </span>
          <SettledButton place='cancel' variant='dark' data-wt='cancel-knock' disabled={leaving} aria-busy={leaving || undefined} onClick={props.onCancel}>
            {leaving && <i className='st-busy' aria-hidden='true' />}
            {leaving ? 'Cancelling…' : 'Cancel knock'}
          </SettledButton>
          {phase !== 'blocked' && settings}
          {film}
        </div>
        {phase === 'quiet' && code && (
          <div className='wt-door-else' data-wt='nobody-answered'>
            <Kicker as='span'>Nobody answered?</Kicker>
            <SettledButton place='open' variant='act-dark' data-wt='open-myself' disabled={action.pending !== null} onClick={props.onOpenMyself}>
              Open {code} yourself
            </SettledButton>
            <span className='st-dot' aria-hidden='true'>
              ·
            </span>
            <SettledButton place='other' variant='act-dark' data-wt='other-room' disabled={leaving} onClick={props.onLeave}>
              Start a different room
            </SettledButton>
          </div>
        )}
        {known && code && <NobodyHere key={code} code={code} quiet={phase === 'quiet'} onForget={props.onForget} />}
      </>
    );
  } else {
    kicker = code ? `Room ${code}` : 'Watch together';
    title = 'The doors are closed';
    spoken = `${title}. ${ending.why} ${ending.next}`;
    const joining = action.pending !== null && !leaving;
    body = (
      <>
        <div className='wt-door-why'>
          <p className='st-strong'>{ending.why}</p>
          <p className='st-soft'>{ending.next}</p>
          {ending.detail && (
            <p className='st-soft'>
              The browser said: <span className='wt-door-detail'>{ending.detail}</span>
            </p>
          )}
        </div>
        <div className='st-door-acts'>
          {ending.again && code && (
            <SettledButton place='again' variant='ink' data-wt='knock-again' disabled={action.pending !== null} aria-busy={joining || undefined} onClick={props.onAgain}>
              {joining && <i className='st-busy' aria-hidden='true' />}
              {ending.again}
            </SettledButton>
          )}
          <SettledButton place='ok' variant={ending.again && code ? 'line' : 'ink'} data-wt='closed-ok' disabled={leaving} aria-busy={leaving || undefined} onClick={props.onLeave}>
            {leaving && <i className='st-busy' aria-hidden='true' />}
            Back to the start
          </SettledButton>
        </div>
      </>
    );
    below = <div className='wt-door-acts'>{film}</div>;
  }

  return (
    <div ref={box} className='wt-door' data-step={view === 'knocking' ? phase : view}>
      <DoorCard kicker={kicker} title={title} aside={aside}>
        {body}
      </DoorCard>
      {below}
      <p className='wt-sr' role='status'>
        {spoken}
      </p>
    </div>
  );
}

export { JoinPage };
