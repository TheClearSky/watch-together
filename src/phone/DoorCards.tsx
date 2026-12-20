import { AskActions } from '../requests/AskActions';
import { ASK_WORDS, askSentence, shortKicker } from '../requests/kinds';
import { SheetLines } from '../requests/LinePlaces';
import type { Ask } from '../requests/model';
import { askId, msLeft } from '../requests/model';
import type { LineDesk } from '../requests/useLines';
import type { RequestDesk } from '../requests/useRequests';
import { capsName } from '../sheet/peopleModel';
import { ExpiryRule, formatLeft, Kicker, Numeral, Stamp, Title, useExpiryNow } from '../ui';
import './phone.css';

/** The time left, as large as the name. */
function Clock({ ask }: { ask: Ask }) {
  const now = useExpiryNow(ask.since, ask.windowMs);
  const left = msLeft(ask, now);
  if (left <= 0) return <Kicker as='span'>Still waiting</Kicker>;
  return (
    <span className='wt-door-clock'>
      <Numeral size='t6' fill={0}>
        {formatLeft(left)}
      </Numeral>
      <span className='wt-sr'>{formatLeft(left)} left</span>
    </span>
  );
}

/** "Let Meera in". A name too long for the button gives way, the words do not. */
const letIn = (name: string) => (
  <>
    Let{' '}
    <span className='wt-door-name' data-joined={!capsName(name) || undefined}>
      {name}
    </span>{' '}
    in
  </>
);

function DoorCard({ ask, desk, place }: { ask: Ask; desk: RequestDesk; place: string }) {
  const waiting = desk.waiting.includes(ask);
  return (
    <div className='wt-paper wt-paper--flat wt-door-card' data-from={ask.from} role='group' aria-label={askSentence(ask)} data-wt={ASK_WORDS[ask.kind].hooks.line}>
      <div className='wt-door-who'>
        <Stamp name={ask.name} size='md' {...(ask.seed === undefined ? { hollow: true } : { seed: ask.seed })} />
        <span className='wt-door-w'>
          <Kicker as='span'>{shortKicker(ask)}</Kicker>
          <Title size='t4' className='wt-door-n'>
            {ask.name}
          </Title>
          {ask.detail && <small title={ask.detail.name}>{ask.detail.name}</small>}
        </span>
        <Clock ask={ask} />
      </div>
      <AskActions key={String(waiting)} ask={ask} desk={desk} place={place} size='md' aside={waiting} yes={ask.kind === 'door' ? letIn(ask.name) : undefined} />
      {msLeft(ask, Date.now()) > 0 && <ExpiryRule variant='edge' since={ask.since} windowMs={ask.windowMs} />}
    </div>
  );
}

type DoorCardsProps = { desk: RequestDesk; lines: LineDesk };

/** On the room's page of a phone: everybody who waits for my answer, those put aside too, and what is going on. */
function DoorCards({ desk, lines }: DoorCardsProps) {
  // (That I have the remote stands beside my name.)
  const going = lines.lines.filter((line) => !line.unlessNamed && line.hook !== 'has-control');
  return (
    <>
      {desk.all.map((ask, index) => (
        <DoorCard key={askId(ask)} ask={ask} desk={desk} place={`page ${index}/${desk.all.length}`} />
      ))}
      {going.length > 0 && (
        <section className='wt-paper wt-paper--flat wt-door-lines' aria-label='Going on'>
          <SheetLines desk={{ ...lines, lines: going }} />
        </section>
      )}
    </>
  );
}

export { DoorCards };
