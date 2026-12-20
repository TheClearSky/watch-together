/**
 * Canvas-painted textures for the cinema scene. Nothing is loaded from a
 * file: every texture is drawn here, from a seeded random sequence, so the
 * scene looks the same on every visit.
 */

import * as THREE from 'three';
import { breathe } from './breathe';

/** A small deterministic PRNG (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d', { willReadFrequently: true }); // grain() reads every one back
  if (!context) throw new Error('2D canvas unavailable');
  return { element, context };
}

function colorTexture(element: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function dataTexture(element: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(element);
  texture.anisotropy = anisotropy;
  return texture;
}

/** Per-pixel grain over the whole canvas (±amount, grey). */
/** Pixels of grain laid between two breaths. */
const STRIP = 1 << 16;

async function grain(context: CanvasRenderingContext2D, width: number, height: number, amount: number, random: () => number) {
  const image = context.getImageData(0, 0, width, height);
  const data = image.data;
  for (let from = 0; from < data.length; from += STRIP * 4) {
    await breathe();
    for (let i = from; i < Math.min(data.length, from + STRIP * 4); i += 4) {
      const n = (random() - 0.5) * 2 * amount;
      data[i] = Math.max(0, Math.min(255, data[i] + n));
      data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
      data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
    }
  }
  context.putImageData(image, 0, 0);
  await breathe();
}

// ── brushed aluminium (reel flanges) ────────────────────────────────────

/**
 * A disc of spun aluminium seen face-on: UV (0.5, 0.5) is the centre.
 *  - map: cool silver, faint fingerprints and darker handling wear, a few
 *    fine scratches;
 *  - roughnessMap: concentric lathe rings (each radius its own roughness).
 */
