/**
 * Menu (for example a title menu: `Pick another film… · Next in folder · Replace for everyone / Show it as well · Stop
 * showing…`): flat paper with an ink hairline, items in t2, choices marked with the printed diamond, destructive
 * words in red ink. A Popover underneath (one open at a time, Esc / outside close, a portal), with the menu
 * keyboard map of `menuKeys.ts`: arrows, Home, End, type-ahead, Enter / Space; Esc and Tab close it and put focus
 * back on the button. Choosing an item closes it too.
 *
 *   <button ref={b} {...popoverAnchorProps('title', open, 'menu')} onClick={toggle} onKeyDown={menuButtonKeys(…)}>
 *   <Menu id="title" open={open} onClose={() => setOpen(false)} anchor={b} label="Film">
 *     <MenuItem icon="file" onSelect={pick}>Pick another film…</MenuItem>
 *     <MenuSeparator />
 *     <MenuItem checked onSelect={…}>Replace for everyone</MenuItem>
 *     <MenuItem danger icon="stop" onSelect={stop}>Stop showing…</MenuItem>
 *   </Menu>
 *
 * Items are 27 px on a mouse and 44 px on a coarse pointer.
 */
import { createContext, useCallback, useContext, useRef, type ComponentPropsWithRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { cx } from './cx';
import { Icon, type IconName } from './icons';
import { menuButtonKey, menuKey } from './menuKeys';
import { Popover, type PopoverCloseReason } from './Popover';
import type { Align, Side } from './placement';

type CloseFn = (reason: PopoverCloseReason) => void;
const MenuContext = createContext<{ close: CloseFn } | null>(null);

const ITEMS = '[role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"]';
const itemsOf = (root: HTMLElement | null) => (root ? Array.from(root.querySelectorAll<HTMLElement>(ITEMS)) : []);
const infoOf = (el: HTMLElement) => ({ label: el.textContent ?? '', disabled: el.getAttribute('aria-disabled') === 'true' });

export interface MenuProps {
  id: string;
  open: boolean;
  onClose: (reason: PopoverCloseReason) => void;
  anchor: RefObject<HTMLElement | null>;
  label: string;
  side?: Side;
  align?: Align;
  gap?: number;
  container?: HTMLElement | null;
  width?: number;
  /** which item takes focus on open: the first (default), the last (opened with ArrowUp), or the checked one */
  start?: 'first' | 'last' | 'checked';
  className?: string;
  children: ReactNode;
}

export function Menu({ id, open, onClose, anchor, label, side = 'bottom', align = 'start', gap = 6, container, width, start = 'first', className, children }: MenuProps) {
  const popRef = useRef<HTMLDivElement | null>(null);
  const first = useCallback(() => {
    const items = itemsOf(popRef.current).filter((el) => el.getAttribute('aria-disabled') !== 'true');
    if (start === 'last') return items[items.length - 1];
    if (start === 'checked') return items.find((el) => el.getAttribute('aria-checked') === 'true') ?? items[0];
    return items[0];
  }, [start]);
  const close = useCallback<CloseFn>(
    (reason) => {
      anchor.current?.focus({ preventScroll: true });
      onClose(reason);
    },
    [anchor, onClose],
  );
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') return; // the Popover's captured Esc handler closes and restores focus
    const items = itemsOf(popRef.current);
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = menuKey(event.key, at, items.map(infoOf));
    if (!step) return;
    event.preventDefault();
    if (step.kind === 'focus') items[step.index]?.focus();
    else if (step.kind === 'activate') items[step.index]?.click();
    else close('escape');
  };
  return (
    <Popover
      id={id}
      open={open}
      onClose={onClose}
      anchor={anchor}
      side={side}
      align={align}
      gap={gap}
      margin={8}
      container={container}
      label={label}
      role="menu"
      surface="menu"
      tip={false}
      width={width}
      initialFocus={first}
      popRef={popRef}
      onKeyDown={keys}
      className={className}
    >
      <MenuContext.Provider value={{ close }}>{children}</MenuContext.Provider>
    </Popover>
  );
}

export interface MenuItemProps extends Omit<ComponentPropsWithRef<'button'>, 'onSelect'> {
  icon?: IconName;
  /** a choice (menuitemradio); `true` prints the diamond and reads as checked */
  checked?: boolean;
  /** destructive words in red ink */
  danger?: boolean;
  /** return false to keep the menu open */
  onSelect?: () => void | boolean;
}

export function MenuItem({ icon, checked, danger = false, onSelect, disabled, className, children, onClick, ...rest }: MenuItemProps) {
  const menu = useContext(MenuContext);
  const choice = checked !== undefined;
  return (
    <button
      type="button"
      role={choice ? 'menuitemradio' : 'menuitem'}
      aria-checked={choice ? checked : undefined}
      aria-disabled={disabled ? true : undefined}
      tabIndex={-1}
      className={cx('wt-mi', choice && 'wt-mi--opt', checked && 'wt-mi--on', danger && 'wt-mi--red', className)}
      onClick={(event) => {
        onClick?.(event);
        if (disabled || event.defaultPrevented) return;
        if (onSelect?.() !== false) menu?.close('select');
      }}
      {...rest}
    >
      {icon ? <Icon name={icon} size={14} /> : null}
      {children}
    </button>
  );
}

export function MenuSeparator() {
  return <span role="separator" className="wt-mi-hr" />;
}

/**
 * Keys on the button that opens a menu: ArrowDown opens it on the first item, ArrowUp on the last. Enter and Space
 * go through the button's own click (which toggles it, on the first item).
 */
export function menuButtonKeys(open: (start: 'first' | 'last') => void) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const start = menuButtonKey(event.key);
    if (!start) return;
    event.preventDefault();
    open(start);
  };
}
