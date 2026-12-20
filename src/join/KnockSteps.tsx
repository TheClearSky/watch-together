import { Icon, Kicker } from '../ui';
import { formatTime } from '../player/time';
import type { KnockStep } from './door';

const SPOKEN = { done: 'Done: ', now: 'Now: ', next: 'Next: ', stuck: 'Stuck: ' } as const;

/** How far the knock has got: what has happened is ticked, what is going on is bold. */
function KnockSteps({ steps, seconds }: { steps: readonly KnockStep[]; seconds: number }) {
  return (
    <ol className='wt-steps' data-tour='knock' data-wt='knock-steps'>
      {steps.map(({ state, text, code, clock }, at) => (
        <li key={at} data-state={state}>
          <Kicker as='span' className='wt-step-k'>
            Step {at + 1}
          </Kicker>
          <span className='wt-step-t'>
            {state === 'done' ? <Icon name='check' size={14} /> : state === 'stuck' ? <Icon name='info' size={14} /> : <i className='wt-step-dot' aria-hidden='true' />}
            <span>
              <span className='wt-sr'>{SPOKEN[state]}</span>
              {text}
              {code && <span className='wt-step-code'>{code}</span>}
              {clock && <span className='wt-step-clock' aria-hidden='true'> · {formatTime(seconds)}</span>}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export { KnockSteps };
