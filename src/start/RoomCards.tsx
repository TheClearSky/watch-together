import { useState } from 'react';
import { Button, Icon, Kicker, Paper } from '../ui';
import { whenWords } from './recentRooms';
import type { RecentRoom } from './recentRooms';

type RoomCardsProps = {
  rooms: readonly RecentRoom[];
  /** Something is already on its way. */
  disabled: boolean;
  onRejoin(code: string): void;
};

/** The room left last, one click from going back; the ones before it behind a word. */
function RoomCards({ rooms, disabled, onRejoin }: RoomCardsProps) {
  const [all, setAll] = useState(false);
  const now = Date.now();
  return (
    <section className="st-recent st-rooms" aria-labelledby="start-rooms">
      <Kicker as="h2" id="start-rooms">
        {all ? 'Recent rooms' : 'Recent room'}
      </Kicker>
      <ul className="st-cards" data-all={all || undefined}>
        {rooms.map((room) => (
          <li key={room.code}>
            <button type="button" className="st-mini" data-wt="recent-room" data-code={room.code} disabled={disabled} title={`Ask to come back into ${room.code}`} onClick={() => onRejoin(room.code)}>
              <Paper as="span" body="slip" className="st-mini-p">
                <span className="st-mini-w">
                  <span className="wt-kicker st-mini-k">{room.code}</span>
                  <span className="st-mini-t">{whenWords(room.seen, now)}</span>
                </span>
                <Icon name="chevr" />
              </Paper>
            </button>
          </li>
        ))}
      </ul>
      {rooms.length > 1 && (
        <Button variant="act-dark" className="st-more-rooms" aria-expanded={all} onClick={() => setAll((shown) => !shown)}>
          {all ? 'Only the last one' : `${rooms.length - 1} more`}
        </Button>
      )}
    </section>
  );
}

export { RoomCards };
