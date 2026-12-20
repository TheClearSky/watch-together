/** 0 before `from`, 1 after `to`, straight in between. */
const ramp = (time: number, from: number, to: number) => Math.min(1, Math.max(0, (time - from) / (to - from)));

/** Slow start, slow end (quadratic). `x` is 0..1. */
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

/** Slower start, slower end (cubic). `x` is 0..1. */
const easeCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

/** GLSL's smoothstep. */
const smooth = (from: number, to: number, x: number) => {
  const t = ramp(x, from, to);
  return t * t * (3 - 2 * t);
};

export { ease, easeCubic, ramp, smooth };
