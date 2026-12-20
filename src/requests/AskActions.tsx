import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { ButtonProps } from '../ui';
import { ASK_WORDS, askSentence } from './kinds';
import type { Ask } from './model';
import { askId } from './model';
import { SettledButton } from './SettledButton';
import type { RequestDesk } from './useRequests';

/** The keyboard was on this answer when its line went away. */
let carried: { id: string; answer: string; withRing: boolean } | null = null;

const hostOf = (line: HTMLElement) => line.closest<HTMLElement>('.wt-sheet, .wt-leaf, .wt-band');

/** The line is gone for good: the keyboard goes to whatever it was printed on. */
function leaveKeyboardOn(host: HTMLElement | null, withRing: boolean) {
  if (host?.matches('.wt-sheet, .wt-leaf')) host.focus({ preventScroll: true });
  else if (withRing) host?.querySelector<HTMLElement>('[data-wt="people"]')?.focus({ preventScroll: true });
}

/**
 * A request moves as the band folds and sheets open (a line in the band, a
 * slip above the strip, the foot of a sheet). The keyboard goes along with it;
 * it is never moved to a request that has just arrived.
 */
function useCarriedFocus(id: string) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    if (carried?.id === id) {
      const same = root.querySelector<HTMLElement>(`[data-answer="${carried.answer}"]`);
      if (same) same.focus({ preventScroll: true });
      else leaveKeyboardOn(hostOf(root), carried.withRing); // put aside: there is no "Not now" any more
      carried = null;
    }
    return () => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !root.contains(active)) return;
      const mine = { id, answer: active.dataset.answer ?? '', withRing: active.matches(':focus-visible') };
      const host = hostOf(root);
      carried = mine;
      queueMicrotask(() => {
        if (carried !== mine) return; // it was printed somewhere else, and has the keyboard again
        carried = null;
        leaveKeyboardOn(host, mine.withRing);
      });
    };
  }, [id]);
  return ref;
}

type AskActionsProps = {
  ask: Ask;
  desk: Pick<RequestDesk, 'answer' | 'later'>;
  /** Changes whenever the buttons may have moved. */
  place: string;
  size: ButtonProps['size'];
  /** Already put aside: no "Not now" any more. */
  aside?: boolean;
  /** The time left, where it is printed among the buttons. */
  clock?: ReactNode;
  /** Printed instead of the plain yes: "Let Meera in". */
  yes?: ReactNode;
  /** Only yes and not now; no is a page away. */
  brief?: boolean;
};

/** Yes, not now, no. Where it cannot wait there is no "not now", and no is a button like yes. */
function AskActions({ ask, desk, place, size, aside = false, clock, yes, brief = false }: AskActionsProps) {
  const ref = useCarriedFocus(askId(ask));
  const words = ASK_WORDS[ask.kind];
  const at = `${askId(ask)} ${place}`;
  return (
    <span ref={ref} className='wt-ask-acts'>
      <SettledButton place={at} variant='ink' size={size} cap data-wt={words.hooks.yes} data-answer='yes' aria-label={ask.kind === 'door' ? `${words.yes} ${ask.name}` : `${words.yes}, ${askSentence(ask)}`} onClick={() => desk.answer(ask, true)}>
        {yes ?? words.yes}
      </SettledButton>
      {words.later !== undefined && !aside && (
        <SettledButton place={at} variant='line' size={size} cap data-wt='not-now' data-answer='later' aria-label={`${words.later}, ${ask.name}`} onClick={() => desk.later(ask)}>
          {words.later}
        </SettledButton>
      )}
      {words.later !== undefined && clock}
      {(words.later === undefined || !brief) && (
        <SettledButton
          place={at}
          {...(words.later === undefined ? { variant: 'line', size, cap: true } : { variant: 'act', className: 'wt-foot-act' })}
          data-wt={words.hooks.no}
          data-answer='no'
          aria-label={words.later === undefined ? `${words.no}, ${askSentence(ask)}` : `${words.no} ${ask.name}`}
          onClick={() => desk.answer(ask, false)}
        >
          {words.no}
        </SettledButton>
      )}
      {words.later === undefined && clock}
    </span>
  );
}

export { AskActions, useCarriedFocus };
