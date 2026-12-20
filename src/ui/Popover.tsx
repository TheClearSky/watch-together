/**
 * Popover : paper set down beside what opened it, with a tip pointing at it. Esc and a
 * press outside close it; only one is open at a time (`popoverStore.ts`: the caller passes `open` from
 * `usePopover(id)`). It stands `gap` px off an EDGE (the strip / the band) and points at the ANCHOR (the tab).
 *
 * It renders in a portal: into `container` (the stage root, so it stays inside fullscreen, B13), positioned
 * absolutely within it; or, by default, into document.body, fixed to the viewport. Placement is re-measured on
 * resize and scroll.
 *
 * Focus: on open it moves into the popover (`initialFocus`, else the popover itself, so its label is read); Esc or
 * the close button put it back on the anchor. Clicking outside leaves focus where the click put it.
 * Motion: it sets down in 0.25 s (`wt-pop`), never under reduced motion; it closes at once.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import { Icon } from './icons';
import { Kicker } from './Kicker';
import { placePopover, type Align, type Placement, type Rect, type Side } from './placement';
import { popoverDomId } from './popoverStore';
import { Rules } from './Rules';

export type PopoverCloseReason = 'escape' | 'outside' | 'close' | 'select';

export interface PopoverProps {
  /** the store id (also gives the DOM id, see `popoverAnchorProps`) */
  id: string;
  open: boolean;
  onClose: (reason: PopoverCloseReason) => void;
  /** what the tip points at, and where focus returns */
  anchor: RefObject<HTMLElement | null>;
  /** what it stands off (default: the anchor) */
  edge?: RefObject<HTMLElement | null>;
  side?: Side;
  align?: Align;
  gap?: number;
  margin?: number;
  /** render inside this element (positioned), e.g. the stage root; default document.body */
  container?: HTMLElement | null;
  /** the accessible name */
  label: string;
  /** a printed head: the kicker and a close button (`CHAT · NOT SAVED ANYWHERE  ✕`) */
  heading?: ReactNode;
  role?: 'dialog' | 'menu';
  /** `pop` (paper slip with an inset rule) or `menu` (flat paper, the title menu) */
  surface?: 'pop' | 'menu';
  tip?: boolean;
  width?: number;
  height?: number;
  /** focus this on open (a ref, or a function read once the popover is placed); default the popover itself */
  initialFocus?: RefObject<HTMLElement | null> | (() => HTMLElement | null | undefined);
  className?: string;
  style?: CSSProperties;
  onKeyDown?: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
  /** the popover's own element, for callers that need it (Menu) */
  popRef?: RefObject<HTMLDivElement | null>;
  children?: ReactNode;
}

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

