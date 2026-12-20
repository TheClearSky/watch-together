/** The three places a request is printed. It is in one of them at a time. */
import { Button, ExpiryRule, Kicker, LowerThird, Stamp } from '../ui';
import { AskActions } from './AskActions';
import { ASK_WORDS } from './kinds';
import type { Ask } from './model';
import { askId, bandLines, msLeft } from './model';
import type { RequestDesk } from './useRequests';

const groupLabel = (ask: Ask) => `${ask.name}, ${ASK_WORDS[ask.kind].kicker.toLowerCase()}`;

/** Under the line of names in the open band. */
function BandRequests({ desk, onAll }: { desk: RequestDesk; onAll(): void }) {
  const { printed, more } = bandLines(desk.shown, desk.waiting.length);
  const lines = printed.length + (more > 0 ? 1 : 0);
  return (
    <>
      {printed.map((ask, index) => (
        <div key={askId(ask)} className='wt-cred wt-ask' role='group' aria-label={groupLabel(ask)} data-wt='knock'>
          <span className='wt-cred-k'>{ASK_WORDS[ask.kind].kicker}</span>
          <span className='wt-ask-n'>
            <span className='wt-name'>
              <Stamp name={ask.name} hollow size='xs' />
              <b>{ask.name}</b>
            </span>
            <AskActions ask={ask} desk={desk} place={`band ${index}/${lines}`} size='xs' clock={<ExpiryRule since={ask.since} windowMs={ask.windowMs} />} />
          </span>
        </div>
      ))}
      {more > 0 && (
        <div className='wt-cred'>
          <span className='wt-cred-k'>{printed.length === 0 ? 'At the door' : ''}</span>
          <span className='wt-cred-n'>
            <Button variant='act' cap data-wt='waiting' className='wt-foot-act' aria-haspopup='dialog' onClick={onAll}>
              {printed.length === 0 ? '' : '+'}
              {more} waiting
            </Button>
          </span>
        </div>
      )}
    </>
  );
}

/** A slip over the film's foot: one at a time, the oldest first. */
function SlipRequest({ desk, spot }: { desk: RequestDesk; spot: string }) {
  const ask = desk.shown[0];
  if (!ask) return null;
  return (
    <div data-wt='knock'>
      <LowerThird
        key={askId(ask)}
        className='wt-ask-slip'
        kicker={ASK_WORDS[ask.kind].kicker}
        name={ask.name}
        since={ask.since}
        windowMs={ask.windowMs}
        more={desk.shown.length - 1}
        actions={<AskActions ask={ask} desk={desk} place={spot} size='sm' />}
      />
    </div>
  );
}

/** At the foot of an open sheet. `everyone`: the ones put aside too. */
function SheetRequests({ desk, everyone }: { desk: RequestDesk; everyone: boolean }) {
  const asks = everyone ? desk.all : desk.shown;
  if (asks.length === 0) return null;
  const now = Date.now();
  const aside = (ask: Ask) => desk.waiting.includes(ask);
  return (
    <section className='wt-paper wt-paper--flat wt-ask-foot' aria-label='Waiting for your answer' data-wt='door'>
      {asks.map((ask, index) => (
        <div key={askId(ask)} className='wt-ask-row' role='group' aria-label={groupLabel(ask)} data-wt='knock'>
          <Stamp name={ask.name} hollow />
          <span className='wt-ask-who'>
            <Kicker as='span'>{ASK_WORDS[ask.kind].kicker}</Kicker>
            <b>{ask.name}</b>
          </span>
          {msLeft(ask, now) > 0 ? <ExpiryRule since={ask.since} windowMs={ask.windowMs} /> : <Kicker as='span'>Still waiting</Kicker>}
          <AskActions key={String(aside(ask))} ask={ask} desk={desk} place={`sheet ${index}/${asks.length}`} size='sm' aside={aside(ask)} />
        </div>
      ))}
    </section>
  );
}

export { BandRequests, SheetRequests, SlipRequest };
