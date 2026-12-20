import { smooth } from './curves';

/**
 * Where the paper lanterns hang and how brightly each one glows: plain
 * arithmetic, drawn by lanterns.ts.
 *
 * They hang in the free sky of the first screen, clear of every control and
 * word, sway around their place, and light up one after another. At most
 * `LIT_SHARE` of them are ever alight: the lanterns are dealt into that many
 * hands, and a hand lights one of its lanterns at a time.
 */

type Rect = { x: number; y: number; width: number; height: number };

type Lantern = {
  x: number;
  y: number;
  /** 0 far (small, dim) to 1 near. */
  depth: number;
  /** Two numbers of its own (0..1), for its sway. */
  a: number;
  b: number;
};

/** Brightness of a lit lantern, as a share of a full flame. */
const BRIGHTNESS = 0.4;
/** The faint paper shape of an unlit one. */
const UNLIT = 0.42 * Math.sqrt(BRIGHTNESS / 0.13);
const LIT_SHARE = 0.17;
const SIZE = 1.85;
const COUNT = { wide: 60, narrow: 18 };
/** A lantern counts as lit above this share of its peak. */
const LIT_ABOVE = 0.2;

/** How far the words keep the lanterns away, px. It grows with the lanterns. */
const clearance = (narrow: boolean) => Math.round((narrow ? 22 : 30) * SIZE);

/** A repeatable run of numbers 0..1 (mulberry32, public domain). */
function dealer(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One repeatable number 0..1 for a pair of whole numbers. */
const chance = (a: number, b: number) => dealer(Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663))();

/** 1 on or beside the words, falling to 0 at `pad` px from them. */
function wordsAt(x: number, y: number, rects: readonly Rect[], pad: number): number {
  let cover = 0;
  for (const rect of rects) {
    const dx = Math.abs(x - (rect.x + rect.width / 2)) - rect.width / 2;
    const dy = Math.abs(y - (rect.y + rect.height / 2)) - rect.height / 2;
    const distance = Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
    cover = Math.max(cover, 1 - smooth(0, pad, distance));
  }
  return cover;
}

/** Hangs the lanterns, evenly but not in rows. The same page always gets the same sky. */
function hangLanterns(width: number, height: number, rects: readonly Rect[], narrow: boolean): Lantern[] {
  const pad = clearance(narrow);
  const free = (x: number, y: number) => wordsAt(x, y, rects, pad) < 0.3;
  let area = 0;
  for (let y = 4; y < height * 0.97; y += 8) for (let x = 4; x < width; x += 8) if (free(x, y)) area += 64;
  const count = narrow ? COUNT.narrow : COUNT.wide;
  const random = dealer(0x1a2b3c + count * 7 + 100);
  const lanterns: Lantern[] = [];
  // A new one must keep its distance; the distance shrinks while there is no room.
  let gap = 0.8 * Math.sqrt(area / count);
  for (let tries = 1; lanterns.length < count && tries < count * 400; tries += 1) {
    if (tries % (count * 40) === 0) gap *= 0.85;
    const x = random() * width;
    const y = random() * height * 0.97;
    if (!free(x, y) || lanterns.some((other) => (other.x - x) ** 2 + (other.y - y) ** 2 < gap * gap)) continue;
    lanterns.push({ x, y, depth: random() ** 1.6, a: random(), b: random() });
  }
  return lanterns;
}

/** How many lanterns may be lit at once. */
const handsFor = (count: number) => Math.floor(LIT_SHARE * count + 1e-9);

/** Lantern `index` of `count` at `time` (s): 0 = unlit, 1 = full. */
function glow(index: number, count: number, time: number): number {
  const hands = handsFor(count);
  if (hands < 1) return 0;
  const hand = index % hands;
  const members = Math.floor((count - 1 - hand) / hands) + 1;
  const turn = time / (4.2 + 3.4 * chance(hand, 7)) + chance(hand, 1) * 7;
  const round = Math.floor(turn);
  if (Math.floor(chance(hand, 100 + round) * members) !== Math.floor(index / hands)) return 0;
  const through = turn - round;
  return smooth(0.05, 0.3, through) * (1 - smooth(0.6, 0.95, through)) * (0.9 + 0.1 * Math.sin(time * (9 + 4 * chance(index, 3)) + index));
}

/** The slow sway around its place, px. */
function sway({ a, b }: Lantern, time: number): [number, number] {
  return [
    Math.sin(time * (0.11 + 0.05 * a) + a * 40) * 11 + Math.sin(time * (0.23 + 0.07 * b) + b * 30) * 5,
    Math.sin(time * (0.17 + 0.06 * b) + a * 21) * 8 + Math.sin(time * (0.29 + 0.05 * a) + b * 50) * 3,
  ];
}

/** The sky ends before the fold. */
const fade = (y: number, height: number) => 1 - smooth(0.72 * height, height, y);

export { BRIGHTNESS, clearance, fade, glow, handsFor, hangLanterns, LIT_ABOVE, LIT_SHARE, SIZE, sway, UNLIT, wordsAt };
export type { Lantern, Rect };
