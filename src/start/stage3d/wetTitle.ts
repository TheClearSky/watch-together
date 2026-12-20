import { ease, ramp } from './curves';
import { bindScreen, closeGl, FULL_SCREEN, halfTarget, openGl, pictureTexture, program } from './gl';
import type { Target } from './gl';
import { COPY, FIBRES, SHOW, SOAK } from './inkShaders';
import { printTitle, readTitle, titleSpan } from './titleText';

/**
 * The start card as a sheet of real paper: the title soaks in as wet ink
 * along a writing front, dries from its rim, and settles into exactly the
 * heading the page prints. From then on the heading is the page's own, and
 * the sheet only draws while somebody draws on it.
 *
 * The canvas is decoration: it takes no pointer and no focus. Drawing on the
 * card's empty paper is read from the card.
 */

type WetTitleOptions = {
  card: HTMLElement;
  title: HTMLElement;
  /** Holds the canvas; fills the card, behind its words. */
  host: HTMLElement;
  /** The narrow (phone) card. */
  narrow: boolean;
  /** One still sheet: no writing, no moving light, no drawing. */
  still: boolean;
  /**
   * Asked once, when the ink is ready to start: how it meets the heading.
   * `blank`: the heading has not been shown yet, so it is written on empty
   * paper. `printed`: it is on the page already; the front passes over the
   * print. `none`: paper only.
   */
  claimTitle(): 'blank' | 'printed' | 'none';
  /** Between these two the ink stands in for the page's heading. */
  onWet(): void;
  onDry(): void;
};

type WetTitle = { dispose(): void };

/** When things happen while the title is written, in seconds. */
const WRITE = { from: 0.4, to: 3.6, settleFrom: 4, settleTo: 4.9, done: 5, still: 6.5 };
/** The sheet fades in over the page's own paper (as in the CSS). */
const FADE = 0.35;
/** Simulation steps per second. */
const STEPS = 150;
/** Fingers scroll the page: they only draw once they clearly move sideways. */
const FINGER_SLACK = 6;

const linear = (hex: string) => [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2);

const CONTROLS = 'button, a, input, textarea, select, label, [contenteditable]';
/** Bare paper: not a control, and no words of its own to select. */
const isBare = (element: Element) =>
  element.closest(CONTROLS) === null && ![...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim());

