import { useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { createTutorial } from '@theclearsky/easy-tutorial-builder';
import type { Failure, Mood, Outcome, TutorialController } from '@theclearsky/easy-tutorial-builder';
import { useTutorialView } from '@theclearsky/easy-tutorial-builder/react';
import { parseTutorial } from '@theclearsky/easy-tutorial-builder/schema';
import { Pop } from '../guide/Pop';
import { Button, Icon, Kicker } from '../ui';
import type { TutorialId } from './catalog';
import { any, isShown, rectOf, rectsOnPage, revealPlayerControls, shown } from './dom';
import type { Rect } from './dom';
import { isPlainTarget, observeApp, plainTargets, tutorialKit } from './kit';
import { inline, plainText } from './markup';
import { tutorialProgress } from './progress';
import { SCRIPTS } from './scripts';

/**
 * A running tutorial: the library's controller (steps, spotlight, target
 * tracking) + Pop and the bubble. Loaded lazily — this module, the kit, the
 * scripts and Pop are not in the app's main chunk.
 *
 * Where it renders: normally over the page (document.body). A modal
 * `<dialog>` (the folder library asks in one) and a fullscreen player sit in
 * the browser's top layer, above everything else and making the rest inert — so Pop moves
 * INTO them while they are open, and draws its own ring there (the
 * library's spotlight stays below the top layer).
 *
 * The keyboard: Esc asks whether to stop, and a second Esc goes on; F6 goes
 * from the bubble to what it points at, and back. (The room's card keeps the
 * Tab key to itself while it is open, so Tab alone would not get there.)
 */

type TutorialOverlayProps = {
  tutorialId: TutorialId;
  /** The tutorial ended (completed / skipped / aborted), or could not run. */
  onFinish(outcome: Outcome | 'error'): void;
};

/** The gold of the app's own accents (the spotlight is drawn by the library, which takes a colour only). */
const RING = '#e3c46f';

/** The top-layer element Pop must live in, if any. */
function topLayerHost(): HTMLElement {
  const fullscreen = document.fullscreenElement;
  if (fullscreen instanceof HTMLElement && !(fullscreen instanceof HTMLMediaElement)) return fullscreen;
  const modal = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter((dialog) => {
    try {
      return dialog.matches(':modal');
    } catch {
      return false;
    }
  });
  return modal[modal.length - 1] ?? document.body;
}

function useTopLayerHost(active: boolean): HTMLElement {
  const [host, setHost] = useState<HTMLElement>(() => topLayerHost());
  useEffect(() => {
    if (!active) return;
    const update = () => setHost((current) => {
      const next = topLayerHost();
      return next === current ? current : next;
    });
    const timer = window.setInterval(update, 200);
    document.addEventListener('fullscreenchange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('fullscreenchange', update);
    };
  }, [active]);
  return host;
}

const inGuide = (node: Element | null) => node?.closest('[data-pop-guide]') != null;

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

function focusOn(element: HTMLElement | null): boolean {
  const to = element?.matches(FOCUSABLE) ? element : element?.querySelector<HTMLElement>(FOCUSABLE);
  to?.focus({ preventScroll: true });
  return to != null;
}

/** Whether the last thing the visitor used was the keyboard. */
function useKeyboardInUse(): { ref: RefObject<boolean>; on: boolean } {
  const ref = useRef(false);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const set = (value: boolean) => () => {
      ref.current = value;
      setOn(value);
    };
    const [keys, pointer] = [set(true), set(false)];
    document.addEventListener('keydown', keys, true);
    document.addEventListener('pointerdown', pointer, true);
    return () => {
      document.removeEventListener('keydown', keys, true);
      document.removeEventListener('pointerdown', pointer, true);
    };
  }, []);
  return { ref, on };
}

type Around = { controls: readonly Rect[]; words: readonly Rect[] };

