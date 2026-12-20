import { bindScreen, closeGl, openGl, program } from './gl';
import { BRIGHTNESS, clearance, fade, glow, hangLanterns, SIZE, sway, UNLIT, wordsAt } from './lanternField';
import type { Lantern, Rect } from './lanternField';

/**
 * Paper lanterns drifting behind the first screen, few and dim. The pointer
 * stirs them: those near it are pushed aside and swing back.
 */

type LanternSkyOptions = {
  /** Holds the canvas, behind the first screen's content. */
  host: HTMLElement;
  /** The first screen: what the lanterns keep clear of is measured in here. */
  screen: HTMLElement;
  /** One screen's height: the page's own viewport. */
  page: HTMLElement;
  /** What to keep clear of (CSS selector). */
  words: string;
  narrow(): boolean;
  /** One still sky. */
  still: boolean;
};

type LanternSky = { dispose(): void };

const VERTEX = /* glsl */ `
in vec4 aAt; in float aShow; uniform vec2 uView; uniform float uPx;
out float vG; out float vDepth; out float vShow;
void main(){
  vG=aAt.z; vDepth=aAt.w; vShow=aShow;
  bool off=aShow<.002;
  gl_Position=off?vec4(9.,9.,9.,1.):vec4(aAt.x/uView.x*2.-1.,1.-aAt.y/uView.y*2.,0.,1.);
  gl_PointSize=off?1.:uPx*mix(26.,64.,aAt.w);
}`;

/** A softly tapered paper shell, ribbed, lit from a flame near its mouth, with a halo. */
const FRAGMENT = /* glsl */ `
in float vG; in float vDepth; in float vShow; out vec4 o;
uniform float uLit; uniform float uUnlit;
float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){
  vec2 q=gl_PointCoord-.5; q.y=-q.y;
  float taper=mix(.11,.15,smoothstep(-.16,.16,q.y));
  float shell=1.-smoothstep(-.006,.012,box(q,vec2(taper,.17),.05));
  float rim=1.-(1.-smoothstep(-.01,.01,box(q-vec2(0.,.165),vec2(taper*.92,.012),.01)))*.65;
  float flame=exp(-dot(q-vec2(0.,-.13),q-vec2(0.,-.13))*160.);
  float inner=mix(1.,.55,smoothstep(-.15,.17,q.y));
  float ribs=.88+.12*smoothstep(.0,.02,abs(fract(q.y*11.)-.5)-.38);
  float halo=exp(-dot(q,q)*14.)*.55+exp(-dot(q,q)*48.)*.4;
  vec3 paper=vec3(1.,.9,.74), hot=vec3(1.,.95,.84), cool=vec3(.6,.55,.95);
  float on0=.16, on1=.16+1.25*vG;
  vec3 dark=(paper*.55*shell*inner*ribs*on0 + hot*flame*on0*1.4 + mix(cool*.35,paper,.4)*halo*on0*.55)*rim;
  vec3 lit=(mix(paper*.55,paper,vG)*shell*inner*ribs*on1 + hot*flame*on1*1.4 + mix(cool*.35,paper,.4+.6*vG)*halo*on1*.55)*rim;
  vec3 c=(uLit*(lit-dark)+uUnlit*dark)*.55*mix(.5,1.,vDepth)*vShow;
  o=vec4(c,max(c.r,max(c.g,c.b)));
}`;

/** Numbers per lantern in the buffer: x, y, glow, depth, how much of it shows. */
const STRIDE = 5;
/** The moment shown when nothing may move. */
const STILL_AT = 9.5;
const START_AT = 2.5;
/** Never more frames than this, however fast the screen. */
const FRAME_MS = 1000 / 62;
/** The sky fades out and in again when the lanterns must hang elsewhere (as in the CSS). */
const REHANG_MS = 450;
/** The pointer's reach, px. */
const REACH = 110;

