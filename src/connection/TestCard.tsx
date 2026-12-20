import { Icon, Kicker } from '../ui';
import type { CardLine } from './cardLines';

const MARKS = { ok: 'OK', bad: 'Problem' };

/** The lines of the Connection page, on a card like the one that is filmed before the reel starts. */
function TestCard({ lines }: { lines: readonly CardLine[] }) {
  return (
    <section className='wt-tcard' data-wt='test-card' aria-labelledby='wt-tcard-h'>
      <i className='wt-tcard-crops' aria-hidden='true' />
      <i className='wt-tcard-strip' aria-hidden='true' />
      <Kicker as='h3' id='wt-tcard-h'>
        What this browser knows
      </Kicker>
      <ul className='wt-tcard-lines'>
        {lines.map(({ id, mark, text, detail }) => (
          <li key={id} data-mark={mark}>
            <span className='wt-tcard-sq'>{mark !== 'dash' && <Icon name={mark === 'ok' ? 'check' : 'close'} size={14} label={MARKS[mark]} />}</span>
            <span className='wt-tcard-t'>
              {text}
              {detail && <small>{detail}</small>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export { TestCard };
