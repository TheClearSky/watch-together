/**
 * Let in: the card from the door goes down to the foot of the page and becomes
 * the band. The room is there underneath from the first moment. What travels is
 * a print of the card that nothing can press, so nobody waits for it: any press
 * or key ends it, and so does the first picture of a film.
 */
import { DURATION, EASE, prefersReducedMotion } from '../ui/motion';

/** The words go first, then the card travels. */
const FADE_MS = 200;
const LAND_MS = 140;

const hasPicture = (root: Element) => [...root.querySelectorAll('video')].some((video) => video.videoWidth > 0 && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA);

/** Call while the card is still on the page. `box` holds it. */
function cardToBand(box: HTMLElement): void {
  const stage = box.closest<HTMLElement>('.wt-stage');
  const page = box.closest<HTMLElement>('.st-page');
  const card = box.querySelector<HTMLElement>('.st-door');
  if (!stage || !page || !card || prefersReducedMotion() || document.hidden) return;

  const from = card.getBoundingClientRect();
  const around = page.getBoundingClientRect();
  const ground = stage.getBoundingClientRect();
  // The card's print depends on the page it stood on: an empty one goes with it.
  const ghost = page.cloneNode(false) as HTMLElement;
  const step = box.cloneNode(false) as HTMLElement;
  const paper = card.cloneNode(true) as HTMLElement;
  for (const named of [paper, ...paper.querySelectorAll('[id], [data-wt], [data-tour]')]) for (const name of ['id', 'data-wt', 'data-tour']) named.removeAttribute(name);
  ghost.classList.add('wt-ghost');
  ghost.inert = true;
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, { left: `${around.left - ground.left}px`, top: `${around.top - ground.top}px`, width: `${around.width}px`, height: `${around.height}px` });
  Object.assign(paper.style, { position: 'absolute', margin: '0', left: `${from.left - around.left}px`, top: `${from.top - around.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  step.append(paper);
  ghost.append(step);
  stage.append(ghost);

  const gone = new AbortController();
  const end = () => {
    gone.abort();
    ghost.remove();
  };
  for (const kind of ['pointerdown', 'keydown', 'wheel']) window.addEventListener(kind, end, { capture: true, passive: true, signal: gone.signal });

  for (const part of paper.children) if (!part.classList.contains('wt-rules')) part.animate({ opacity: [1, 0] }, { duration: FADE_MS, fill: 'forwards' });
  // The band is put down by the same update that took the card away: look for it once that is done.
  requestAnimationFrame(() => {
    const to = [...stage.querySelectorAll('.wt-strip:not(.wt-strip--off), .wt-band:not(.wt-band--folded)')].at(0)?.getBoundingClientRect();
    if (gone.signal.aborted || !to) return end();
    const travel = paper.animate(
      { transform: ['none', `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${to.width / from.width}, ${to.height / from.height})`] },
      { delay: FADE_MS / 2, duration: DURATION.cardToBand, easing: EASE.inOut, fill: 'forwards' },
    );
    paper.animate({ opacity: [1, 0] }, { delay: FADE_MS / 2 + DURATION.cardToBand, duration: LAND_MS, fill: 'forwards' }).finished.then(end, end);
    travel.finished.catch(() => {});
    const look = () => {
      if (gone.signal.aborted) return;
      if (hasPicture(stage)) end();
      else requestAnimationFrame(look);
    };
    look();
  });
}

export { cardToBand };
