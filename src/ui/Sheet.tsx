/**
 * Sheet : the room's card, a paper sheet 660 px wide from the right over a night veil. A modal
 * dialog: Esc, the veil and the ✕ close it; Tab and Shift+Tab are trapped inside (`focusTrap.ts`); focus moves in
 * on open and goes back to whatever had it when it closes. On a phone (or inside `.wt-phone`) it is full screen.
 *
 * It renders in a portal: into `container` (positioned; the stage root, so it stays inside fullscreen), or by
 * default into document.body, fixed to the viewport. A popover opened from inside the sheet (it portals elsewhere)
 * may hold focus; anything else that takes focus while the sheet is open gives it back.
 * Motion: it slides in 24 px and fades up in 0.3 s (`wt-sheet-in`), never under reduced motion; it closes at once.
 */
import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import { focusablesIn, trapStep } from './focusTrap';
import { Icon } from './icons';
import { Kicker } from './Kicker';
import { Rules } from './Rules';

export type SheetCloseReason = 'escape' | 'veil' | 'close';

export interface SheetProps {
  open: boolean;
  onClose: (reason: SheetCloseReason) => void;
  /** the accessible name (The room's card) */
  label: string;
  /** the printed head (PLUCKY-CEDAR-5059 · THE ROOM'S CARD) with its ✕ */
  heading?: ReactNode;
  /** focus this on open; default the sheet itself (its name is read, then Tab enters) */
  initialFocus?: RefObject<HTMLElement | null>;
  container?: HTMLElement | null;
  width?: number;
  /** false: a docked, non-modal card (no focus capture, no trap; Esc still closes). Default true. */
  modal?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

export function Sheet({ open, onClose, label, heading, initialFocus, container, width, modal = true, className, style, children }: SheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  // focus in on open; back to where it was on close (unmount or open → false)
  useEffect(() => {
    if (!open || !modal) return undefined;
    // remember the opener (not the sheet itself: StrictMode runs this twice)
    const active = document.activeElement;
    if (active instanceof HTMLElement && !sheetRef.current?.contains(active)) returnTo.current = active;
    (initialFocus?.current ?? sheetRef.current)?.focus({ preventScroll: true });
    const guard = (event: FocusEvent) => {
      const t = event.target as HTMLElement | null;
      const sheet = sheetRef.current;
      if (!sheet || !t || sheet.contains(t)) return;
      // something opened from the sheet that lives elsewhere: a popover, a menu, a dialog, a tutorial's bubble
      if (t.closest('[role="menu"], [role="dialog"], dialog')) return;
      sheet.focus({ preventScroll: true });
    };
    document.addEventListener('focusin', guard);
    return () => {
      document.removeEventListener('focusin', guard);
      const to = returnTo.current;
      if (to && to.isConnected) to.focus({ preventScroll: true });
    };
  }, [open, modal, initialFocus]);

  if (!open) return null;
  const host = container ?? (typeof document === 'undefined' ? null : document.body);
  if (!host) return null;

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose('escape');
      return;
    }
    if (event.key !== 'Tab' || !modal) return;
    const sheet = sheetRef.current;
    if (!sheet) return;
    const items = focusablesIn(sheet);
    const next = trapStep(items.length, items.indexOf(document.activeElement as HTMLElement), event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    (next < 0 ? sheet : items[next]).focus();
  };

  return createPortal(
    <div className={cx('wt-sheet-root', container ? 'wt-sheet-root--in' : null)}>
      <div className="wt-veil" aria-hidden="true" onClick={() => onClose('veil')} />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal={modal}
        aria-label={label}
        tabIndex={-1}
        className={cx('wt-paper wt-sheet', className)}
        style={{ ...(width === undefined ? {} : { width }), ...style }}
        onKeyDown={keys}
      >
        <Rules edge="top" y={14} />
        {heading ? (
          <div className="wt-sheet-h">
            <Kicker>{heading}</Kicker>
            <button type="button" className="wt-ib-ink" aria-label="Close" onClick={() => onClose('close')}>
              <Icon name="close" />
            </button>
          </div>
        ) : null}
        {children}
      </div>
    </div>,
    host,
  );
}
