/**
 * Collects teardown functions so a resource owner has exactly one, idempotent
 * place to release everything it acquired — event listeners, timers, object
 * URLs. Centralising this is how the engine avoids the leak/append-after-dispose
 * class of bugs: every listener and timer is registered THROUGH the disposer, so
 * dispose() can't forget one.
 */
export class Disposer {
  #fns: (() => void)[] = [];
  #done = false;

  /** Register a teardown fn (runs in reverse order, once). */
  add(fn: () => void): void {
    if (this.#done) {
      fn(); // already torn down — release immediately
      return;
    }
    this.#fns.push(fn);
  }

  /** addEventListener + auto-removal. */
  listen(target: EventTarget, type: string, handler: EventListener, options?: AddEventListenerOptions): void {
    target.addEventListener(type, handler, options);
    this.add(() => target.removeEventListener(type, handler, options));
  }

  get disposed(): boolean {
    return this.#done;
  }

  run(): void {
    if (this.#done) return;
    this.#done = true;
    for (let i = this.#fns.length - 1; i >= 0; i--) {
      try {
        this.#fns[i]();
      } catch {
        /* a teardown fn must not block the rest */
      }
    }
    this.#fns = [];
  }
}
