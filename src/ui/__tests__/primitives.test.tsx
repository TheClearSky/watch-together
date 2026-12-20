/**
 * The primitives: the pure helpers behind them (squeeze, initial, numeral fill, seed → plate) and the static
 * markup of the two components whose output carries meaning (Stamp's plate, RemoteMark's holder / non-holder).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { squeezeFor, squeezeMargin } from '../squeeze';
import { clampFill, fillPercent, knockFill, progressFill } from '../numeralFill';
import { PLATES, initialOf, newFaceSeed, plateFor, plateForSeed, seedFromId } from '../stampModel';
import { Stamp } from '../Stamp';
import { RemoteMark } from '../RemoteMark';
import { ICON_NAMES } from '../icons';

describe('the title squeeze by size', () => {
  it('is .76 at 40 px and above (the ladder: 46, 48, 112)', () => {
    for (const px of [40, 46, 48, 112]) expect(squeezeFor(px)).toBe(0.76);
  });
  it('is .86 from 22 to 39 px (22, 30, 39.9)', () => {
    for (const px of [22, 30, 39.9]) expect(squeezeFor(px)).toBe(0.86);
  });
  it('never squeezes below 22 px, nor a size it cannot read', () => {
    for (const px of [21.9, 18, 15, 11, 0, -4, Number.NaN, Number.POSITIVE_INFINITY]) expect(squeezeFor(px)).toBe(1);
  });
  it('collapses the layout box by what the squeeze took away', () => {
    expect(squeezeMargin(1000, 0.76)).toBe(-240);
    expect(squeezeMargin(200, 0.86)).toBe(-28);
    expect(squeezeMargin(123.4, 0.76)).toBe(-29.6);
    expect(squeezeMargin(500, 1)).toBe(0);
    expect(squeezeMargin(0, 0.76)).toBe(0);
    expect(squeezeMargin(Number.NaN, 0.76)).toBe(0);
  });
});

describe('the initial printed on a stamp', () => {
  it('is the first letter, in capitals', () => {
    expect(initialOf('Dev')).toBe('D');
    expect(initialOf('asha')).toBe('A');
    expect(initialOf('  ravi ')).toBe('R');
    expect(initialOf('émile')).toBe('É');
    expect(initialOf('Émile')).toBe('É'); // decomposed: one printed mark
    expect(initialOf('2pac')).toBe('2');
  });
  it('skips emoji, symbols and punctuation', () => {
    expect(initialOf('🎬 Ravi')).toBe('R');
    expect(initialOf('👩‍👩‍👧 Meera')).toBe('M');
    expect(initialOf('"Asha"')).toBe('A');
    expect(initialOf('🇮🇳 India')).toBe('I');
    expect(initialOf('1️⃣ Ravi')).toBe('R'); // a keycap emoji is a digit in disguise
  });
  it('keeps a whole grapheme in scripts without case', () => {
    expect(initialOf('मीरा')).toBe('मी');
    expect(initialOf('さくら')).toBe('さ');
    expect(initialOf('明美')).toBe('明');
    expect(initialOf('علي')).toBe('ع');
    expect(initialOf('Ωmega')).toBe('Ω');
    expect(initialOf('ßen')).toBe('ß'); // upper-casing would print two letters (SS)
  });
  it('is null for an empty, blank, emoji-only or symbol-only name (the stamp prints its diamond)', () => {
    for (const name of ['', '   ', null, undefined, '🎬', '🎬🍿', '★ ★', '...']) expect(initialOf(name)).toBeNull();
  });
});

describe('the numeral fill', () => {
  it('is the film progress in the band (36.6 % at 0:41:12 of 1:52:30)', () => {
    const fill = progressFill(41 * 60 + 12, 60 * 60 + 52 * 60 + 30);
    expect(fillPercent(fill)).toBe('36.6%');
  });
  it('is the knock age over a minute, full and held at 60 s', () => {
    expect(fillPercent(knockFill(23))).toBe('38.3%');
    expect(knockFill(0)).toBe(0);
    expect(knockFill(60)).toBe(1);
    expect(knockFill(150)).toBe(1);
    expect(knockFill(30, 0)).toBe(0);
  });
  it('fills nothing for an unknown duration and clamps to 0..1', () => {
    expect(progressFill(10, 0)).toBe(0);
    expect(progressFill(10, Number.NaN)).toBe(0);
    expect(progressFill(200, 100)).toBe(1);
    expect(progressFill(-5, 100)).toBe(0);
    expect(clampFill(Number.NaN)).toBe(0);
    expect(fillPercent(0)).toBe('0%');
    expect(fillPercent(1)).toBe('100%');
    expect(fillPercent(2)).toBe('100%');
  });
});

describe('the engraved plate a seed picks', () => {
  it('has six plates', () => {
    expect(PLATES).toHaveLength(6);
    expect(new Set(PLATES).size).toBe(6);
  });
  it('is deterministic, and every plate is reachable from the seed range', () => {
    const seen = new Set<string>();
    let unstable = 0;
    for (let seed = 0; seed < 65536; seed += 1) {
      if (plateForSeed(seed) !== plateForSeed(seed)) unstable += 1;
      seen.add(plateForSeed(seed));
    }
    expect(unstable).toBe(0);
    expect([...seen].sort()).toEqual([...PLATES].sort());
  });
  it('differs between consecutive seeds', () => {
    for (let seed = 0; seed < 1000; seed += 1) expect(plateForSeed(seed)).not.toBe(plateForSeed(seed + 1));
  });
  it('reads odd seeds safely', () => {
    expect(PLATES).toContain(plateForSeed(-7));
    expect(PLATES).toContain(plateForSeed(3.9));
    expect(plateForSeed(Number.NaN)).toBe(PLATES[0]);
  });
  it('without a picked seed comes from the member id, the same for everyone', () => {
    expect(plateFor(undefined, 'm_7f3a')).toBe(plateFor(undefined, 'm_7f3a'));
    expect(plateFor(undefined, 'm_7f3a')).toBe(plateForSeed(seedFromId('m_7f3a')));
    expect(plateFor(48211, 'm_7f3a')).toBe(plateForSeed(48211));
    expect(seedFromId('m_7f3a')).toBeGreaterThanOrEqual(0);
    expect(seedFromId('m_7f3a')).toBeLessThan(65536);
  });
  it('NEW FACE always lands on a different plate', () => {
    let state = 0.123;
    const random = () => {
      state = (state * 9301 + 0.49297) % 1;
      return state;
    };
    for (let seed = 0; seed < 300; seed += 7) {
      const next = newFaceSeed(seed, random);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThan(65536);
      expect(plateForSeed(next)).not.toBe(plateForSeed(seed));
    }
    // a random source stuck on the same plate still moves on
    expect(plateForSeed(newFaceSeed(6, () => 0))).not.toBe(plateForSeed(6));
    expect(newFaceSeed(undefined, () => 0.5)).toBe(32768);
  });
});

describe('Stamp markup', () => {
  it('prints the initial on the seed’s plate', () => {
    const html = renderToStaticMarkup(<Stamp name="asha" seed={48211} size="md" />);
    expect(html).toContain(`data-plate="${plateForSeed(48211)}"`);
    expect(html).toContain('>A<');
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('wt-pstw--md');
  });
  it('prints the diamond for an emoji-only name, and no plate when hollow', () => {
    expect(renderToStaticMarkup(<Stamp name="🎬" />)).toContain('wt-pst-d');
    expect(renderToStaticMarkup(<Stamp name="Meera" hollow />)).not.toContain('data-plate');
  });
  it('prints an initial of joined letters smaller, so that it stays inside the frame', () => {
    expect(renderToStaticMarkup(<Stamp name="ज्योत्स्ना" />)).toContain('wt-pst-i--wide');
    for (const name of ['Asha', 'मीनाक्षी', 'É']) expect(renderToStaticMarkup(<Stamp name={name} />)).not.toContain('wt-pst-i--wide');
  });
  it('stands alone with a label', () => {
    expect(renderToStaticMarkup(<Stamp name="Dev" label="Dev, the owner" owner />)).toContain('role="img" aria-label="Dev, the owner"');
  });
});

describe('RemoteMark markup', () => {
  it('renders the plain name for everyone but the holder', () => {
    expect(renderToStaticMarkup(<RemoteMark context="line" holder={false}><span>RAVI</span></RemoteMark>)).toBe('<span>RAVI</span>');
  });
  it('engraves the holder and sets the credit as real text', () => {
    for (const context of ['line', 'strip', 'cast', 'dark-line'] as const) {
      const html = renderToStaticMarkup(<RemoteMark context={context} holder><span>ASHA</span></RemoteMark>);
      expect(html).toContain(`wt-rm--${context}`);
      expect(html).toContain('<span class="wt-rm-name"><span>ASHA</span></span>');
      expect(html).toContain('has the remote');
      expect(html).not.toContain('wt-rm--handover'); // never on mount
    }
  });
  it('sets the credit in two lines on a card and none in chat', () => {
    expect(renderToStaticMarkup(<RemoteMark context="card" holder>Asha</RemoteMark>)).toMatch(/has the<\/span> <span class="wt-rm-k">remote/);
    expect(renderToStaticMarkup(<RemoteMark context="chat" holder>Asha</RemoteMark>)).not.toContain('wt-rm-k');
  });
});

describe('the icon set', () => {
  it('carries the design sprite’s drawings', () => {
    expect(ICON_NAMES.length).toBeGreaterThanOrEqual(60);
    for (const name of ['play', 'pause', 'projector', 'remote', 'chev', 'close', 'hand', 'dice', 'pencil']) expect(ICON_NAMES).toContain(name);
  });
});
