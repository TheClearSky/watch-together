/**
 * HoldSeal : a wax seal you press and HOLD to confirm something that cannot be undone
 * (make Asha the owner, remove Asha). The crimson ring closes around the seal while it is held (0.6 s); let go
 * early and nothing happens. The rules live in `holdMachine.ts`:
 *
 *   mouse / touch      press and hold until the ring closes
 *   keyboard           hold Enter or Space; or press once
 *   press once / tap   the plain path: `onFallback` (the app's confirm dialog) when given, else a two-step confirm
 *   screen readers     an activation is a "press once"
 *   reduced motion     no hold at all: press once to arm ("Press again to confirm"), press again to confirm
 *
 * The button's name is the label; the hint and the instructions describe it; a polite status says when it is armed.
 * The whole seal + words is the target (44 px tall at least on a coarse pointer).
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from './cx';
import { createHoldMachine, HOLD_DEFAULTS, IDLE, type HoldEffect, type HoldMachine, type HoldState } from './holdMachine';
import { Icon, type IconName } from './icons';
import { useReducedMotion } from './motion';

/** The wax blob : a 14-lobed circle, as the design draws it (52 × 52). */
export const WAX_PATH = (() => {
  const points: string[] = [];
  for (let i = 0; i <= 120; i += 1) {
    const t = (i / 120) * Math.PI * 2;
    const r = 24 + 1.5 * Math.sin(14 * t) + 0.6 * Math.sin(3 * t + 1);
    points.push(`${(26 + r * Math.cos(t)).toFixed(2)} ${(26 + r * Math.sin(t)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
})();

export interface HoldSealProps {
  /** what it does, as a sentence: "Hold to make Asha the owner" (the button's name) */
  label: string;
  /** what follows, in a kicker under it: "You keep your seat; Asha decides who comes in" */
  hint?: string;
  /** the letter pressed into the wax … */
  letter?: string;
  /** … or an icon (the remove seal) */
  icon?: IconName;
  /** the seal's size in px (52; the small seal is 36) */
  size?: number;
  onConfirm: () => void;
  /** the plain path for a single press (the app's confirm dialog); without it a single press arms a two-step */
  onFallback?: () => void;
  holdMs?: number;
  disabled?: boolean;
  /** a static ring, 0..1 (docs and the gallery's mid-hold frame) */
  ring?: number;
  /** printed while armed */
  armedHint?: string;
  className?: string;
}

const isKey = (key: string) => key === 'Enter' || key === ' ';

export function HoldSeal({
  label,
  hint,
  letter,
  icon,
  size = 52,
  onConfirm,
  onFallback,
  holdMs = HOLD_DEFAULTS.holdMs,
  disabled = false,
  ring = 0,
  armedHint = 'Press again to confirm',
  className,
}: HoldSealProps) {
  const reduced = useReducedMotion();
  const ids = useId();
  const [state, setState] = useState<HoldState>(IDLE);
  const [status, setStatus] = useState('');
  const latest = useRef({ onConfirm, onFallback, armedHint });
  latest.current = { onConfirm, onFallback, armedHint };
  const machine = useRef<HoldMachine | null>(null);
  if (machine.current === null) {
    machine.current = createHoldMachine(
      { holdMs, twoStep: reduced, fallback: onFallback !== undefined },
      {
        onChange: setState,
        onConfirm: () => latest.current.onConfirm(),
        onFallback: () => latest.current.onFallback?.(),
        onEffect: (effect: Exclude<HoldEffect, null>) =>
          setStatus(effect === 'arm' ? `${latest.current.armedHint}.` : effect === 'confirm' ? 'Done.' : effect === 'cancel' ? 'Let go too soon. Hold until the ring closes.' : ''),
      },
    );
  }
  const hasFallback = onFallback !== undefined;
  useEffect(() => {
    machine.current?.configure({ holdMs, twoStep: reduced, fallback: hasFallback });
  }, [holdMs, reduced, hasFallback]);
  useEffect(() => () => machine.current?.dispose(), []);

  const send = (event: Parameters<HoldMachine['send']>[0]) => {
    if (!disabled) machine.current?.send(event);
  };
  const holding = state.kind === 'holding' && !reduced && state.armedSince === undefined;
  const full = state.kind === 'armed' || state.kind === 'done' || (state.kind === 'holding' && state.armedSince !== undefined);
  const shown = holding || full || ring > 0;
  const ringStyle = {
    '--wt-seal-size': `${size}px`,
    '--wt-ring': full ? 100 : Math.round(Math.min(1, Math.max(0, ring)) * 100),
    '--wt-hold-ms': `${holdMs}ms`,
  } as CSSProperties;

  const how = reduced
    ? 'Press twice to confirm.'
    : onFallback
      ? 'Press and hold until the ring closes, or press once for a confirm dialog.'
      : 'Press and hold until the ring closes, or press twice.';

  return (
    <>
      <button
        type="button"
        className={cx('wt-seal', holding && 'wt-seal--holding', state.kind === 'armed' && 'wt-seal--armed', state.kind === 'done' && 'wt-seal--done', shown && 'wt-seal--ring', className)}
        style={ringStyle}
        aria-labelledby={`${ids}-l`}
        aria-describedby={`${ids}-h ${ids}-i`}
        aria-disabled={disabled || undefined}
        data-state={state.kind}
        onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
          if (event.button !== 0) return;
          send({ type: 'press', via: 'pointer', at: Date.now() });
        }}
        onPointerUp={() => send({ type: 'release', at: Date.now() })}
        onPointerLeave={() => send({ type: 'cancel' })}
        onPointerCancel={() => send({ type: 'cancel' })}
        onContextMenu={(event) => {
          if (state.kind === 'holding') event.preventDefault(); // a long touch is a hold, not a context menu
        }}
        onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
          if (!isKey(event.key)) return;
          event.preventDefault(); // no native click: the machine decides
          if (!event.repeat) send({ type: 'press', via: 'key', at: Date.now() });
        }}
        onKeyUp={(event: KeyboardEvent<HTMLButtonElement>) => {
          if (!isKey(event.key)) return;
          event.preventDefault();
          send({ type: 'release', at: Date.now() });
        }}
        onClick={(event) => {
          // a pointer's click (detail >= 1) was already decided on release; detail 0 = a screen reader or a script
          if (event.detail === 0) send({ type: 'click', at: Date.now() });
        }}
        onBlur={() => send({ type: 'blur' })}
      >
        <span className="wt-wax" aria-hidden="true">
          <svg className="wt-wax-b" viewBox="0 0 52 52">
            <path d={WAX_PATH} />
          </svg>
          {icon ? <Icon name={icon} size={14} className="wt-wax-i" /> : <span className="wt-wax-l">{letter}</span>}
          <svg className="wt-hold" viewBox="0 0 64 64">
            <circle cx="32" cy="32" r="30" pathLength="100" />
          </svg>
        </span>
        <span className="wt-seal-t">
          <b id={`${ids}-l`}>{label}</b>
          <span id={`${ids}-h`} className="wt-kicker">
            {state.kind === 'armed' ? armedHint : hint}
          </span>
        </span>
        <span id={`${ids}-i`} className="wt-sr">
          {how}
        </span>
      </button>
      <span className="wt-sr" role="status" aria-live="polite">
        {status}
      </span>
    </>
  );
}