async function createLanternSky(options: LanternSkyOptions): Promise<LanternSky | null> {
  const { host, screen, page, still } = options;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const gl = openGl(canvas);
  if (!gl) return null;
  let over = false;
  const undo: (() => void)[] = [];
  const dispose = () => {
    if (over) return;
    over = true;
    for (const step of undo) step();
    canvas.remove();
    closeGl(gl);
  };

  try {
    const paint = await program(gl, VERTEX, FRAGMENT);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [name, size, offset] of [
      ['aAt', 4, 0],
      ['aShow', 1, 4],
    ] as const) {
      const at = paint.attribute(name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);

    let width = 0;
    let height = 0;
    let narrow = false;
    let words: Rect[] = [];
    let lanterns: Lantern[] = [];
    /** Each lantern's push from the pointer, x and y. */
    let pushed = new Float32Array(0);
    let data = new Float32Array(0);

    /** Where the words are now. */
    const measure = () => {
      const origin = host.getBoundingClientRect();
      words = [...screen.querySelectorAll(options.words)]
        .filter((element) => element.checkVisibility())
        .map((element) => {
          const box = element.getBoundingClientRect();
          return { x: box.left - origin.left, y: box.top - origin.top, width: box.width, height: box.height };
        });
    };
    const size = () => {
      width = Math.max(1, host.clientWidth);
      height = Math.max(1, Math.min(host.clientHeight, page.clientHeight));
      narrow = options.narrow();
      const dpr = Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2);
      canvas.style.height = `${height}px`;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      paint.use();
      paint.set('uView', width, height);
      paint.set('uPx', dpr * (narrow ? 0.85 : 1) * SIZE);
    };
    const hang = () => {
      lanterns = hangLanterns(width, height, words, narrow);
      pushed = new Float32Array(lanterns.length * 2);
      data = new Float32Array(lanterns.length * STRIDE);
    };

    let time = still ? STILL_AT : START_AT;
    const pointer = { x: -1e4, y: -1e4, speed: 0, moved: -Infinity };
    let stir = 0;

    const draw = (dt: number) => {
      stir = performance.now() - pointer.moved < 300 && pointer.speed > 1 ? Math.min(1, stir + 0.35) : stir * Math.exp(-dt * 4);
      const pad = clearance(narrow);
      lanterns.forEach((lantern, i) => {
        let px = pushed[i * 2];
        let py = pushed[i * 2 + 1];
        const dx = lantern.x + px - pointer.x;
        const dy = lantern.y + py - pointer.y;
        const push = stir * Math.exp(-(dx * dx + dy * dy) / (2 * REACH * REACH)) * 90 * dt;
        const far = Math.hypot(dx, dy) || 1;
        px += -px * 1.4 * dt + (dx / far) * push;
        py += -py * 1.4 * dt + (dy / far) * push;
        pushed[i * 2] = px;
        pushed[i * 2 + 1] = py;
        const [sx, sy] = sway(lantern, time);
        const x = lantern.x + sx + px;
        const y = lantern.y + sy + py;
        data.set([x, y, glow(i, lanterns.length, time), lantern.depth, (1 - wordsAt(x, y, words, pad)) * fade(y, height)], i * STRIDE);
      });
      bindScreen(gl);
      paint.use();
      paint.set('uLit', BRIGHTNESS);
      paint.set('uUnlit', UNLIT);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.POINTS, 0, lanterns.length);
    };

    // ---- the clock: only while the first screen is in view and the tab is shown ----
    let request = 0;
    let last = 0;
    let onScreen = true;
    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      if (last && now - last < FRAME_MS) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
      last = now;
      time += dt;
      draw(dt);
    };
    const run = () => {
      if (still || over) return;
      if (onScreen && !request) {
        last = 0;
        request = requestAnimationFrame(tick);
      } else if (!onScreen && request) {
        cancelAnimationFrame(request);
        request = 0;
      }
    };
    const seen = new IntersectionObserver((entries) => {
      onScreen = entries.at(-1)!.isIntersecting;
      run();
    });

    // ---- the page around it ----
    let hanging = 0;
    const changed = () => {
      measure(); // the words are kept clear from the next frame on
      const resized = Math.abs(host.clientWidth - width) >= 1 || Math.abs(Math.min(host.clientHeight, page.clientHeight) - height) >= 1;
      if (!resized && lanterns.every((lantern) => wordsAt(lantern.x, lantern.y, words, clearance(narrow)) < 0.3)) {
        if (still) draw(0);
        return;
      }
      canvas.style.opacity = '0';
      clearTimeout(hanging);
      hanging = window.setTimeout(() => {
        measure();
        size();
        hang();
        draw(0);
        canvas.style.opacity = '';
      }, REHANG_MS);
    };
    const sizes = new ResizeObserver(changed);
    const move = (event: PointerEvent) => {
      const origin = host.getBoundingClientRect();
      const x = event.clientX - origin.left;
      const y = event.clientY - origin.top;
      Object.assign(pointer, { x, y, speed: Math.hypot(x - pointer.x, y - pointer.y), moved: performance.now() });
    };
    const lost = () => dispose();
    canvas.addEventListener('webglcontextlost', lost);
    if (!still) page.addEventListener('pointermove', move, { passive: true });
    undo.push(() => {
      cancelAnimationFrame(request);
      clearTimeout(hanging);
      seen.disconnect();
      sizes.disconnect();
      canvas.removeEventListener('webglcontextlost', lost);
      page.removeEventListener('pointermove', move);
    });

    measure();
    size();
    hang();
    draw(0);
    host.appendChild(canvas);
    seen.observe(canvas);
    for (const element of [page, screen, ...screen.children]) sizes.observe(element);
    run();
    return { dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

export { createLanternSky };
export type { LanternSky, LanternSkyOptions };
