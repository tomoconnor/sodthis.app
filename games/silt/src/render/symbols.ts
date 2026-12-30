import { COLORS, type ColorName } from '../sim';

/** One small picture per colour, for telling sand apart without relying on hue. */
const ART: Record<ColorName, readonly string[]> = {
  clay: ['...#...', '...#...', '..###..', '..###..', '.#####.', '.#####.', '#######'],
  ochre: ['..###..', '.#...#.', '#.....#', '#.....#', '#.....#', '.#...#.', '..###..'],
  moss: ['..###..', '..###..', '#######', '#######', '#######', '..###..', '..###..'],
  slate: ['#######', '#######', '.......', '.......', '.......', '#######', '#######'],
  plum: ['...#...', '..###..', '.#####.', '#######', '.#####.', '..###..', '...#...'],
  chalk: ['##...##', '###.###', '.#####.', '..###..', '.#####.', '###.###', '##...##'],
};

export const SYMBOL_SIZE = 7;
/** Symbols repeat on a grid this many grains wide: half a cell, so thin layers show whole ones. */
const TILE = 9;

export function symbolAt(color: number, x: number, y: number): boolean {
  return ART[COLORS[color - 1]][y]?.[x] === '#';
}

/** 1 where a symbol marks the sand at (x mod TILE, y mod TILE), per colour byte. */
const TILES: readonly Uint8Array[] = [0, ...COLORS.map((_, i) => i + 1)].map((color) => {
  const tile = new Uint8Array(TILE * TILE);
  if (color === 0) return tile;
  for (let y = 0; y < SYMBOL_SIZE; y++) {
    for (let x = 0; x < SYMBOL_SIZE; x++) if (symbolAt(color, x, y)) tile[(y + 1) * TILE + x + 1] = 1;
  }
  return tile;
});

export const isMarked = (color: number, x: number, y: number): boolean =>
  TILES[color][(y % TILE) * TILE + (x % TILE)] === 1;
