import { Diamond, Icon, Kicker, Numeral, Paper, Title } from '../ui';
import { EditInPlace } from './EditInPlace';
import { HostName } from './HostName';
import type { ProfileState } from './useProfile';
import { useWetTitle } from './useWetTitle';

/** The title's element id: stable, so an effect can be drawn over the real heading. */
const START_TITLE_ID = 'start-title';

type HeroCardProps = {
  profile: ProfileState;
  roomCode: string;
  onRoomCode(code: string): void;
  onNewRoomCode(): void;
  /** The typed room name is one a room can have. */
  roomCodeValid: boolean;
};

/** Tonight's card: who hosts, the title, how many are here, and the room's name. */
function HeroCard({ profile, roomCode, onRoomCode, onNewRoomCode, roomCodeValid }: HeroCardProps) {
  const { card, paper, titleBox, ink } = useWetTitle();
  return (
    <Paper ref={card} as="section" rules className="st-hero" aria-labelledby={START_TITLE_ID}>
      <div ref={paper} className="st-ink" aria-hidden="true" />
      <div className="wt-kicker st-k">
        <span className="st-k-lead">Watch together · Tonight</span>
        <span className="st-dot st-dot--wide" aria-hidden="true">
          ·
        </span>
        <span>Hosted by</span>
        <HostName profile={profile} owner />
      </div>
      <div ref={titleBox} className="st-titlebox" data-slot="start-title" data-ink={ink}>
        <Title as="h1" size="t7" print id={START_TITLE_ID} className="st-title">
          Pick tonight's film
        </Title>
      </div>
      <div className="st-num">
        <Numeral size="t7" fill={0}>
          0
        </Numeral>
        <Kicker as="span">Nobody yet</Kicker>
      </div>
      <p className="st-foot">
        <span>The film you pick becomes the room</span>
        <Diamond />
        <b>Nothing is uploaded</b>
        <Diamond />
        <span>You decide who comes in</span>
      </p>
      <div className="st-room">
        <Kicker as="span">Room</Kicker>
        <EditInPlace
          label="Room name"
          value={roomCode}
          onChange={onRoomCode}
          hook="room-code"
          className="st-room-n"
          input={{ 'aria-invalid': !roomCodeValid || undefined, 'aria-describedby': 'start-room-hint', autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false }}
        />
        <button type="button" className="wt-ib-ink" data-wt="room-dice" aria-label="New room name" title="New room name" onClick={onNewRoomCode}>
          <Icon name="dice" />
        </button>
        <span id="start-room-hint" className="st-room-h" data-invalid={!roomCodeValid || undefined} aria-live="polite">
          {roomCodeValid ? 'Your invitation is printed with this name' : 'Use word-word-1234, like merry-otter-4821.'}
        </span>
      </div>
    </Paper>
  );
}

export { HeroCard, START_TITLE_ID };
