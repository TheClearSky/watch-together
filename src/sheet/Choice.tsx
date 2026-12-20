import type { KeyboardEvent } from 'react';
import { Kicker } from '../ui';

type ChoiceProps<T extends string> = {
  label: string;
  options: readonly { value: T; label: string; hook?: string }[];
  value: T;
  onPick(value: T): void;
};

/**
 * One line of words to choose from, the chosen one printed in ink. The arrows
 * only walk along it and Space or Enter picks: what is picked counts for the
 * whole room at once, so nothing is picked in passing.
 */
function Choice<T extends string>({ label, options, value, onPick }: ChoiceProps<T>) {
  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')];
    all[(all.indexOf(event.target as HTMLElement) + step + all.length) % all.length].focus();
  };
  return (
    <div className='wt-pc' role='radiogroup' aria-label={label} onKeyDown={walk}>
      <Kicker as='span' className='wt-pc-k' aria-hidden='true'>
        {label}
      </Kicker>
      <span className='wt-pc-row'>
        {options.map((option, index) => (
          <span key={option.value} className='wt-pc-cell'>
            {index > 0 && (
              <span className='wt-pc-d' aria-hidden='true'>
                ·
              </span>
            )}
            <button
              type='button'
              role='radio'
              aria-checked={option.value === value}
              tabIndex={option.value === value ? 0 : -1}
              data-wt={option.hook}
              className='wt-pc-o'
              onClick={() => option.value !== value && onPick(option.value)}
            >
              {option.label}
            </button>
          </span>
        ))}
      </span>
    </div>
  );
}

export { Choice };
