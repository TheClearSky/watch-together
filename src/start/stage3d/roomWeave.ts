import { bindScreen, closeGl, FULL_SCREEN, openGl, pictureTexture, program, target } from './gl';
import { COLUMN, LOOM, POINTS, THREADS_FRAGMENT, THREADS_VERTEX, WAYS } from './weaveShaders';
import { createWeaveRun } from './weaveRun';
import type { WeaveEnd, WeaveMoment, WeaveRun } from './weaveRun';

/**
 * From the pick to the room: the start card's two printed rules unspool while
 * its words fade, and their thread is woven, row by row, into the film, at the
 * size and place the room shows it. Then the cloth fades off the room.
 *
 *   const weave = await prepareRoomWeave({ … });   // null: cannot be drawn, show the room
 *   weave.start();
 *
 * A click anywhere, Escape, Enter or Space skips to the room. Resizing the
 * window or leaving the tab does too. `onRoom` and `onEnd` are always called,
 * once each and in that order, unless it is disposed first. Dispose it when
 * the start page is gone: until then that page stays faded out.
 *
 * Nothing on the start page loads this: import it when a film is picked.
 */

type Box = { x: number; y: number; width: number; height: number };

type RoomWeaveOptions = {
  /** A positioned element that covers both the start page and the room. */
  layer: HTMLElement;
  /** The start page (`.st-page`). */
  page: HTMLElement;
  /** Where the room will show the film, in window coordinates. */
  frame: Box;
  /** A picture from the film, and its size. A black first frame weaves black cloth: take one a little way in. */
  film: CanvasImageSource;
  filmSize: { width: number; height: number };
  /** Reduced motion: the finished cloth for a moment, then the room. */
  still: boolean;
  /** Show the room now; the cloth fades off it. */
  onRoom(): void;
  onEnd(how: WeaveEnd): void;
};

type RoomWeave = {
  start(): void;
  skip(): void;
  dispose(): void;
};

/** More threads than this and they get thicker instead (very large screens). */
const MOST_THREADS = 36000;
/** The film picture is woven from at most this many px across. */
const FILM_PX = 1024;

/** The part of the picture that fills `frame`, as shares of it: x, y, width, height from the bottom left. */
function cropToFill(film: { width: number; height: number }, frame: { width: number; height: number }): [number, number, number, number] {
  const picture = film.width / film.height;
  const wanted = frame.width / frame.height;
  return wanted > picture ? [0, (1 - picture / wanted) / 2, 1, picture / wanted] : [(1 - wanted / picture) / 2, 0, wanted / picture, 1];
}

/** Rows and stitches for a film of this size on screen. */
function loomFor(frame: { width: number; height: number }, narrow: boolean) {
  let rowGap = narrow ? 4.4 : 5.2;
  let stitch = narrow ? 8 : 15;
  let width = narrow ? 2.6 : 3.6;
  const threads = () => Math.max(1, Math.floor(frame.height / rowGap)) * Math.max(1, Math.ceil(frame.width / stitch));
  const excess = Math.sqrt(threads() / MOST_THREADS);
  if (excess > 1) {
    rowGap *= excess * 1.01;
    stitch *= excess * 1.01;
    width *= excess;
  }
  return { rowGap, width, count: threads() };
}

