import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { FocusEvent, KeyboardEvent, PointerEvent } from 'react';
import { useMediaQuery } from '../app/useMediaQuery';
import { useKeyboard, useSteadyQuery } from '../chat/keyboard';
import { popovers } from '../ui';
import { BAND_AWAKE_MS, holdsBand, isFolded, UNFOLD_MS } from './foldMachine';

/** What slides over the stage: the room's people and settings, the library, the rest. */
type SheetName = 'room' | 'library' | 'more';

/** Popovers of the band (one at a time with the player's settings, see popoverStore). */
const POPOVER = { title: 'film-menu', invite: 'invite', chat: 'chat', tutorials: 'tutorials', films: 'open-films' } as const;

type StageInput = {
  /** A film tab is on screen; its id, or null on a page. */
  filmKey: string | null;
  /** The band is there at all. */
  band: boolean;
  /** There is somebody to talk to: a phone held upright has the chat under the film. */
  company: boolean;
};

/** Heights in px. A finger's strip and bar are taller; the band has the room already. */
const sizesFor = (coarse: boolean) => ({ strip: coarse ? 44 : 40, band: 112, bar: coarse ? 62 : 56 });

/** The strip throws a shadow on the film's foot: subtitles stand clear of it. */
const STRIP_SHADOW = 16;

/** A phone held upright: tall enough for a film, its bar and some messages. */
const UPRIGHT = '(max-width: 767px) and (max-aspect-ratio: 3/4) and (min-height: 540px)';
/** ... and taller still: the band fits under all that, and stays. */
const TALL = '(min-height: 640px)';

/** Something is in fullscreen. */
function useFullscreen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      document.addEventListener('fullscreenchange', listener);
      return () => document.removeEventListener('fullscreenchange', listener);
    },
    () => document.fullscreenElement !== null,
    () => false,
  );
}

/** The stage's moving parts: the fold, what is open over the film, and who has the keyboard. */
function useStage({ filmKey, band, company }: StageInput) {
  const coarse = useMediaQuery('(pointer: coarse)');
  const chatOnStrip = useMediaQuery('(min-width: 480px)');
  const { typing, keyboard } = useKeyboard('.wt-chat');
  const upright = useSteadyQuery(UPRIGHT, typing);
  const tall = useSteadyQuery(TALL, typing);
  const fullscreen = useFullscreen();
  /** The chat lies under the film, and the player's bar between them: nothing there comes and goes. */
  const chatUnder = upright && !fullscreen && company && band && filmKey !== null;
  const sizes = sizesFor(coarse);

  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [tour, setTour] = useState(false);
  const open = useSyncExternalStore(popovers.subscribe, popovers.current, () => null);

  // The player on screen says when its controls show. Until it has spoken
  // (another film just came on, or a share with no picture yet) they are up.
  const [chrome, setChrome] = useState<{ key: string; visible: boolean } | null>(null);
  const onChrome = useCallback((key: string, visible: boolean) => setChrome({ key, visible }), []);
  const chromeVisible = chrome === null || chrome.key !== filmKey || chrome.visible;

  const [awake, setAwake] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const wake = useCallback((ms = BAND_AWAKE_MS) => {
    setAwake(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAwake(false), ms);
  }, []);
  const rest = useCallback(() => {
    window.clearTimeout(timer.current);
    setAwake(false);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const [focused, setFocused] = useState(false);
  const input = {
    film: band && filmKey !== null,
    chrome: chatUnder ? tall : chromeVisible,
    awake,
    focused,
    popover: sheet !== null ? 'other' : open === null ? 'none' : open === POPOVER.chat ? 'chat' : 'other',
    chatOnStrip,
    tour,
  } as const;
  // What a phone's keyboard leaves of the page is for the film and the chat.
  const folded = isFolded(input) || (input.film && keyboard !== 'down');

  // Opening a sheet closes whatever popover was up; a popover whose button is
  // gone with the band closes too.
  const openSheet = useCallback((name: SheetName) => {
    popovers.close();
    setSheet(name);
  }, []);
  const closeSheet = useCallback(() => setSheet(null), []);
  useEffect(() => () => popovers.close(), [band]);

  // The phone is turned: the chat goes along, from under the film to its popover if it was being written in.
  const wasTyping = useRef(false);
  useEffect(() => {
    if (chatUnder) popovers.close(POPOVER.chat);
    return () => {
      if (chatUnder && wasTyping.current) popovers.open(POPOVER.chat);
    };
  }, [chatUnder]);
  useEffect(() => {
    wasTyping.current = typing;
  }, [typing]);

  // Folding swaps the band for the strip (and back): the keyboard goes along,
  // to the same control in the other one.
  const bandRef = useRef<HTMLElement>(null);
  const stripRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const [from, to] = folded ? [bandRef.current, stripRef.current] : [stripRef.current, bandRef.current];
    const active = document.activeElement;
    if (!from || !to || !active || !from.contains(active)) return;
    const part = active.closest<HTMLElement>('[data-part]')?.dataset.part;
    const same = to.querySelector<HTMLElement>(`[data-part="${part}"]`);
    (same ?? (folded ? null : to.querySelector<HTMLElement>('[data-part="title"]')))?.focus({ preventScroll: true });
  }, [folded]);

  /** For the element that holds the band and the strip. */
  const footProps = {
    onFocus: (event: FocusEvent) => {
      if (event.target.matches(':focus-visible')) setFocused(true);
    },
    onBlur: (event: FocusEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    },
    // Space presses the button the keyboard is on; the player must not take it
    // as "pause". After a mouse click it stays the player's.
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === ' ' && (event.target as Element).matches(':focus-visible')) event.stopPropagation();
    },
    // (Not on the strip: it would unfold under the finger, and the press would
    // land on whatever the band has there.)
    onPointerDown: () => {
      if (!folded) wake();
    },
  };
  /** For what a moving mouse wakes: the film and whatever lies on it, and the band. */
  const wakeProps = {
    onPointerMove: (event: PointerEvent) => {
      if (event.pointerType === 'mouse') wake();
    },
  };

  return {
    sizes,
    folded,
    chatUnder,
    keyboard,
    keepChrome: chatUnder || holdsBand(input),
    /** From the player's foot, which stands on the strip (on its bar, with the chat under the film). */
    subtitleLift: chatUnder ? 0 : folded ? STRIP_SHADOW : sizes.band - sizes.strip + sizes.bar,
    onChrome,
    sheet,
    openSheet,
    closeSheet,
    unfold: () => wake(UNFOLD_MS),
    wake,
    rest,
    setTour,
    bandRef,
    stripRef,
    footProps,
    wakeProps,
  };
}

type StageState = ReturnType<typeof useStage>;

export { POPOVER, useStage };
export type { SheetName, StageState };