export function Popover({
  id,
  open,
  onClose,
  anchor,
  edge,
  side = 'top',
  align = 'center',
  gap = 16,
  margin = 16,
  container,
  label,
  heading,
  role = 'dialog',
  surface = 'pop',
  tip = true,
  width,
  height,
  initialFocus,
  className,
  style,
  onKeyDown,
  popRef,
  children,
}: PopoverProps) {
  const ownRef = useRef<HTMLDivElement | null>(null);
  const [place, setPlace] = useState<Placement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const setEl = useCallback(
    (el: HTMLDivElement | null) => {
      ownRef.current = el;
      if (popRef) popRef.current = el;
    },
    [popRef],
  );

  const host = container ?? (typeof document === 'undefined' ? null : document.body);
  const fixed = !container;

  const measure = useCallback(() => {
    const pop = ownRef.current;
    const a = anchor.current;
    if (!pop || !a || !host) return;
    const hostRect = fixed ? { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight } : rectOf(host);
    const next = placePopover({
      anchor: rectOf(a),
      edge: edge?.current ? rectOf(edge.current) : undefined,
      size: { width: pop.offsetWidth, height: pop.offsetHeight },
      bounds: hostRect,
      side,
      align,
      gap,
      margin,
    });
    // inside a container, absolute coordinates are relative to it (and its scroll)
    const placed = fixed ? next : { ...next, left: next.left - hostRect.left + host.scrollLeft, top: next.top - hostRect.top + host.scrollTop };
    setPlace((prev) => (prev && prev.left === placed.left && prev.top === placed.top && prev.side === placed.side && prev.tipLeft === placed.tipLeft ? prev : placed));
  }, [anchor, edge, host, fixed, side, align, gap, margin]);

  useLayoutEffect(() => {
    if (!open) {
      setPlace(null);
      return undefined;
    }
    measure();
    let frame = 0;
    const again = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', again);
    window.addEventListener('scroll', again, true);
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(again);
    if (watch && ownRef.current) watch.observe(ownRef.current);
    if (watch && anchor.current) watch.observe(anchor.current);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', again);
      window.removeEventListener('scroll', again, true);
      watch?.disconnect();
    };
  }, [open, measure, anchor]);

  // focus in, once per opening, after it is placed (a hidden element cannot take focus)
  const focused = useRef(false);
  const placed = place !== null;
  useEffect(() => {
    if (!open) {
      focused.current = false;
      return;
    }
    if (!placed || focused.current) return;
    focused.current = true;
    const wanted = typeof initialFocus === 'function' ? initialFocus() : initialFocus?.current;
    (wanted ?? ownRef.current)?.focus({ preventScroll: true });
  }, [open, placed, initialFocus]);

  // Esc (captured first, so a sheet underneath does not also close) and presses outside
  useEffect(() => {
    if (!open) return undefined;
    const back = () => {
      const pop = ownRef.current;
      if (pop && pop.contains(document.activeElement)) anchor.current?.focus({ preventScroll: true });
    };
    const keys = (event: KeyboardEvent) => {
      // (While an input method composes, Esc is its own.)
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      back();
      onCloseRef.current('escape');
    };
    const press = (event: PointerEvent) => {
      const t = event.target as Node | null;
      if (!t) return;
      if (ownRef.current?.contains(t) || anchor.current?.contains(t)) return;
      onCloseRef.current('outside');
    };
    document.addEventListener('keydown', keys, true);
    document.addEventListener('pointerdown', press, true);
    return () => {
      document.removeEventListener('keydown', keys, true);
      document.removeEventListener('pointerdown', press, true);
    };
  }, [open, anchor]);

  if (!open || !host) return null;

  const close = () => {
    anchor.current?.focus({ preventScroll: true });
    onClose('close');
  };
  const pos: CSSProperties = place
    ? { position: fixed ? 'fixed' : 'absolute', left: place.left, top: place.top }
    : { position: fixed ? 'fixed' : 'absolute', left: 0, top: 0, visibility: 'hidden' };
  const facing = place?.side ?? side;
  return createPortal(
    <div
      ref={setEl}
      id={popoverDomId(id)}
      role={role}
      aria-label={label}
      tabIndex={-1}
      className={cx(surface === 'menu' ? 'wt-menu' : 'wt-paper wt-paper--slip wt-pop', 'wt-pop-in', className)}
      style={{ ...pos, ...(width === undefined ? {} : { width }), ...(height === undefined ? {} : { height }), ...style }}
      data-side={facing}
      onKeyDown={onKeyDown}
    >
      {surface === 'pop' ? <Rules edge="top" x={12} y={8} /> : null}
      {heading ? (
        <div className="wt-pop-h">
          <Kicker as="span">{heading}</Kicker>
          <button type="button" className="wt-ib-ink" aria-label={`Close ${label.toLowerCase()}`} onClick={close}>
            <Icon name="close" size={14} />
          </button>
        </div>
      ) : null}
      {children}
      {tip ? <i className={cx('wt-pop-tip', facing === 'top' ? 'wt-pop-tip--down' : 'wt-pop-tip--up')} style={{ left: (place?.tipLeft ?? 0) - 7 }} aria-hidden="true" /> : null}
    </div>,
    host,
  );
}