async function prepareRoomWeave(options: RoomWeaveOptions): Promise<RoomWeave | null> {
  const { layer, page } = options;
  const ticket = page.querySelector<HTMLElement>('.st-ticket');
  const card = ticket?.querySelector<HTMLElement>('.wt-paper');
  if (!ticket || !card) return null;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = openGl(canvas);
  if (!gl) return null;

  const undo: (() => void)[] = [];
  let over = false;
  let run: WeaveRun | null = null;
  const dispose = () => {
    if (over) return;
    over = true;
    run?.cancel();
    for (const step of undo) step();
    canvas.remove();
    closeGl(gl);
  };
  try {
    const [ways, threads, loom] = await Promise.all([program(gl, FULL_SCREEN, WAYS), program(gl, THREADS_VERTEX, THREADS_FRAGMENT), program(gl, FULL_SCREEN, LOOM)]);

    // ---- the measures, in px from the layer's corner ----
    const origin = layer.getBoundingClientRect();
    const view = [layer.clientWidth, layer.clientHeight] as const;
    const narrow = page.clientWidth < 720;
    const frame = [options.frame.x - origin.left, options.frame.y - origin.top, options.frame.width, options.frame.height] as const;
    const { rowGap, width, count } = loomFor(options.frame, narrow);
    const rules = [...card.querySelectorAll<HTMLElement>(':scope > .wt-rules')];
    const edge = (element: HTMLElement | undefined, atFoot: boolean) => {
      const box = (element ?? card).getBoundingClientRect();
      const y = (atFoot ? box.bottom - 3 : box.top + 1) - origin.top;
      return [box.left - origin.left, y, box.right - origin.left, y] as const;
    };
    const lines = [edge(rules[0], false), edge(rules[1], true)] as const;
    const share = (p: typeof ways) => {
      p.use();
      p.set('uLineA', ...lines[0]);
      p.set('uLineB', ...lines[1]);
      p.set('uFrame', ...frame);
      p.set('uCount', count);
      p.set('uRowGap', rowGap);
      p.set('uView', ...view);
    };

    // ---- every thread's way, worked out once ----
    const fine = gl.getExtension('EXT_color_buffer_float') !== null;
    if (!fine) gl.getExtension('EXT_color_buffer_half_float');
    const columns = Math.ceil(count / COLUMN);
    const map = target(gl, POINTS * columns, Math.min(count, COLUMN), {
      format: fine ? gl.RGBA32F : gl.RGBA16F,
      type: fine ? gl.FLOAT : gl.HALF_FLOAT,
      filter: gl.NEAREST,
    });
    map.bind();
    share(ways);
    ways.set('uSwirl', narrow ? 140 : 300);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ---- the film ----
    const picture = document.createElement('canvas');
    const scale = Math.min(1, FILM_PX / options.filmSize.width);
    picture.width = Math.max(1, Math.round(options.filmSize.width * scale));
    picture.height = Math.max(1, Math.round(options.filmSize.height * scale));
    picture.getContext('2d')?.drawImage(options.film, 0, 0, picture.width, picture.height);
    const film = pictureTexture(gl, picture);

    const dpr = Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2);
    canvas.width = Math.round(view[0] * dpr);
    canvas.height = Math.round(view[1] * dpr);
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '5', display: 'block' });

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let drawn = '';
    const drawCloth = (cloth: number, shuttle: number) => {
      const x = shuttle > 0 && shuttle < 1 ? frame[0] - 120 + shuttle * (frame[2] + 240) : -1e5;
      const key = `${cloth.toFixed(4)} ${Math.round(x)}`;
      if (key === drawn) return;
      drawn = key;
      bindScreen(gl);
      loom.use();
      loom.set('uFrame', ...frame);
      loom.set('uView', ...view);
      loom.set('uCloth', cloth);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      share(threads);
      threads.texture('uWays', 0, map.texture);
      threads.texture('uFilm', 1, film);
      threads.set('uCrop', ...cropToFill(options.filmSize, options.frame));
      threads.set('uCloth', cloth);
      threads.set('uWidth', width);
      threads.set('uShuttle', x);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 22, count);
    };

    // ---- what lets go of the page ----
    const words = [...card.children].filter((element): element is HTMLElement => element instanceof HTMLElement && !element.matches('.wt-rules, .st-ink'));
    const rest = [...ticket.children, ...page.querySelectorAll('.st-backdrop, .st-cue, .st-below')].filter(
      (element): element is HTMLElement => element instanceof HTMLElement && element !== card,
    );
    const fadeTo = (elements: readonly HTMLElement[], gone: number) => {
      for (const element of elements) element.style.opacity = String(1 - gone);
    };
    const draw = (moment: WeaveMoment) => {
      fadeTo(words, moment.words);
      fadeTo(rest, moment.rest);
      fadeTo([card], moment.card);
      for (const rule of rules) rule.style.transform = `scaleX(${(1 - moment.rules).toFixed(3)})`;
      canvas.style.opacity = String(1 - moment.room);
      if (moment.room > 0) canvas.style.pointerEvents = 'none';
      drawCloth(moment.cloth, moment.shuttle);
    };
    undo.push(() => {
      for (const element of [...words, ...rest, card]) element.style.opacity = '';
      for (const rule of rules) rule.style.transform = '';
    });

    const made = createWeaveRun({
      still: options.still,
      draw,
      onRoom: () => {
        canvas.style.pointerEvents = 'none'; // the room answers from here on
        options.onRoom();
      },
      onEnd: (how) => {
        canvas.remove();
        options.onEnd(how);
      },
    });
    run = made;

    let request = 0;
    let last = 0;
    const tick = (now: number) => {
      made.advance(last ? Math.min(0.05, (now - last) / 1000) : 1 / 60);
      last = now;
      if (made.state === 'running') request = requestAnimationFrame(tick);
    };
    const skip = () => made.skip();
    const cut = () => made.cut();
    const onKey = (event: KeyboardEvent) => {
      if (!made.covering || !['Escape', 'Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      skip();
    };
    const onHidden = () => document.hidden && cut();

    return {
      start() {
        if (over || made.state !== 'ready') return;
        layer.appendChild(canvas);
        canvas.addEventListener('pointerdown', skip);
        canvas.addEventListener('webglcontextlost', cut);
        document.addEventListener('keydown', onKey, true);
        document.addEventListener('visibilitychange', onHidden);
        window.addEventListener('resize', cut);
        undo.push(() => {
          cancelAnimationFrame(request);
          canvas.removeEventListener('pointerdown', skip);
          canvas.removeEventListener('webglcontextlost', cut);
          document.removeEventListener('keydown', onKey, true);
          document.removeEventListener('visibilitychange', onHidden);
          window.removeEventListener('resize', cut);
        });
        if (document.hidden) return cut();
        made.start();
        request = requestAnimationFrame(tick);
      },
      skip,
      dispose,
    };
  } catch (error) {
    dispose();
    console.warn('[start] the room opens without its weave:', error);
    return null;
  }
}

export { cropToFill, loomFor, prepareRoomWeave };
export type { RoomWeave, RoomWeaveOptions };
