/** The three places a request is printed. It is in one of them at a time. */
import { Button, ExpiryRule, Kicker, LowerThird, Stamp } from '../ui';
import { AskActions } from './AskActions';
import { ASK_WORDS, askSentence, shortKicker } from './kinds';
import type { Ask } from './model';
import { askId, bandLines, msLeft } from './model';
import { SheetLines } from './LinePlaces';
import type { RequestDesk } from './useRequests';
import type { LineDesk } from './useLines';

/** Somebody in the room has a printed stamp; at the door it is still blank. */
const stamp = (ask: Ask, size?: 'xs') => <Stamp name={ask.name} {...(ask.seed === undefined ? { hollow: true } : { seed: ask.seed })} size={size} />;

/** The lines they take in the band. */
function bandUse(desk: RequestDesk): number {
  const { printed, more } = bandLines(desk.shown, desk.waiting.length);
  return printed.length + (more > 0 ? 1 : 0);
}

/** Under the line of names in the open band. */
function BandRequests({ desk, onAll }: { desk: RequestDesk; onAll(): void }) {
  const { printed, more } = bandLines(desk.shown, desk.waiting.length);
  return (
    <>
      {printed.map((ask, index) => (
        <div key={askId(ask)} className='wt-cred wt-ask' role='group' aria-label={askSentence(ask)} data-wt={ASK_WORDS[ask.kind].hooks.line}>
          <span className='wt-cred-k'>{ASK_WORDS[ask.kind].kicker}</span>
          <span className='wt-ask-n'>
            <span className='wt-name'>
              {stamp(ask, 'xs')}
              <b>{ask.name}</b>
            </span>
            {ask.detail && (
              <span className='wt-ask-what' title={ask.detail.name}>
                <span>{ask.detail.name}</span> {ask.detail.size}
              </span>
            )}
            <AskActions ask={ask} desk={desk} place={`band ${index}/${bandUse(desk)}`} size='xs' clock={<ExpiryRule since={ask.since} windowMs={ask.windowMs} />} />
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

/** A slip over the film's foot: one at a time, the oldest first. A phone's is one line high: to decline somebody at
 *  the door is on its room's page. */
function SlipRequest({ desk, spot, phone }: { desk: RequestDesk; spot: string; phone: boolean }) {
  const ask = desk.shown[0];
  if (!ask) return null;
  return (
    <div data-wt={ASK_WORDS[ask.kind].hooks.line} title={ask.detail?.name}>
      <LowerThird
        key={askId(ask)}
        className='wt-ask-slip'
        kicker={shortKicker(ask)}
        name={ask.name}
        stamp={stamp(ask)}
        since={ask.since}
        windowMs={ask.windowMs}
        more={desk.shown.length - 1}
        clock={phone ? 'beside' : 'numeral'}
        actions={<AskActions ask={ask} desk={desk} place={spot} size='sm' brief={phone} />}
      />
    </div>
  );
}

/** At the foot of an open sheet, and my own lines after them. `everyone`: the ones put aside too. */
function SheetRequests({ desk, everyone, lines }: { desk: RequestDesk; everyone: boolean; lines: LineDesk }) {
  const asks = everyone ? desk.all : desk.shown;
  if (asks.length === 0 && lines.lines.every((line) => line.unlessNamed)) return null;
  const now = Date.now();
  const aside = (ask: Ask) => desk.waiting.includes(ask);
  return (
    <section className='wt-paper wt-paper--flat wt-ask-foot' aria-label={asks.length > 0 ? 'Waiting for your answer' : 'Going on'} data-wt='door'>
      {asks.map((ask, index) => (
        <div key={askId(ask)} className='wt-ask-row' data-from={ask.from} role='group' aria-label={askSentence(ask)} data-wt={ASK_WORDS[ask.kind].hooks.line}>
          {stamp(ask)}
          <span className='wt-ask-who'>
            <Kicker as='span'>{shortKicker(ask)}</Kicker>
            <b>{ask.name}</b>
            {ask.detail && <small title={ask.detail.name}>{ask.detail.name}</small>}
          </span>
          {msLeft(ask, now) > 0 ? <ExpiryRule since={ask.since} windowMs={ask.windowMs} /> : <Kicker as='span'>Still waiting</Kicker>}
          <AskActions key={String(aside(ask))} ask={ask} desk={desk} place={`sheet ${index}/${asks.length}`} size='sm' aside={aside(ask)} />
        </div>
      ))}
      <SheetLines desk={lines} />
    </section>
  );
}

export { bandUse, BandRequests, SheetRequests, SlipRequest };
