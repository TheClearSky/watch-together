import { Button, Kicker } from '../ui';
import { HostName } from '../start/HostName';
import type { DoorAction } from '../start/useDoorAction';
import type { ProfileState } from '../start/useProfile';
import { DoorCard } from './DoorCard';
import { roomTitle } from './roomTitle';

type InvitedCardProps = {
  code: string;
  profile: ProfileState;
  ready: boolean;
  action: DoorAction;
  onJoin(): void;
  onStartOwn(): void;
};

/** An invite link was opened: check your name, one click to knock. */
function InvitedCard({ code, profile, ready, action, onJoin, onStartOwn }: InvitedCardProps) {
  const joining = action.pending === 'join';
  return (
    <DoorCard kicker={`You’re invited · Room ${code}`} title={roomTitle(code)}>
      <div className="st-door-row">
        <div className="wt-kicker st-joinas">
          <Kicker as="span">Join as</Kicker>
          <HostName profile={profile} />
        </div>
        <Button
          variant="ink"
          iconAfter={ready && !joining ? 'chevr' : undefined}
          iconSize={14}
          data-tour="join-invite"
          data-wt="join"
          disabled={!ready || action.pending !== null}
          aria-busy={!ready || joining || undefined}
          onClick={onJoin}
        >
          {(!ready || joining) && <i className="st-busy" aria-hidden="true" />}
          {!ready ? 'Getting ready…' : joining ? 'Joining…' : 'Join the room'}
        </Button>
      </div>
      {action.failure?.kind === 'join' && (
        <p role="alert" className="st-strong">
          Couldn’t join: {action.failure.message}
        </p>
      )}
      <p className="st-soft">Someone in the room lets you in — usually in seconds.</p>
      <p>
        <Button variant="act" data-wt="start-own" onClick={onStartOwn}>
          Start my own room instead
        </Button>
      </p>
    </DoorCard>
  );
}

export { InvitedCard };