export async function brushedDiscTextures(anisotropy: number) {
  const size = 512;
  const half = size / 2;
  const random = seeded(71);

  const color = canvas(size, size);
  const c = color.context;
  const base = c.createRadialGradient(half, half, 0, half, half, half);
  base.addColorStop(0, '#c6c8d2');
  base.addColorStop(0.7, '#b6b9c6');
  base.addColorStop(1, '#9da1b2');
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  // Concentric tone variation (the lathe).
  for (let r = 4; r < half; r += 1 + random() * 3) {
    const shade = random() < 0.5 ? 255 : 0;
    c.strokeStyle = `rgba(${shade},${shade},${shade},${0.015 + random() * 0.04})`;
    c.lineWidth = 1 + random() * 1.5;
    c.beginPath();
    c.arc(half, half, r, 0, Math.PI * 2);
    c.stroke();
  }
  // Handling wear: soft dark blotches near the rim, where hands hold a reel.
  for (let i = 0; i < 26; i++) {
    const angle = random() * Math.PI * 2;
    const r = half * (0.55 + random() * 0.42);
    const x = half + Math.cos(angle) * r;
    const y = half + Math.sin(angle) * r;
    const radius = 10 + random() * 35;
    const blotch = c.createRadialGradient(x, y, 0, x, y, radius);
    blotch.addColorStop(0, `rgba(24,26,52,${0.05 + random() * 0.08})`);
    blotch.addColorStop(1, 'rgba(24,26,52,0)');
    c.fillStyle = blotch;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  // Fine scratches: short, mostly following the circles.
  for (let i = 0; i < 160; i++) {
    const angle = random() * Math.PI * 2;
    const r = half * (0.25 + random() * 0.72);
    const span = (0.02 + random() * 0.12) * (random() < 0.15 ? 3 : 1);
    c.strokeStyle = random() < 0.6 ? `rgba(248,249,255,${0.12 + random() * 0.2})` : `rgba(22,24,40,${0.08 + random() * 0.12})`;
    c.lineWidth = 0.6 + random() * 0.8;
    c.beginPath();
    const wobble = (random() - 0.5) * 0.08;
    c.arc(half, half, r, angle, angle + span);
    if (random() < 0.25) c.lineTo(half + Math.cos(angle + span + wobble) * r * 0.96, half + Math.sin(angle + span + wobble) * r * 0.96);
    c.stroke();
  }
  await grain(c, size, size, 6, random);

  await breathe();
  const rough = canvas(size, size);
  const r2 = rough.context;
  r2.fillStyle = 'rgb(82,82,82)';
  r2.fillRect(0, 0, size, size);
  for (let r = 2; r < half; r += 1 + random() * 2.5) {
    const g = 60 + random() * 60;
    r2.strokeStyle = `rgba(${g | 0},${g | 0},${g | 0},0.55)`;
    r2.lineWidth = 1 + random() * 2;
    r2.beginPath();
    r2.arc(half, half, r, 0, Math.PI * 2);
    r2.stroke();
  }
  // Wear is a little rougher.
  for (let i = 0; i < 18; i++) {
    const angle = random() * Math.PI * 2;
    const r = half * (0.6 + random() * 0.38);
    const x = half + Math.cos(angle) * r;
    const y = half + Math.sin(angle) * r;
    const radius = 15 + random() * 30;
    const blotch = r2.createRadialGradient(x, y, 0, x, y, radius);
    blotch.addColorStop(0, 'rgba(170,170,170,0.35)');
    blotch.addColorStop(1, 'rgba(170,170,170,0)');
    r2.fillStyle = blotch;
    r2.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  return {
    map: colorTexture(color.element, anisotropy),
    roughnessMap: dataTexture(rough.element, anisotropy),
  };
}

// ── wound film (the face of the film pack on the reel) ──────────────────

/** Concentric windings of film, navy to near black, UV centre (0.5, 0.5). */
export async function windingTextures(anisotropy: number, innerFraction: number) {
  const size = 512;
  const half = size / 2;
  const random = seeded(23);
  const color = canvas(size, size);
  const c = color.context;
  c.fillStyle = '#0a0b1c';
  c.fillRect(0, 0, size, size);
  for (let r = innerFraction * half; r < half; r += 0.7 + random() * 1.6) {
    const t = random();
    const tone = t < 0.15 ? [58, 64, 120] : t < 0.55 ? [28, 31, 66] : [14, 15, 34];
    c.strokeStyle = `rgba(${tone[0]},${tone[1]},${tone[2]},${0.55 + random() * 0.45})`;
    c.lineWidth = 0.8 + random() * 1.4;
    c.beginPath();
    c.arc(half, half, r, 0, Math.PI * 2);
    c.stroke();
  }
  // A couple of lighter leader bands (spliced sections).
  for (const fraction of [0.58, 0.83]) {
    c.strokeStyle = 'rgba(120,130,190,0.5)';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(half, half, fraction * half, 0, Math.PI * 2);
    c.stroke();
  }
  const rough = canvas(size, size);
  const r2 = rough.context;
  r2.fillStyle = 'rgb(70,70,70)';
  r2.fillRect(0, 0, size, size);
  for (let r = innerFraction * half; r < half; r += 1 + random() * 3) {
    const g = 40 + random() * 70;
    r2.strokeStyle = `rgb(${g | 0},${g | 0},${g | 0})`;
    r2.lineWidth = 1;
    r2.beginPath();
    r2.arc(half, half, r, 0, Math.PI * 2);
    r2.stroke();
  }
  return { map: colorTexture(color.element, anisotropy), roughnessMap: dataTexture(rough.element, anisotropy) };
}

// ── the film strip ──────────────────────────────────────────────────────

/** Strip texture layout: u runs ALONG the film, v ACROSS it. */
export const FILM = {
  /** Canvas length in px (12 frames). */
  length: 1920,
  across: 256,
  framePitch: 160,
  /** Length of one texture repeat in units of the film's width. */
  get repeatInWidths() {
    return this.length / this.across;
  },
};

/** One frame of a short sequence: the moon rising over dark hills, a line of lanterns walking along them. */
function paintFrame(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, index: number, random: () => number) {
  c.save();
  c.beginPath();
  c.rect(x, y, w, h);
  c.clip();
  const sky = c.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#070a2c');
  sky.addColorStop(0.7, '#27307c');
  sky.addColorStop(1, '#39439a');
  c.fillStyle = sky;
  c.fillRect(x, y, w, h);
  for (let i = 0; i < 14; i++) {
    c.fillStyle = `rgba(226,232,255,${0.3 + random() * 0.5})`;
    c.fillRect(x + random() * w, y + random() * h * 0.5, 1.2, 1.2);
  }
  // The moon rises a little each frame.
  const moonX = x + w * 0.68;
  const moonY = y + h * (0.46 - (index / 11) * 0.2);
  const glow = c.createRadialGradient(moonX, moonY, 0, moonX, moonY, h * 0.5);
  glow.addColorStop(0, 'rgba(236,240,255,0.8)');
  glow.addColorStop(0.3, 'rgba(160,172,240,0.35)');
  glow.addColorStop(1, 'rgba(120,134,220,0)');
  c.fillStyle = glow;
  c.fillRect(x, y, w, h);
  c.fillStyle = '#f7f6ee';
  c.beginPath();
  c.arc(moonX, moonY, h * 0.12, 0, Math.PI * 2);
  c.fill();
  // Two ridges.
  for (const [top, fill] of [
    [0.66, '#141a52'],
    [0.8, '#060820'],
  ] as const) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(x, y + h * (top + 0.06));
    c.quadraticCurveTo(x + w * 0.3, y + h * (top - 0.1), x + w * 0.62, y + h * (top + 0.04));
    c.quadraticCurveTo(x + w * 0.82, y + h * (top + 0.1), x + w, y + h * top);
    c.lineTo(x + w, y + h);
    c.lineTo(x, y + h);
    c.fill();
  }
  // The lanterns, a step further each frame.
  for (let i = 0; i < 5; i++) {
    const lx = x + w * (0.1 + i * 0.1 + index * 0.012);
    const ly = y + h * (0.74 - i * 0.02);
    const flame = c.createRadialGradient(lx, ly, 0, lx, ly, h * 0.07);
    flame.addColorStop(0, 'rgba(255,242,208,1)');
    flame.addColorStop(0.35, 'rgba(255,232,180,0.6)');
    flame.addColorStop(1, 'rgba(255,232,180,0)');
    c.fillStyle = flame;
    c.fillRect(lx - h * 0.07, ly - h * 0.07, h * 0.14, h * 0.14);
  }
  c.restore();
}

/**
 * map: film base, frame lines and the (darker) pictures;
 * emissiveMap: the pictures alone, so the frames glow as if lit from behind;
 * alphaMap: white with black sprocket holes (alphaTest cuts them out).
 */
export async function filmStripTextures(anisotropy: number) {
  const { length, across, framePitch } = FILM;
  const random = seeded(5);
  const color = canvas(length, across);
  const glow = canvas(length, across);
  const alpha = canvas(length, across);
  const c = color.context;
  const g = glow.context;
  const a = alpha.context;

  c.fillStyle = '#0d0f24';
  c.fillRect(0, 0, length, across);
  g.fillStyle = '#000';
  g.fillRect(0, 0, length, across);
  a.fillStyle = '#fff';
  a.fillRect(0, 0, length, across);

  // Perforations: 4 per frame, both edges, rounded rectangles.
  const perfPitch = framePitch / 4;
  const perfLong = perfPitch * 0.52;
  const perfAcross = 24;
  const perfInset = 12;
  const roundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };
  for (let i = 0; i < length / perfPitch; i++) {
    const x = i * perfPitch + (perfPitch - perfLong) / 2;
    for (const y of [perfInset, across - perfInset - perfAcross]) {
      a.fillStyle = '#000';
      roundRect(a, x, y, perfLong, perfAcross, 5);
      // A thin bright lip around each hole on the colour map.
      c.fillStyle = 'rgba(120,128,180,0.55)';
      roundRect(c, x - 1.5, y - 1.5, perfLong + 3, perfAcross + 3, 6);
    }
  }

  // Frames.
  const imageTop = perfInset * 2 + perfAcross + 4;
  const imageHeight = across - imageTop * 2;
  const imageLength = framePitch - 22;
  for (let f = 0; f < length / framePitch; f++) {
    const x = f * framePitch + 11;
    c.fillStyle = '#030410';
    c.fillRect(x - 3, imageTop - 3, imageLength + 6, imageHeight + 6);
    paintFrame(g, x, imageTop, imageLength, imageHeight, f, random);
    // The picture on the base is the same image, much darker.
    c.save();
    c.globalAlpha = 0.55;
    c.drawImage(glow.element, x, imageTop, imageLength, imageHeight, x, imageTop, imageLength, imageHeight);
    c.restore();
    // Edge print: frame numbers in the margin.
    c.fillStyle = 'rgba(206,212,244,0.75)';
    c.font = '600 12px "Barlow Condensed", sans-serif';
    c.fillText(`${(f + 17) % 100}`.padStart(2, '0') + ' >', x + 8, across - 3);
    c.fillText('SAFETY  FILM', x + 64, 10);
  }
  await breathe();
  // Scratches and dust along the run (a projected print, not a new one).
  for (let i = 0; i < 70; i++) {
    const x = random() * length;
    c.strokeStyle = `rgba(214,220,250,${0.05 + random() * 0.12})`;
    c.lineWidth = 0.7;
    c.beginPath();
    c.moveTo(x, imageTop + random() * imageHeight * 0.4);
    c.lineTo(x + (random() - 0.5) * 30, imageTop + imageHeight * (0.6 + random() * 0.4));
    c.stroke();
  }
  // Pictures glow, the dark frame lines and perforation zones do not.
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = '#fff';
  g.fillRect(0, imageTop, length, imageHeight);
  await grain(c, length, across, 5, random);

  const map = colorTexture(color.element, anisotropy);
  const emissiveMap = colorTexture(glow.element, anisotropy);
  const alphaMap = dataTexture(alpha.element, anisotropy);
  for (const texture of [map, emissiveMap, alphaMap]) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  }
  return { map, emissiveMap, alphaMap };
}

