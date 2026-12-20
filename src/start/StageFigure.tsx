import { useEffect, useRef, useState } from 'react';
import { Icon, Kicker } from '../ui';
import { useReducedMotion } from '../ui/motion';
import stageDrawing from './stage.svg';
import { afterFirstPaint, inLine } from './stage3d/pace';

/** Built once the visitor has begun to scroll and this much of the figure shows. */
const SHOWN = 0.25;
/** The page's night, behind the scene. */
const NIGHT = '#05041a';

/**
 * The stage: a drawing, over which a small 3D scene appears once the visitor
 * comes to it. The scene and three.js are not even downloaded before that.
 * Where it cannot run, the drawing stays.
 */
function StageFigure() {
  const frame = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const still = useReducedMotion();

  useEffect(() => {
    const host = frame.current;
    const page = host?.closest<HTMLElement>('.st-page');
    if (!host || !page) return;
    let over = false;
    let begun = false;
    const undo: (() => void)[] = [];

    const remove = () => {
      for (const step of undo.splice(0)) step();
      setLive(false);
    };

    const build = async () => {
      if (over) return;
      const { createCinemaScene } = await import('../welcome/scene/cinemaScene');
      if (over) return;
      const canvas = document.createElement('canvas');
      canvas.setAttribute('data-cinema-backdrop', '');
      canvas.setAttribute('aria-hidden', 'true');
      const scene = await createCinemaScene(canvas, { reducedMotion: still, background: NIGHT });
      if (!scene) return;
      if (over) {
        scene.dispose();
        return;
      }
      host.appendChild(canvas);
      const size = () => scene.resize(host.clientWidth, host.clientHeight);
      size();
      const sizes = new ResizeObserver(size);
      sizes.observe(host);
      let onScreen = true;
      const run = () => (onScreen && !document.hidden ? scene.resume() : scene.pause());
      const seen = new IntersectionObserver((entries) => {
        onScreen = entries.at(-1)!.isIntersecting;
        run();
      });
      seen.observe(host);
      document.addEventListener('visibilitychange', run);
      canvas.addEventListener('webglcontextlost', remove);
      undo.push(() => {
        sizes.disconnect();
        seen.disconnect();
        document.removeEventListener('visibilitychange', run);
        canvas.removeEventListener('webglcontextlost', remove);
        scene.dispose();
        canvas.remove();
      });
      setLive(true);
    };

    const near = new IntersectionObserver(
      (entries) => {
        // (a window so tall that nothing scrolls shows the figure at once)
        const waiting = page.scrollTop === 0 && page.scrollHeight - page.clientHeight > 4;
        if (begun || waiting || entries.at(-1)!.intersectionRatio < SHOWN) return;
        begun = true;
        near.disconnect();
        void afterFirstPaint()
          .then(() => inLine(build))
          .catch((error: unknown) => console.warn('[start] the stage stays a drawing:', error));
      },
      { root: page, threshold: [SHOWN, 0.5, 0.75, 1] },
    );
    near.observe(host);
    // Already in view before the first scroll: the observer has nothing new to say then.
    const onScroll = () => {
      page.removeEventListener('scroll', onScroll);
      near.unobserve(host);
      if (!begun) near.observe(host);
    };
    page.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      over = true;
      near.disconnect();
      page.removeEventListener('scroll', onScroll);
      remove();
    };
  }, [still]);

  return (
    <figure className="st-fig" data-slot="start-stage">
      <div ref={frame} className="st-stage">
        <img src={stageDrawing} width={360} height={202} loading="lazy" decoding="async" alt="The stage: a small cinema, set for tonight's film" />
      </div>
      <figcaption>
        <Kicker as="span">{live ? 'The stage · Drag to turn' : 'The stage'}</Kicker>
        {live && <Icon name="retry" size={14} />}
      </figcaption>
    </figure>
  );
}

export { StageFigure };