/** What else is on the page, looked up a few times a second while Pop is there. */
function useAround(active: boolean): Around {
  const [around, setAround] = useState<Around>({ controls: [], words: [] });
  useEffect(() => {
    if (!active) return;
    const look = () => {
      const next = { controls: rectsOnPage('pressable'), words: rectsOnPage('printed') };
      setAround((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    };
    look();
    const timer = window.setInterval(look, 300);
    return () => window.clearInterval(timer);
  }, [active]);
  return around;
}

/** Some of it is outside the window, or scrolled out of the page or card it stands on. */
function isCut(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect();
  let [top, bottom] = [0, window.innerHeight];
  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    if (!/auto|scroll/.test(getComputedStyle(parent).overflowY)) continue;
    const frame = parent.getBoundingClientRect();
    top = Math.max(top, frame.top);
    bottom = Math.min(bottom, frame.bottom);
  }
  return rect.top < top - 1 || rect.bottom > bottom + 1;
}

/** The element a step points at, now. */
function targetElement(name: string | null): HTMLElement | null {
  return isPlainTarget(name) ? plainTargets[name]() : null;
}

export default function TutorialOverlay({ tutorialId, onFinish }: TutorialOverlayProps) {
  const [controller, setController] = useState<TutorialController | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const primaryRef = useRef<HTMLButtonElement>(null);
  const speechId = useId();
  const keyboard = useKeyboardInUse();

  useEffect(() => {
    // The same validation a script from outside the app would get.
    const parsed = parseTutorial(tutorialKit, SCRIPTS[tutorialId]);
    if (!parsed.ok) {
      console.error('[tutorials] invalid script', tutorialId, parsed.issues);
      onFinishRef.current('error');
      return;
    }
    const stopObserving = observeApp(tutorialKit);
    const next = createTutorial({
      kit: tutorialKit,
      tutorial: parsed.tutorial,
      progress: tutorialProgress,
      spotlight: { ringColor: RING, dimColor: 'rgba(0, 0, 0, 0.5)', zIndex: 10000 },
      targetWaitMs: 4000,
    });
    next.on('failure', (reported) => {
      console.warn('[tutorials]', reported);
      setFailure(reported);
    });
    next.on('finish', (outcome) => {
      // The bubble goes, and the keyboard with it: back to where tutorials are found.
      const active = document.activeElement;
      if (keyboard.ref.current && (active === document.body || inGuide(active))) focusOn(shown('help') ?? shown('more'));
      onFinishRef.current(outcome);
    });
    setController(next);
    next.start();
    return () => {
      next.destroy();
      stopObserving();
    };
  }, [tutorialId, keyboard.ref]);

  const view = useTutorialView(controller);
  const running = view?.status === 'running' && controller !== null && view.step !== null;
  const host = useTopLayerHost(running);
  const around = useAround(running);
  const stepId = view?.step?.id ?? null;
  const stepType = view?.step?.type ?? null;
  const targetName = view?.step?.type === 'point' ? view.step.target.name : null;
  const canNext = view?.canNext ?? false;
  const found = view !== null && view.target !== null;

  useEffect(() => setConfirmSkip(false), [stepId]);

  // Talking: the keyboard goes to the main button (Enter goes on). Pointing:
  // it stays where the visitor is working, unless it was on a button of the
  // bubble that is gone now.
  useEffect(() => {
    if (stepType === 'say' || stepType === 'end' || stepType === 'choice') primaryRef.current?.focus({ preventScroll: true });
    else if (stepType === 'point' && keyboard.ref.current && document.activeElement === document.body) {
      if (!canNext || !primaryRef.current) focusOn(targetElement(targetName));
      else primaryRef.current.focus({ preventScroll: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for every step
  }, [stepId, stepType]);

  // What a step points at may lie further down its page.
  useEffect(() => {
    const element = found ? targetElement(targetName) : null;
    if (!element || !isCut(element)) return;
    // To the middle, or to the foot of the page if that leaves Pop no room beside it on a small screen.
    const beside = (window.innerHeight - element.offsetHeight) / 2;
    const pop = document.querySelector<HTMLElement>('[data-pop-guide]')?.offsetHeight ?? 0;
    element.scrollIntoView({ block: element.offsetHeight > window.innerHeight / 2 ? 'start' : beside < pop + 48 ? 'end' : 'center' });
  }, [stepId, targetName, found]);

  // The player hides its controls while playing; keep them up while a step
  // points at one of them (presentational only).
  const inBar = targetName?.startsWith('player.') || targetName?.startsWith('share.');
  useEffect(() => {
    if (!inBar) return;
    revealPlayerControls();
    const timer = window.setInterval(revealPlayerControls, 1500);
    return () => window.clearInterval(timer);
  }, [inBar]);

  // Keys, wherever the keyboard is. (What lies over the page takes its own Esc first.)
  useEffect(() => {
    if (!running) return;
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        setConfirmSkip((asking) => !asking);
      } else if (event.key === 'F6') {
        event.preventDefault();
        const bubble = document.querySelector<HTMLElement>('[data-pop-guide] [role="dialog"]');
        if (!inGuide(document.activeElement)) (primaryRef.current ?? bubble?.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
        else if (!focusOn(targetElement(targetName))) focusOn(shown('help') ?? shown('more'));
      }
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [running, targetName]);

  // A file dropped on the dimmer, or on Pop, was meant for the page under it.
  useEffect(() => {
    if (!running) return;
    const kinds = ['dragenter', 'dragover', 'dragleave', 'drop'] as const;
    const pass = (event: DragEvent) => {
      const page = any('stage');
      if (!page || !(event.target instanceof Element) || !event.target.closest('[data-easy-tutorial], [data-pop-guide]')) return;
      event.preventDefault();
      event.stopPropagation();
      const { clientX, clientY, dataTransfer } = event;
      page.dispatchEvent(new DragEvent(event.type, { bubbles: true, cancelable: true, clientX, clientY, dataTransfer }));
    };
    for (const kind of kinds) document.addEventListener(kind, pass, true);
    return () => {
      for (const kind of kinds) document.removeEventListener(kind, pass, true);
    };
  }, [running]);

  // A step may end between pressing a button of the bubble and letting go of
  // it (a press outside a menu closes the menu): that press was not for the
  // step that came after.
  const pressedIn = useRef<string | null>(null);
  const onPress = (act: () => void) => (event: MouseEvent) => {
    const meant = event.detail === 0 || pressedIn.current === null || pressedIn.current === stepId;
    pressedIn.current = null;
    if (meant) act();
  };

  // Said once it is there to be heard: a region that appears with its words in it is not read out.
  const [spoken, setSpoken] = useState('');
  const speaking = view ? (view.hint ?? view.lines) : [];
  const lost = failure?.reason === 'target_not_found' && failure.stepId === stepId && (view?.waitingForTarget ?? false);
  const speech = plainText(speaking) + (lost ? ' It is not on the screen right now.' : '');
  useEffect(() => {
    const timer = window.setTimeout(() => setSpoken(speech), 60);
    return () => window.clearTimeout(timer);
  }, [speech]);

  if (!running || !view || !view.step || !controller) return null;

  let mood: Mood = speaking[0]?.mood ?? (view.step.type === 'point' ? 'pointing' : 'neutral');
  if (view.hint) mood = view.hint[0]?.mood ?? 'thinking';
  if (lost) mood = 'thinking';
  if (confirmSkip) mood = 'concerned';
  const opens = view.step.type === 'point' && (view.step.assist?.name.startsWith('open') ?? false);

  // A dialog over everything: what the step points at may lie under it.
  const modal = host !== document.body;
  const within = !modal || (host.contains(targetElement(targetName)) && view.target !== null);
  const target = within ? view.target : null;
  const needed = modal && !within ? [...host.children].filter((child) => isShown(child) && !child.matches('[data-pop-guide]')).map(rectOf) : view.allow;

  const bubble = (
    <div
      className='contents'
      data-step={view.step.id}
      onPointerDownCapture={() => {
        pressedIn.current = stepId;
      }}
      onKeyDown={(event) => {
        // Keys pressed in the bubble are for the bubble, not for the player's
        // shortcuts underneath. (Esc and F6 are taken above.)
        if (event.key === 'Escape' || event.key === 'F6') return;
        event.stopPropagation();
        event.nativeEvent.stopPropagation();
      }}
    >
      <div className='wt-guide-h'>
        <Kicker tone='dark'>
          {view.tutorial.title}
        </Kicker>
        <Kicker tone='dark' as='span'>
          {Math.max(1, view.stepIndex + 1)}/{view.stepCount}
        </Kicker>
        <button type='button' className='wt-guide-x' aria-label='Stop the tutorial' title='Stop the tutorial (Esc)' onClick={onPress(() => setConfirmSkip(true))}>
          <Icon name='close' size={14} />
        </button>
      </div>
      <div aria-live='polite' aria-atomic='true' className='wt-sr'>
        {spoken}
      </div>
      <div id={speechId} className='wt-guide-say'>
        {view.lines.map((line, index) => (
          <p key={index}>{inline(line.say)}</p>
        ))}
      </div>
      {view.hint && (
        <div className='wt-guide-say wt-guide-hint'>
          {view.hint.map((line, index) => (
            <p key={index}>{inline(line.say)}</p>
          ))}
        </div>
      )}
      {lost && <p className='wt-guide-soft'>It is not on the screen right now.</p>}
      {keyboard.on && targetName !== null && !confirmSkip && (
        <p className='wt-guide-soft'>{inline('[[F6]] goes from here to the page, and back.')}</p>
      )}
      {confirmSkip ? (
        <div className='wt-guide-acts'>
          <span>Stop this tutorial?</span>
          <Button variant='act-dark' onClick={onPress(() => setConfirmSkip(false))}>
            Keep going
          </Button>
          <Button variant='gold' size='sm' autoFocus onClick={onPress(() => controller.skip())}>
            Stop
          </Button>
        </div>
      ) : (
        <div className='wt-guide-acts'>
          {view.waitingForAction && !view.canNext && !view.waitingForTarget && <span className='wt-guide-soft'>Your turn</span>}
          {view.canPrev && (
            <Button variant='act-dark' onClick={onPress(() => controller.prev())}>
              Back
            </Button>
          )}
          {view.assist && (view.waitingForTarget || view.hint !== null || opens) && (
            <Button variant='act-dark' onClick={onPress(() => void controller.runAssist())}>
              {view.assist.label ?? 'Show me'}
            </Button>
          )}
          {lost && !view.canNext && (
            <Button variant='act-dark' onClick={onPress(() => controller.next())}>
              Skip this step
            </Button>
          )}
          {view.options.map((option, index) => (
            <Button
              key={option.label}
              ref={index === 0 ? primaryRef : undefined}
              variant={index === 0 ? 'gold' : 'act-dark'}
              size={index === 0 ? 'sm' : 'md'}
              onClick={onPress(() => controller.choose(view.options.indexOf(option)))}
            >
              {option.label}
            </Button>
          )).reverse()}
          {view.canNext && (
            <Button ref={primaryRef} variant='gold' size='sm' onClick={onPress(() => controller.next())}>
              {view.step.type === 'end' ? 'Done' : 'Next'}
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return createPortal(
    <>
      {modal && target && (
        <div aria-hidden='true' className='wt-guide-ring' style={{ left: target.x - 6, top: target.y - 6, width: target.width + 12, height: target.height + 12 }} />
      )}
      <Pop
        mood={mood}
        speechKey={`${view.step.id}:${view.hint ? 'hint' : ''}:${view.nudges}`}
        speechLength={speech.length}
        target={target}
        placement={view.placement}
        needed={needed}
        {...around}
        label={`Tutorial: ${view.tutorial.title}`}
        describedBy={speechId}
      >
        {bubble}
      </Pop>
    </>,
    host,
  );
}
