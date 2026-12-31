import {
  DEFAULT_BLAST,
  WATER_PER_BRICK,
  type BrickDef,
  type BrickKind,
  type Corner,
  type LevelDef,
  type PassDir,
  type PickupDef,
  type PickupKind,
  type Rect,
} from '../sim';

export class LevelError extends Error {
  constructor(id: string, message: string) {
    super(`Level "${id}": ${message}`);
    this.name = 'LevelError';
  }
}

type Json = Record<string, unknown>;

const KINDS: readonly BrickKind[] = ['brick', 'door', 'bomb', 'steel', 'oneway', 'deflector'];
const PASSES: readonly PassDir[] = ['up', 'down', 'left', 'right'];
const CORNERS: readonly Corner[] = ['nw', 'ne', 'sw', 'se'];
const PICKUPS: readonly PickupKind[] = ['split', 'pierce', 'double'];
const MAX_SIZE = 40;

/** Turns level JSON into a LevelDef, or throws a LevelError saying what is wrong. */
export function loadLevel(raw: unknown): LevelDef {
  const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
  let id = '?';
  const fail = (message: string): never => {
    throw new LevelError(id, message);
  };
  const object = (v: unknown, what: string): Json => (isObject(v) ? v : fail(`${what} must be an object`));
  const list = (v: unknown, what: string): unknown[] => (Array.isArray(v) ? v : fail(`${what} must be a list`));
  const text = (v: unknown, what: string): string =>
    typeof v === 'string' && v !== '' ? v : fail(`${what} must be text`);
  const whole = (v: unknown, what: string, min: number, max: number): number =>
    Number.isInteger(v) && (v as number) >= min && (v as number) <= max
      ? (v as number)
      : fail(`${what} must be a whole number from ${min} to ${max}`);
  const number = (v: unknown, what: string, min: number, max: number): number =>
    typeof v === 'number' && v >= min && v <= max ? v : fail(`${what} must be a number from ${min} to ${max}`);
  const oneOf = <T extends string>(v: unknown, what: string, options: readonly T[]): T =>
    options.includes(v as T) ? (v as T) : fail(`${what} must be one of: ${options.join(', ')}`);
  const only = (o: Json, what: string, keys: readonly string[]): void => {
    for (const k of Object.keys(o)) if (!keys.includes(k)) fail(`${what} has an unknown field "${k}"`);
  };

  const root = object(raw, 'the file');
  id = text(root.id, 'id');
  only(root, 'the level', [
    'id',
    'name',
    'hint',
    'seed',
    'balls',
    'volleys',
    'launcher',
    'map',
    'legend',
    'tanks',
    'fire',
    'pickups',
  ]);

  const map = list(root.map, 'map').map((r, y) => text(r, `map row ${y}`));
  const rows = whole(map.length, 'the number of map rows', 4, MAX_SIZE);
  const cols = whole(map[0].length, 'the map width', 4, MAX_SIZE);
  map.forEach((r, y) => {
    if (r.length !== cols) fail(`map row ${y} is ${r.length} wide, but row 0 is ${cols}`);
  });

  const legend = object(root.legend, 'legend');
  const bricks: BrickDef[] = [];
  const kindAt = new Array<BrickDef | null>(cols * rows).fill(null);
  const place = (b: BrickDef) => {
    bricks.push(b);
    for (let y = b.y; y < b.y + b.h; y++) kindAt.fill(b, y * cols + b.x, y * cols + b.x + b.w);
  };
  for (const [key, value] of Object.entries(legend)) {
    const what = `legend "${key}"`;
    if (key.length !== 1 || key === '.' || key === ' ') fail(`${what} must be one character, and not a dot or space`);
    const spec = object(value, what);
    const kind = oneOf(spec.kind, `${what} kind`, KINDS);
    const numbered = kind === 'brick' || kind === 'door' || kind === 'bomb';
    only(spec, what, [
      'kind',
      ...(numbered ? ['hp'] : []),
      ...(kind === 'bomb' ? ['blast'] : []),
      ...(kind === 'oneway' ? ['pass'] : []),
      ...(kind === 'deflector' ? ['corner'] : []),
    ]);
    const common = {
      kind,
      hp: numbered ? whole(spec.hp, `${what} hp`, 1, 9999) : 0,
      blast: kind === 'bomb' ? whole(spec.blast ?? DEFAULT_BLAST, `${what} blast`, 1, 9999) : 0,
      pass: kind === 'oneway' ? oneOf(spec.pass, `${what} pass`, PASSES) : null,
      corner: kind === 'deflector' ? oneOf(spec.corner, `${what} corner`, CORNERS) : null,
    };
    const cells: { x: number; y: number }[] = [];
    map.forEach((r, y) => [...r].forEach((c, x) => c === key && cells.push({ x, y })));
    if (cells.length === 0) fail(`${what} is not on the map`);
    if (kind !== 'door') {
      for (const c of cells) place({ ...c, w: 1, h: 1, ...common });
      continue;
    }
    // A door is a single brick covering every cell with its letter.
    const x = Math.min(...cells.map((c) => c.x));
    const y = Math.min(...cells.map((c) => c.y));
    const w = Math.max(...cells.map((c) => c.x)) - x + 1;
    const h = Math.max(...cells.map((c) => c.y)) - y + 1;
    if (w * h !== cells.length) fail(`${what} must cover one solid rectangle; give each door its own letter`);
    place({ x, y, w, h, ...common });
  }
  map.forEach((r, y) =>
    [...r].forEach((c, x) => {
      if (c !== '.' && !(c in legend)) fail(`map uses "${c}" at column ${x}, row ${y}, which is not in the legend`);
    }),
  );

  const area = (v: unknown, what: string): Rect => {
    const o = object(v, what);
    const x = whole(o.x, `${what} x`, 0, cols - 1);
    const y = whole(o.y, `${what} y`, 0, rows - 1);
    const w = whole(o.w, `${what} w`, 1, cols - x);
    const h = whole(o.h, `${what} h`, 1, rows - y);
    for (let cy = y; cy < y + h; cy++) {
      for (let cx = x; cx < x + w; cx++)
        if (kindAt[cy * cols + cx]) fail(`${what} overlaps a brick at column ${cx}, row ${cy}`);
    }
    return { x, y, w, h };
  };
  const overlap = (a: Rect, b: Rect): boolean =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  const tanks = list(root.tanks, 'tanks').map((t, i) => {
    only(object(t, `tank ${i}`), `tank ${i}`, ['x', 'y', 'w', 'h']);
    return area(t, `tank ${i}`);
  });
  if (tanks.length === 0) fail('there must be at least one tank');
  const wet = (x: number, y: number) => tanks.some((t) => overlap(t, { x, y, w: 1, h: 1 }));
  const holds = (x: number, y: number, side: string): boolean => {
    if (x < 0 || x >= cols) return true;
    if (y >= rows) return false;
    const b = kindAt[y * cols + x];
    return b ? !b.corner || b.corner.includes(side) : wet(x, y);
  };
  tanks.forEach((t, i) => {
    if (tanks.slice(0, i).some((o) => overlap(o, t))) fail(`tank ${i} overlaps another tank`);
    for (let x = t.x; x < t.x + t.w; x++)
      if (!holds(x, t.y + t.h, 'n')) fail(`tank ${i} leaks at column ${x}, row ${t.y + t.h}`);
    for (let y = t.y; y < t.y + t.h; y++) {
      if (!holds(t.x - 1, y, 'e')) fail(`tank ${i} leaks at column ${t.x - 1}, row ${y}`);
      if (!holds(t.x + t.w, y, 'w')) fail(`tank ${i} leaks at column ${t.x + t.w}, row ${y}`);
    }
  });

  const f = object(root.fire, 'fire');
  only(f, 'fire', ['x', 'y', 'w', 'h', 'need', 'look']);
  const fireArea = area(f, 'fire');
  if (tanks.some((t) => overlap(t, fireArea))) fail('the fire is inside a tank');
  const water = tanks.reduce((sum, t) => sum + t.w * t.h, 0);
  const need = Math.round(number(f.need, 'fire need', 0.1, water) * WATER_PER_BRICK);

  const l = object(root.launcher, 'launcher');
  only(l, 'launcher', ['x', 'y']);
  const clear = (x: number, y: number, r: number, what: string) => {
    for (let cy = Math.floor(y - r); cy <= Math.min(rows - 1, Math.floor(y + r)); cy++) {
      for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++) {
        if (kindAt[cy * cols + cx]) fail(`${what} overlaps a brick at column ${cx}, row ${cy}`);
      }
    }
  };
  const launcher = {
    x: number(l.x, 'launcher x', 0.5, cols - 0.5),
    y: number(l.y ?? rows - 0.5, 'launcher y', 0.5, rows),
  };
  clear(launcher.x, launcher.y, 0.25, 'the launcher');

  const pickups: PickupDef[] = list(root.pickups ?? [], 'pickups').map((v, i) => {
    const what = `pickup ${i}`;
    const p = object(v, what);
    only(p, what, ['kind', 'x', 'y']);
    const x = whole(p.x, `${what} x`, 0, cols - 1) + 0.5;
    const y = whole(p.y, `${what} y`, 0, rows - 1) + 0.5;
    clear(x, y, 0, what);
    return { kind: oneOf(p.kind, `${what} kind`, PICKUPS), x, y };
  });
  if (pickups.length > 31) fail('there can be at most 31 pickups');

  return {
    id,
    name: text(root.name, 'name'),
    hint: root.hint === undefined ? '' : text(root.hint, 'hint'),
    seed: whole(root.seed, 'seed', 0, 0xffffffff),
    cols,
    rows,
    balls: whole(root.balls, 'balls', 1, 200),
    volleys: whole(root.volleys, 'volleys', 1, 99),
    launcher,
    bricks,
    tanks,
    fire: { ...fireArea, need, look: text(f.look, 'fire look') },
    pickups,
  };
}
