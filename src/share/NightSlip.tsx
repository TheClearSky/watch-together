import { Children, useLayoutEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { cx, Icon } from '../ui';

/**
 * Something that goes away while the keyboard is in it leaves the keyboard on
 * where the film comes from, instead of nowhere.
 */
function useFocusHandedOn(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const element = ref.current;
    return () => {
      if (!element?.contains(document.activeElement)) return;
      const tab = element.closest('.wt-share');
      queueMicrotask(() => {
        if (tab?.isConnected) tab.querySelector<HTMLElement>('[data-wt="source"] [aria-checked="true"]:not(:disabled), [data-wt="source-copy"]')?.focus({ preventScroll: true });
      });
    };
  }, [ref]);
}

type NightSlipProps = {
  hook: string;
  strong: string;
  text?: string | null;
  /** It went wrong: read out at once. */
  alert?: boolean;
  /** Something is under way. */
  busy?: boolean;
  onDismiss?: () => void;
  /** Away with the player's bar while the film plays. */
  hidden?: boolean;
  children?: ReactNode;
};

/** A few words and what to do about them, on a night slip: over the film's head, or under the card that stands in for it. */
function NightSlip({ hook, strong, text, alert = false, busy = false, onDismiss, hidden = false, children }: NightSlipProps) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusHandedOn(ref);
  return (
    <div ref={ref} className={cx('wt-nslip', hidden && 'wt-nslip--away')} data-wt={hook} role={alert ? 'alert' : 'status'} inert={hidden}>
      <p className='wt-nslip-w'>
        <b>{strong}</b>
        {text && <span> {text}</span>}
      </p>
      {busy && <i className='wt-busy-rule' aria-hidden='true' />}
      {Children.toArray(children).length > 0 && <div className='wt-nslip-acts'>{children}</div>}
      {onDismiss && (
        <button type='button' className='wt-bar-btn wt-nslip-x' aria-label='Dismiss' onClick={onDismiss}>
          <Icon name='close' size={14} />
        </button>
      )}
    </div>
  );
}

export { NightSlip, useFocusHandedOn };