async function createWetTitle(options: WetTitleOptions): Promise<WetTitle | null> {
  const { card, host, narrow, still } = options;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = openGl(canvas);
  if (!gl) return null;

  let over = false;
  const undo: (() => void)[] = [];
  let finishWriting = () => {};
  const dispose = () => {
    if (over) return;
    over = true;
    finishWriting();
    for (const step of undo) step();
    canvas.remove();
    closeGl(gl);
  };

  try {
    const [fibres, soak, show, copy] = await Promise.all([FIBRES, SOAK, SHOW, COPY].map((fragment) => program(gl, FULL_SCREEN, fragment)));

    // ---- the sheet, remade when the card changes size ----
    const density = narrow ? 1.5 : 0.62; // cells per px
    const k = density / 0.63;
    const dpr = Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2);
    let width = 0;
    let height = 0;
    let fibre: Target | null = null;
    let state: Target | null = null;
    let next: Target | null = null;
    const triangle = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    const makeSheet = () => {
      const old = { fibre, state, next };
      width = card.clientWidth;
      height = card.clientHeight;
      const cells = [Math.max(8, Math.round(width * density)), Math.max(8, Math.round(height * density))] as const;
      fibre = halfTarget(gl, ...cells);
      state = halfTarget(gl, ...cells);
      next = halfTarget(gl, ...cells);
      fibre.bind();
      fibres.use();
      fibres.set('uSim', ...cells);
      fibres.set('uK', k);
      triangle();
      if (old.state) {
        state.bind();
        copy.use();
        copy.texture('uState', 0, old.state.texture);
        triangle();
      }
      for (const target of [old.fibre, old.state, old.next]) target?.dispose();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    makeSheet();

    const how = options.claimTitle();
    // the page may still be printing the heading: let it finish
    if (how === 'printed') await Promise.allSettled(options.title.getAnimations().map((motion) => motion.finished));

    // ---- the title, as a picture the ink is let through ----
    const sharpness = Math.min(2.5, Math.max(1.5, dpr * 1.25));
    const picture = document.createElement('canvas');
    const context = picture.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('no 2D canvas');
    let source: WebGLTexture | null = null;
    const setSource = (paint?: (c: CanvasRenderingContext2D) => void) => {
      picture.width = paint ? Math.round(width * sharpness) : 1;
      picture.height = paint ? Math.round(height * sharpness) : 1;
      context.fillStyle = '#000';
      context.fillRect(0, 0, picture.width, picture.height);
      if (paint) {
        context.globalCompositeOperation = 'lighter';
        context.setTransform(sharpness, 0, 0, sharpness, 0, 0);
        context.fillStyle = '#ff00ff'; // red: ink to let in, blue: the crisp print
        paint(context);
      }
      gl.deleteTexture(source);
      source = pictureTexture(gl, picture);
    };

    let writing: { start: number; from: number; to: number; wet: boolean } | null = null;
    let rate = 0;
    if (how === 'none') setSource();
    else {
      const text = readTitle(options.title, card.getBoundingClientRect());
      if (text.lines.length === 0) throw new Error('the title has no text');
      setSource((c) => printTitle(c, text));
      const [left, right] = titleSpan(text);
      // over a print, the front starts clear of its first letter
      const from = (left - (how === 'printed' ? 24 : 8)) * density;
      const to = from + ((right + 30) * density - from) * 1.06;
      const speed = (to - from) / (WRITE.to - WRITE.from);
      const dwell = ((22 * k) / Math.max(speed, 1)) * STEPS;
      rate = Math.min(1.6, 21.6 / dwell) * (narrow ? 1.1 : 1);
      writing = { start: how === 'printed' ? FADE + 0.1 : 0, from, to, wet: false };
    }

    const paper = { l: linear('#f6f3eb'), m: linear('#f4f1e8'), s: linear('#efece3') };
    const light = [-0.6, 0.7, 0.5];
    const pointer = { x: 0, y: 0, moved: -Infinity };
    let pen: { x: number; y: number; from: { x: number; y: number } } | null = null;

    let time = 0;
    let busyUntil = 0;
    let settle = 0;
    let front = 0;
    let owed = 0;

    const step = (erase = 0) => {
      next!.bind();
      soak.use();
      soak.texture('uState', 0, state!.texture);
      soak.texture('uFibre', 1, fibre!.texture);
      soak.texture('uSrc', 2, source!);
      soak.set('uSim', next!.width, next!.height);
      soak.set('uK', k);
      soak.set('uFront', front);
      soak.set('uFrontOn', writing && front > writing.from && front < writing.to ? 1 : 0);
      soak.set('uInkRate', rate);
      soak.set('uErase', erase);
      const at = (p: { x: number; y: number }) => [p.x * density, (height - p.y) * density] as const;
      soak.set('uPen', ...(pen ? at(pen) : ([0, 0] as const)), pen ? 1 : 0);
      soak.set('uPenPrev', ...(pen ? at(pen.from) : ([0, 0] as const)));
      soak.set('uPenR', (narrow ? 3 : 3.4) * k);
      triangle();
      [state, next] = [next, state];
    };
    const draw = () => {
      bindScreen(gl);
      show.use();
      show.texture('uState', 0, state!.texture);
      show.texture('uFibre', 1, fibre!.texture);
      show.texture('uSrc', 2, source!);
      show.set('uSim', state!.width, state!.height);
      show.set('uRes', canvas.width, canvas.height);
      show.set('uPx', dpr);
      show.set('uK', k);
      show.set('uLight', light[0], light[1], light[2]);
      show.set('uSettle', settle);
      show.set('uPrint', settle);
      show.set('uFront', front);
      show.set('uAhead', writing && how === 'printed' ? 1 : 0);
      show.set('uPaperL', ...paper.l);
      show.set('uPaperM', ...paper.m);
      show.set('uPaperS', ...paper.s);
      triangle();
    };

    /** The page prints the title again; the ink's copy of it goes. */
    finishWriting = () => {
      if (!writing) return;
      writing = null;
      settle = 0;
      options.onDry();
    };

    /** The low light leans toward a moving pointer, and goes back to its corner. True while it moves. */
    const leanLight = (dt: number): boolean => {
      const near = !still && performance.now() - pointer.moved < 3000;
      const to = near ? [(pointer.x / width - 0.5) * 1.6, (0.5 - pointer.y / height) * 1.2 + 0.2, 0.55] : [-0.6 + 0.15 * Math.sin(time * 0.2), 0.7, 0.5];
      const share = 1 - Math.exp(-dt * 3);
      let moved = 0;
      to.forEach((value, i) => {
        const change = (value - light[i]) * share;
        light[i] += change;
        moved += change * change;
      });
      return near || moved > 1e-6;
    };

    const advance = (dt: number): boolean => {
      time += dt;
      let busy = time < busyUntil || pen !== null;
      if (writing) {
        busy = true;
        const t = time - writing.start;
        if (t >= 0 && !writing.wet) {
          writing.wet = true;
          options.onWet();
        }
        front = writing.from + (writing.to - writing.from) * ramp(t, WRITE.from, WRITE.to);
        settle = ease(ramp(t, WRITE.settleFrom, WRITE.settleTo));
        if (t >= WRITE.done) {
          finishWriting();
          step(1);
          setSource(); // nothing more to write: the picture's memory can go
          busyUntil = time + WRITE.still - WRITE.done;
        }
      }
      if (leanLight(dt)) busy = true;
      if (!busy) return false;
      // the remainder is carried over: the ink is as dark on a fast screen as on a slow one
      owed = Math.min(8, owed + dt * STEPS);
      if (owed >= 1) {
        for (; owed >= 1; owed -= 1) step(); // each step inks the pen's whole way since the last frame
        if (pen) pen.from = { x: pen.x, y: pen.y };
      }
      draw();
      return true;
    };

    // ---- the clock: only runs while something moves, on screen ----
    let request = 0;
    let last = 0;
    let onScreen = true;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      request = advance(dt) && onScreen ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (request || over || still || !onScreen) return;
      last = 0;
      request = requestAnimationFrame(tick);
    };
    undo.push(() => cancelAnimationFrame(request));

    // ---- the page around it ----
    const listen = <K extends keyof HTMLElementEventMap>(to: HTMLElement | Window, type: K, handler: (event: HTMLElementEventMap[K]) => void, passive = true) => {
      to.addEventListener(type, handler as EventListener, { passive });
      undo.push(() => to.removeEventListener(type, handler as EventListener));
    };
    const lost = () => dispose();
    canvas.addEventListener('webglcontextlost', lost);
    undo.push(() => canvas.removeEventListener('webglcontextlost', lost));

    let resizing = 0;
    const sizes = new ResizeObserver(() => {
      if (Math.abs(card.clientWidth - width) < 1 && Math.abs(card.clientHeight - height) < 1) return;
      clearTimeout(resizing);
      // The words have already moved: stop standing in for the heading at once.
      if (writing) {
        finishWriting();
        step(1);
        setSource();
      }
      resizing = window.setTimeout(() => {
        makeSheet();
        draw();
      }, 150);
    });
    sizes.observe(card);
    const seen = new IntersectionObserver((entries) => {
      onScreen = entries.at(-1)!.isIntersecting;
      if (onScreen && (writing || time < busyUntil)) wake();
    });
    seen.observe(card);
    undo.push(() => {
      clearTimeout(resizing);
      sizes.disconnect();
      seen.disconnect();
    });

    if (!still) {
      let touch: { x: number; y: number } | null = null;
      const place = (event: PointerEvent) => {
        const box = card.getBoundingClientRect();
        return { x: event.clientX - box.left, y: event.clientY - box.top };
      };
      const lift = () => {
        touch = null;
        if (!pen) return;
        pen = null;
        busyUntil = time + 4.2; // until the stroke is dry
      };
      listen(
        card,
        'pointerdown',
        (event) => {
          if (event.button !== 0 || !isBare(event.target as Element)) return;
          const at = place(event);
          if (event.pointerType === 'touch') {
            touch = at;
            return;
          }
          // Drawing must not select the text it passes; a field being edited still closes.
          event.preventDefault();
          if (document.activeElement instanceof HTMLElement && card.contains(document.activeElement)) document.activeElement.blur();
          pen = { ...at, from: at };
          wake();
        },
        false,
      );
      listen(card, 'pointermove', (event) => {
        const at = place(event);
        if (event.pointerType !== 'touch') Object.assign(pointer, at, { moved: performance.now() });
        if (pen) Object.assign(pen, at);
        else if (touch && Math.abs(at.x - touch.x) > FINGER_SLACK) pen = { ...at, from: touch };
        else if (event.pointerType === 'touch') return;
        wake();
      });
      listen(window, 'pointerup', lift);
      listen(window, 'pointercancel', lift);
      listen(card, 'pointerleave', lift);
      card.dataset.paper = 'live';
      undo.push(() => delete card.dataset.paper);
    }

    draw();
    host.appendChild(canvas);
    wake();
    return { dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

export { createWetTitle };
export type { WetTitle, WetTitleOptions };
