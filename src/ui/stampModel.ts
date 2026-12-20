/**
 * The postage stamp's data: the initial printed on the plate, and the engraved plate a person's
 * saved avatar seed picks. Pure helpers; Stamp.tsx draws them.
 *
 * The seed is today's avatar seed (0-65535, `social/Avatar.tsx`), which already travels with the name in the
 * protocol's `avatar` field: no protocol change. Without a picked seed the plate comes from the member id, the
 * same way today's faces do, so everyone sees the same stamp for the same person.
 */

/** The six engraved plates, in seed order. Ids are FROZEN once shipped: a saved seed must keep its plate. */
export const PLATES = ['guilloche', 'crosshatch', 'hatch', 'rings', 'rays', 'lines'] as const;
export type Plate = (typeof PLATES)[number];

/** The plate a seed prints. Deterministic; consecutive seeds always differ; every plate is reachable. */
export function plateForSeed(seed: number): Plate {
  const whole = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) : 0;
  return PLATES[whole % PLATES.length];
}

/** FNV-1a over UTF-16 units into 0-65535: the same hash `social/Avatar.tsx` uses for a member's default face. */
export function seedFromId(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 65536;
}

/** The plate for a person: their picked seed, else one derived from their member id. */
export function plateFor(avatar: number | undefined, memberId: string): Plate {
  return plateForSeed(avatar ?? seedFromId(memberId));
}

/**
 * NEW FACE: a fresh random seed whose plate differs from the current one, so the stamp visibly changes.
 * `random` returns 0..1 (Math.random in the app, a fixed sequence in tests).
 */
export function newFaceSeed(current: number | undefined, random: () => number = Math.random): number {
  const before = current === undefined ? undefined : plateForSeed(current);
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const seed = Math.floor(clamp01(random()) * 65536) % 65536;
    if (plateForSeed(seed) !== before) return seed;
  }
  // a stuck random source: step to the next plate deterministically
  const base = current ?? 0;
  return (base + 1) % 65536;
}

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(Math.max(value, 0), 0.9999999) : 0;
}

const segmenter: Intl.Segmenter | null =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function graphemes(text: string): string[] {
  if (segmenter) return Array.from(segmenter.segment(text), (part) => part.segment);
  return Array.from(text);
}

const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;
const EMOJI = /\p{Extended_Pictographic}|\u{FE0F}|\u{20E3}/u;

/**
 * The initial printed on a stamp: the first letter or digit of the name, as one whole grapheme (so `दीपक` gives
 * `दी`, a decomposed `É` stays one mark), upper-cased where the script has case. Emoji, symbols and punctuation are
 * skipped (no emoji on the stamp, V-2): `🎬 Ravi` gives `R`. An empty, emoji-only or symbol-only name gives `null`,
 * and the stamp prints its diamond instead.
 */
export function initialOf(name: string | null | undefined): string | null {
  if (!name) return null;
  for (const grapheme of graphemes(name.normalize('NFC'))) {
    if (!LETTER_OR_DIGIT.test(grapheme)) continue;
    if (EMOJI.test(grapheme)) continue; // a keycap emoji (1️⃣) is a digit + VS16 + U+20E3
    // not toLocaleUpperCase: every peer must print the same initial whatever its own locale
    const upper = grapheme.toUpperCase();
    // ß → SS and the like would print two letters: keep the grapheme as written then
    return graphemes(upper).length === 1 ? upper : grapheme;
  }
  return null;
}
