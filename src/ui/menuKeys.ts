/**
 * The Menu's keyboard map (pure), after the WAI-ARIA menu pattern:
 *
 *   ArrowDown / ArrowUp   next / previous item, wrapping, skipping disabled ones
 *   Home / End            first / last item
 *   Enter / Space         activate the focused item
 *   Escape                close, focus back on the button that opened it
 *   Tab / Shift+Tab       close, focus back on the button (the menu lives in a portal, so the browser's own Tab
 *                         order would leave the page)
 *   a letter              the next item starting with it (type-ahead)
 *
 * On the opening button: ArrowDown / Enter / Space open on the first item, ArrowUp on the last.
 */

export interface MenuItemInfo {
  label: string;
  disabled?: boolean;
}

export type MenuKeyResult = { kind: 'focus'; index: number } | { kind: 'activate'; index: number } | { kind: 'close' } | null;

function step(items: readonly MenuItemInfo[], from: number, dir: 1 | -1): number {
  const n = items.length;
  for (let k = 1; k <= n; k += 1) {
    const i = (((from + dir * k) % n) + n) % n;
    if (!items[i].disabled) return i;
  }
  return -1;
}

export function menuKey(key: string, current: number, items: readonly MenuItemInfo[]): MenuKeyResult {
  if (key === 'Escape' || key === 'Tab') return { kind: 'close' };
  const n = items.length;
  if (n === 0) return null;
  const focus = (index: number): MenuKeyResult => (index < 0 ? null : { kind: 'focus', index });
  switch (key) {
    case 'ArrowDown':
      return focus(step(items, current < 0 ? -1 : current, 1));
    case 'ArrowUp':
      return focus(step(items, current < 0 ? n : current, -1));
    case 'Home':
      return focus(step(items, -1, 1));
    case 'End':
      return focus(step(items, n, -1));
    case 'Enter':
    case ' ':
      return current >= 0 && !items[current]?.disabled ? { kind: 'activate', index: current } : null;
    default:
      break;
  }
  if (key.length === 1 && key.trim() !== '') {
    const ch = key.toLocaleLowerCase();
    for (let k = 1; k <= n; k += 1) {
      const i = (((current < 0 ? -1 : current) + k) % n + n) % n;
      if (!items[i].disabled && items[i].label.trim().toLocaleLowerCase().startsWith(ch)) return { kind: 'focus', index: i };
    }
  }
  return null;
}

/** A key on the button that opens the menu: which item to start on, or null (not ours). */
export function menuButtonKey(key: string): 'first' | 'last' | null {
  if (key === 'ArrowDown' || key === 'Enter' || key === ' ') return 'first';
  if (key === 'ArrowUp') return 'last';
  return null;
}
