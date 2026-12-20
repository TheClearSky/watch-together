/**
 * Tabs on paper: Barlow 700 at t2; the active one is ink with a crimson swash under it (crimson is never text).
 * Layouts: `band` (the band, 20 px apart), `strip` (the folded strip, 18 px), `sheet` (the room's card: a printed
 * thick-thin rule under the row, 22 px) or plain (26 px).
 *
 * Two jobs, one look:
 *   mode `nav`     (default) buttons in a <nav>: the band's INVITE / PEOPLE / CHAT open popovers and sheets;
 *                  pass `aria-expanded` / `aria-haspopup` on the Tab as the job needs.
 *   mode `tablist` real tabs (role=tablist / tab, aria-selected, one tab stop, arrows / Home / End move focus;
 *                  Enter or Space activates).
 * The words are printed as written (the band in capitals, the sheet in sentence case), as the design does.
 */
import { createContext, useContext, type ComponentPropsWithRef, type HTMLAttributes, type KeyboardEvent } from 'react';
import { cx } from './cx';

type TabsMode = 'nav' | 'tablist';
const ModeContext = createContext<TabsMode>('nav');

export interface TabsProps extends HTMLAttributes<HTMLElement> {
  /** The accessible name of the row ("Room", "The room's card"). */
  label: string;
  mode?: TabsMode;
  layout?: 'plain' | 'band' | 'strip' | 'sheet';
}

export function Tabs({ label, mode = 'nav', layout = 'plain', className, children, onKeyDown, ...rest }: TabsProps) {
  const cls = cx('wt-tabs', layout !== 'plain' && `wt-tabs--${layout}`, className);
  const keys = (event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event);
    if (mode !== 'tablist' || event.defaultPrevented) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not([disabled])'));
    const at = tabs.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const next =
      event.key === 'ArrowRight' ? (at + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (at - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
      : -1;
    if (next < 0) return;
    event.preventDefault();
    tabs[next].focus();
  };
  return (
    <ModeContext.Provider value={mode}>
      {mode === 'tablist' ? (
        <div role="tablist" aria-label={label} className={cls} onKeyDown={keys} {...rest}>
          {children}
        </div>
      ) : (
        <nav aria-label={label} className={cls} onKeyDown={onKeyDown} {...rest}>
          {children}
        </nav>
      )}
    </ModeContext.Provider>
  );
}

export interface TabProps extends ComponentPropsWithRef<'button'> {
  /** The active tab (the swash). In a tablist this is aria-selected. */
  on?: boolean;
  /** A count printed on an ink chip (knocks on PEOPLE, unread on CHAT); 0 or undefined prints nothing. */
  count?: number;
  /** The circled `?` (help); give it an aria-label. */
  help?: boolean;
}

export function Tab({ on = false, count, help = false, className, children, type = 'button', ...rest }: TabProps) {
  const mode = useContext(ModeContext);
  const tab = mode === 'tablist';
  return (
    <button
      type={type}
      className={cx('wt-tab', on && 'wt-tab--on', help && 'wt-tab--q', className)}
      {...(tab ? { role: 'tab', 'aria-selected': on, tabIndex: on ? 0 : -1 } : {})}
      {...(help && !rest['aria-label'] ? { 'aria-label': 'Help and tutorials' } : {})}
      {...rest}
    >
      {help ? '?' : children}
      {count ? <span className="wt-count">{count}</span> : null}
    </button>
  );
}
