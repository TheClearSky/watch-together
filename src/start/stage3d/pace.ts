/**
 * When the drawn parts of the page may work. They are extras: the controls
 * are painted and answering first, and no step of building them holds the
 * page for long.
 */

type IdleWindow = Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number };

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Resolves once the browser has nothing more urgent to do (or after `timeout` ms of asking). */
function idle(timeout = 1500): Promise<void> {
  return new Promise((resolve) => {
    const ask = (window as IdleWindow).requestIdleCallback;
    if (ask) ask(() => resolve(), { timeout });
    else setTimeout(resolve, 200);
  });
}

/** Resolves after the page has been painted, with its own fonts, and is idle. */
async function afterFirstPaint(): Promise<void> {
  await document.fonts?.ready;
  await frame();
  await frame();
  await idle();
}

let line: Promise<unknown> = Promise.resolve();

/** Builds one thing at a time, each starting in an idle moment. */
function inLine<T>(build: () => Promise<T>): Promise<T> {
  const turn = line.then(() => idle()).then(build);
  line = turn.catch(() => undefined);
  return turn;
}

export { afterFirstPaint, idle, inLine };
