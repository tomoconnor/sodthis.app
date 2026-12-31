import { COLORS, type ColorName } from '../sim';

export type Rgb = readonly [number, number, number];

const SAND: Record<ColorName, Rgb> = {
  clay: [201, 88, 58],
  ochre: [226, 170, 62],
  moss: [106, 152, 84],
  slate: [88, 128, 172],
  plum: [142, 84, 128],
  chalk: [236, 228, 210],
};

export const BOARD = {
  frame: '#cfc2ac',
  frameEdge: '#b5a68d',
  floor: '#4f473f',
  floorMark: '#625950',
  tray: '#352f2a',
  trayFloor: '#e3d8c4',
};

export const SHADES = 8;

/** Base colour for a sand byte (1-based, as stored in the sim). */
export const rgb = (color: number): Rgb => SAND[COLORS[color - 1]];

export function css(color: number, brightness = 1, alpha = 1): string {
  const [r, g, b] = rgb(color).map((v) => Math.min(255, Math.round(v * brightness)));
  return `rgb(${r} ${g} ${b} / ${alpha})`;
}

/** Brightness of shade 0..SHADES-1, spread evenly around 1. */
export const shade = (i: number): number => 0.9 + (0.2 * i) / (SHADES - 1);

/** How much a colour-blind symbol darkens the grains it covers. */
const MARK = 0.62;

/** Offset into PIXELS of the marked half. */
export const MARKED = (COLORS.length + 1) * SHADES;

/**
 * Little-endian RGBA words for ImageData, indexed by
 * `color * SHADES + shade`. The second half is the same again for marked grains.
 */
export const PIXELS: Uint32Array = (() => {
  const half = MARKED;
  const out = new Uint32Array(half * 2);
  for (let c = 1; c <= COLORS.length; c++) {
    for (let i = 0; i < SHADES; i++) {
      for (const [offset, scale] of [
        [0, 1],
        [half, MARK],
      ]) {
        const [r, g, b] = rgb(c).map((v) => Math.min(255, Math.round(v * shade(i) * scale)));
        out[offset + c * SHADES + i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
      }
    }
  }
  return out;
})();