// ── popcorn bucket (striped paper) ──────────────────────────────────────

/** u wraps around the bucket, v runs up it. */
export async function bucketTextures(anisotropy: number) {
  const width = 1024;
  const height = 512;
  const random = seeded(9);
  const color = canvas(width, height);
  const c = color.context;
  const stripes = 14;
  const stripe = width / stripes;
  for (let i = 0; i < stripes; i++) {
    c.fillStyle = i % 2 === 0 ? '#11153f' : '#efece3';
    c.fillRect(i * stripe, 0, stripe + 1, height);
  }
  // The ink bleeds a hair into the paper.
  for (let i = 0; i < stripes; i += 2) {
    for (const edge of [i * stripe, (i + 1) * stripe]) {
      const bleed = c.createLinearGradient(edge - 2, 0, edge + 2, 0);
      bleed.addColorStop(0, 'rgba(17,21,63,0)');
      bleed.addColorStop(0.5, 'rgba(17,21,63,0.35)');
      bleed.addColorStop(1, 'rgba(17,21,63,0)');
      c.fillStyle = bleed;
      c.fillRect(edge - 2, 0, 4, height);
    }
  }
  // The band: ink with two gold hairlines and the word in paper white.
  const bandTop = height * 0.38;
  const bandHeight = height * 0.2;
  c.fillStyle = '#05041a';
  c.fillRect(0, bandTop, width, bandHeight);
  c.fillStyle = '#d9a93c';
  for (const y of [bandTop + 6, bandTop + bandHeight - 8]) c.fillRect(0, y, width, 2);
  c.font = `800 ${Math.round(bandHeight * 0.5)}px "Shippori Mincho B1", serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#f4f1e8';
  for (let k = 0; k < 3; k++) c.fillText('Popcorn', (k + 0.5) * (width / 3), bandTop + bandHeight / 2 + 2);
  // A gold hairline near the top and the bottom edge.
  c.fillStyle = '#d9a93c';
  c.fillRect(0, height * 0.035, width, 2);
  c.fillRect(0, height * 0.94, width, 2);
  await grain(c, width, height, 7, random);

  // Roughness + metalness: paper is matte; the gold ink is a metallic foil.
  await breathe();
  const rough = canvas(width, height);
  const metal = canvas(width, height);
  const r2 = rough.context;
  const m2 = metal.context;
  r2.fillStyle = 'rgb(165,165,165)';
  r2.fillRect(0, 0, width, height);
  m2.fillStyle = '#000';
  m2.fillRect(0, 0, width, height);
  const foil = (ctx: CanvasRenderingContext2D, fill: string) => {
    ctx.fillStyle = fill;
    for (const y of [bandTop + 6, bandTop + bandHeight - 8]) ctx.fillRect(0, y, width, 2);
    ctx.fillRect(0, height * 0.035, width, 2);
    ctx.fillRect(0, height * 0.94, width, 2);
  };
  foil(r2, 'rgb(80,80,80)');
  foil(m2, '#fff');
  await breathe();
  await grain(r2, width, height, 22, random);

  const map = colorTexture(color.element, anisotropy);
  const roughnessMap = dataTexture(rough.element, anisotropy);
  const metalnessMap = dataTexture(metal.element, anisotropy);
  for (const texture of [map, roughnessMap, metalnessMap]) texture.wrapS = THREE.RepeatWrapping;
  return { map, roughnessMap, metalnessMap };
}

// ── ticket stubs ────────────────────────────────────────────────────────

export async function ticketTexture(anisotropy: number, variant: 'navy' | 'paper', serial: number): Promise<THREE.CanvasTexture> {
  const width = 512;
  const height = 224;
  const random = seeded(serial);
  const { element, context: c } = canvas(width, height);
  const paper = variant === 'navy' ? '#11153f' : '#efece3';
  const ink = variant === 'navy' ? '#f4f1e8' : '#0b0a08';
  c.fillStyle = paper;
  c.fillRect(0, 0, width, height);
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.strokeRect(14, 14, width - 28, height - 28);
  c.lineWidth = 1;
  c.strokeRect(22, 22, width - 44, height - 44);
  // Stub perforation.
  c.fillStyle = variant === 'navy' ? 'rgba(2,3,16,0.6)' : 'rgba(30,32,56,0.4)';
  for (let y = 18; y < height - 14; y += 12) {
    c.beginPath();
    c.arc(width * 0.74, y, 2.2, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '800 54px "Shippori Mincho B1", serif';
  c.fillText('ADMIT', width * 0.37, height * 0.38);
  c.fillText('ONE', width * 0.37, height * 0.66);
  c.font = '700 20px "Barlow Condensed", sans-serif';
  c.save();
  c.translate(width * 0.87, height / 2);
  c.rotate(-Math.PI / 2);
  c.fillText(`Nº ${String(serial * 7919).slice(0, 6)}`, 0, 0);
  c.restore();
  c.fillRect(width * 0.27, height * 0.86, width * 0.2, 2);
  await grain(c, width, height, 9, random);
  return colorTexture(element, anisotropy);
}

// ── floor ───────────────────────────────────────────────────────────────

/** Large soft roughness variation so the glossy floor's highlight breaks up. */
export async function floorRoughness(anisotropy: number): Promise<THREE.CanvasTexture> {
  const size = 512;
  const random = seeded(41);
  const { element, context: c } = canvas(size, size);
  c.fillStyle = 'rgb(110,110,110)';
  c.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = 30 + random() * 110;
    const g = random() < 0.5 ? 70 : 170;
    for (const [ox, oy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
      const blob = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      blob.addColorStop(0, `rgba(${g},${g},${g},0.22)`);
      blob.addColorStop(1, `rgba(${g},${g},${g},0)`);
      c.fillStyle = blob;
      c.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  await grain(c, size, size, 10, random);
  const texture = dataTexture(element, anisotropy);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/**
 * White in the middle, black from `outer` outwards (fractions of the
 * texture's half-size), with a long smooth falloff: multiplies the floor's
 * colour, clearcoat and specular so the stage dissolves into the dark
 * instead of ending at the spotlight's rim.
 */
export function radialFade(inner: number, outer: number): THREE.CanvasTexture {
  const size = 512;
  const { element, context: c } = canvas(size, size);
  c.fillStyle = '#000';
  c.fillRect(0, 0, size, size);
  const gradient = c.createRadialGradient(size / 2, size / 2, inner * (size / 2), size / 2, size / 2, outer * (size / 2));
  for (let k = 0; k <= 8; k++) {
    const x = k / 8;
    const v = Math.round(255 * Math.pow(1 - x * x * (3 - 2 * x), 1.4));
    gradient.addColorStop(x, `rgb(${v},${v},${v})`);
  }
  c.fillStyle = gradient;
  c.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(element);
}
