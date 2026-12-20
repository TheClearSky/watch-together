/**
 * One popover (or menu) open at a time, app-wide: opening the chat closes the title menu, the invite popover, the
 * settings popover… A tiny external store; components read it with `usePopover(id)`.
 *
 * `close(id)` only closes when `id` is the one open, so a late close from a popover that was already replaced
 * never shuts the new one.
 */
import { useCallback, useSyncExternalStore } from 'react';

export interface PopoverStore {
  /** the id of the open popover, or null */
  current: () => string | null;
  isOpen: (id: string) => boolean;
  open: (id: string) => void;
  close: (id?: string) => void;
  toggle: (id: string) => void;
  subscribe: (listener: () => void) => () => void;
}

export function createPopoverStore(): PopoverStore {
  let openId: string | null = null;
  const listeners = new Set<() => void>();
  const set = (next: string | null) => {
    if (next === openId) return;
    openId = next;
    for (const listener of [...listeners]) listener();
  };
  return {
    current: () => openId,
    isOpen: (id) => openId === id,
    open: (id) => set(id),
    close: (id) => {
      if (id === undefined || id === openId) set(null);
    },
    toggle: (id) => set(openId === id ? null : id),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The app's one store. */
export const popovers: PopoverStore = createPopoverStore();

export interface PopoverHandle {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
}

/** Is popover `id` the open one, and the means to open / close / toggle it. */
export function usePopover(id: string, store: PopoverStore = popovers): PopoverHandle {
  const open = useSyncExternalStore(
    store.subscribe,
    () => store.isOpen(id),
    () => false,
  );
  const setOpen = useCallback((next: boolean) => (next ? store.open(id) : store.close(id)), [id, store]);
  const toggle = useCallback(() => store.toggle(id), [id, store]);
  return { open, setOpen, toggle };
}

/** The DOM id a popover renders with (for `aria-controls`). */
export const popoverDomId = (id: string) => `wt-pop-${id.replace(/[^A-Za-z0-9_-]/g, '-')}`;

/** What the button that opens a popover carries. */
export function popoverAnchorProps(id: string, open: boolean, haspopup: 'dialog' | 'menu' = 'dialog') {
  return {
    'aria-haspopup': haspopup,
    'aria-expanded': open,
    'aria-controls': open ? popoverDomId(id) : undefined,
  } as const;
}
