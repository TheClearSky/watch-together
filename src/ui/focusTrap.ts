/**
 * The Sheet's focus trap. `trapStep` is the pure rule; `focusablesIn` reads the DOM.
 *
 * Tab on the last focusable goes to the first, Shift+Tab on the first goes to the last; from the dialog itself (or
 * from outside it) Tab enters at the first, Shift+Tab at the last. With nothing focusable inside, focus stays on the
 * dialog. Anywhere else the browser moves focus as usual (null).
 */

/** The index to focus, -1 for "keep focus on the dialog itself", or null to let the browser move it. */
export function trapStep(count: number, active: number, shift: boolean): number | null {
  if (count <= 0) return -1;
  if (active < 0 || active >= count) return shift ? count - 1 : 0;
  if (!shift && active === count - 1) return 0;
  if (shift && active === 0) return count - 1;
  return null;
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]',
].join(',');

/** Tabbable elements inside `root`, in DOM order (tabindex -1, hidden and inert ones left out). */
export function focusablesIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.tabIndex < 0) return false;
    if (el.closest('[inert],[hidden],[aria-hidden="true"]')) return false;
    return el.getClientRects().length > 0;
  });
}
