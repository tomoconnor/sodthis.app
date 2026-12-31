import { COLORS, GRAINS_PER_CELL as G } from '../sim/constants';
import { TIERS, type BlockDef, type LevelDef, type TrayDef } from '../sim/types';

/** A level file that cannot be played as written. The message says what is wrong. */
export class LevelError extends Error {
  override readonly name = 'LevelError';
}

type Json = Record<string, unknown>;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function fail(where: string, problem: string): never {
  throw new LevelError(`${where}: ${problem}`);
}

function object(value: unknown, where: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(where, 'expected an object');
  return value as Json;
}

function list(value: unknown, where: string): unknown[] {
  if (!Array.isArray(value)) fail(where, 'expected a list');
  return value;
}

function text(value: unknown, where: string): string {
  if (typeof value !== 'string' || value === '') fail(where, 'expected some text');
  return value;
}

function integer(value: unknown, where: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    fail(where, `expected a whole number from ${min} to ${max}`);
  }
  return value;
}

function rect(o: Json, where: string, cols: number, rows: number): Rect {
  const x = integer(o.x, `${where}.x`, 0, cols - 1);
  const y = integer(o.y, `${where}.y`, 0, rows - 1);
  return {
    x,
    y,
    w: integer(o.w, `${where}.w`, 1, cols - x),
    h: integer(o.h, `${where}.h`, 1, rows - y),
  };
}

function colorByte(value: unknown, where: string): number {
  const index = (COLORS as readonly unknown[]).indexOf(value);
  if (index < 0) fail(where, `unknown colour ${JSON.stringify(value)}; use one of ${COLORS.join(', ')}`);
  return index + 1;
}

/** Converts a measurement in cells to grains. It must land exactly on a grain. */
function grains(value: unknown, where: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(where, 'expected a number of cells');
  const n = Math.round(value * G);
  if (Math.abs(n - value * G) > 1e-6) fail(where, `${value} cells is not a whole number of grains (1/${G} cell)`);
  if (n < min || n > max) fail(where, 'lies outside the tray');
  return n;
}

function parseTray(value: unknown, where: string, cols: number, rows: number): TrayDef {
  const o = object(value, where);
  const { x, y, w, h } = rect(o, where, cols, rows);
  const width = w * G;
  const height = h * G;
  const sand = new Uint8Array(width * height);
  list(o.sand, `${where}.sand`).forEach((entry, i) => {
    const at = `${where}.sand[${i}]`;
    const region = object(entry, at);
    const color = colorByte(region.color, `${at}.color`);
    const left = grains(region.x, `${at}.x`, 0, width - 1);
    const top = grains(region.y, `${at}.y`, 0, height - 1);
    const right = left + grains(region.w, `${at}.w`, 1, width - left);
    const bottom = top + grains(region.h, `${at}.h`, 1, height - top);
    for (let gy = top; gy < bottom; gy++) {
      for (let gx = left; gx < right; gx++) {
        if (sand[gy * width + gx] !== 0) fail(at, 'overlaps another sand region');
        sand[gy * width + gx] = color;
      }
    }
  });
  return { x, y, w, h, sand };
}

/**
 * Splits `total` in proportion to `areas` by largest remainder. Ties go to the
 * earlier entry, so the result depends only on the level file.
 */
export function allocate(total: number, areas: readonly number[]): number[] {
  const sum = areas.reduce((a, b) => a + b, 0);
  const shares = areas.map((area) => Math.floor((total * area) / sum));
  const spare = total - shares.reduce((a, b) => a + b, 0);
  areas
    .map((area, i) => ({ i, remainder: (total * area) % sum }))
    .sort((a, b) => b.remainder - a.remainder || a.i - b.i)
    .slice(0, spare)
    .forEach(({ i }) => shares[i]++);
  return shares;
}

/** Validates level JSON and works out block capacities. Throws LevelError. */
export function parseLevel(json: unknown): LevelDef {
  const o = object(json, 'level');
  const id = text(o.id, 'id');
  const name = text(o.name, 'name');
  const tier = TIERS.find((t) => t === o.tier) ?? fail('tier', `expected one of ${TIERS.join(', ')}`);
  const seed = integer(o.seed, 'seed', 0, 0xffffffff);
  const grid = object(o.grid, 'grid');
  const cols = integer(grid.cols, 'grid.cols', 1, 16);
  const rows = integer(grid.rows, 'grid.rows', 1, 32);

  const walls = new Uint8Array(cols * rows);
  // Which thing occupies each cell, to give useful overlap messages.
  const owner = new Array<string>(cols * rows).fill('');
  const claim = (r: Rect, who: string): void => {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        const other = owner[y * cols + x];
        if (other) fail(who, `overlaps ${other} at cell (${x}, ${y})`);
        owner[y * cols + x] = who;
      }
    }
  };

  list(o.walls, 'walls').forEach((entry, i) => {
    const where = `walls[${i}]`;
    const r = rect(object(entry, where), where, cols, rows);
    claim(r, where);
    for (let y = r.y; y < r.y + r.h; y++) walls.fill(1, y * cols + r.x, y * cols + r.x + r.w);
  });

  const trays = list(o.trays, 'trays').map((entry, i) => {
    const tray = parseTray(entry, `trays[${i}]`, cols, rows);
    claim(tray, `trays[${i}]`);
    return tray;
  });

  const shapes = list(o.blocks, 'blocks').map((entry, i) => {
    const where = `blocks[${i}]`;
    const b = object(entry, where);
    const color = colorByte(b.color, `${where}.color`);
    const r = rect(b, where, cols, rows);
    claim(r, where);
    return { color, ...r };
  });
  if (shapes.length === 0) fail('blocks', 'a level needs at least one block');

  const blocks: BlockDef[] = shapes.map((s) => ({ ...s, capacity: 0 }));
  COLORS.forEach((colorName, c) => {
    const color = c + 1;
    const total = trays.reduce((n, t) => n + t.sand.reduce((m, g) => m + (g === color ? 1 : 0), 0), 0);
    const ids = shapes.flatMap((s, i) => (s.color === color ? [i] : []));
    if (total > 0 && ids.length === 0) fail(colorName, 'has sand but no block');
    if (total === 0 && ids.length > 0) fail(colorName, 'has a block but no sand');
    if (ids.length === 0) return;
    allocate(
      total,
      ids.map((i) => shapes[i].w * shapes[i].h),
    ).forEach((capacity, n) => {
      if (capacity === 0) fail(`blocks[${ids[n]}]`, `there is too little ${colorName} sand to go round`);
      blocks[ids[n]] = { ...shapes[ids[n]], capacity };
    });
  });

  return { id, name, tier, seed, cols, rows, walls, trays, blocks };
}
