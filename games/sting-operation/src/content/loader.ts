import { type Group, ITEMS, type ItemKind, type Level, NO_WAY, type Point, Room, WALL, WASPS } from '../sim';

export class LevelError extends Error {
  constructor(id: string, message: string) {
    super(`Level ${id}: ${message}`);
  }
}

const HEIGHTS: Readonly<Record<string, number>> = { '.': 0, w: 1, t: 2, '#': 3 };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Turns level JSON into a Level, or throws a LevelError saying what is wrong. */
export function loadLevel(raw: unknown): Level {
  if (!isObject(raw)) throw new LevelError('?', 'is not an object');
  const id = typeof raw.id === 'string' ? raw.id : '?';
  const fail = (message: string): never => {
    throw new LevelError(id, message);
  };
  const list = (v: unknown, name: string): unknown[] => (Array.isArray(v) && v.length > 0 ? v : fail(`needs ${name}`));
  const whole = (v: unknown, name: string, least: number): number =>
    typeof v === 'number' && Number.isInteger(v) && v >= least
      ? v
      : fail(`${name} must be a whole number from ${least}`);
  if (id === '?') fail('needs an id');
  const name = typeof raw.name === 'string' && raw.name ? raw.name : fail('needs a name');

  const rows = list(raw.map, 'a map').map((r) => (typeof r === 'string' ? r : fail('map rows must be text')));
  const w = rows[0].length;
  const h = rows.length;
  const height = new Uint8Array(w * h);
  rows.forEach((row, y) => {
    if (row.length !== w) fail(`map row ${y} is ${row.length} wide, not ${w}`);
    [...row].forEach((ch, x) => {
      if (!(ch in HEIGHTS)) fail(`map row ${y} has an unknown "${ch}"`);
      height[y * w + x] = HEIGHTS[ch];
      if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && ch !== '#') fail(`map is open at ${x},${y}`);
    });
  });
  const place = (v: unknown, what: string): Point => {
    if (!Array.isArray(v) || v.length !== 2) fail(`${what} must be [x, y]`);
    const [x, y] = v as unknown[];
    return { x: whole(x, `${what} x`, 0), y: whole(y, `${what} y`, 0) };
  };
  /** Checks a 2 by 2 block, given its top left cell, and returns its middle. */
  const block = (v: unknown, what: string): Point => {
    const { x, y } = place(v, what);
    if (x + 1 >= w || y + 1 >= h) fail(`${what} is outside the room`);
    const at = [y * w + x, y * w + x + 1, (y + 1) * w + x, (y + 1) * w + x + 1].map((c) => height[c]);
    if (at.some((a) => a !== at[0]) || at[0] === WALL) fail(`${what} is not on one level surface`);
    return { x: x + 1, y: y + 1 };
  };
  const cake = block(raw.cake, 'cake');
  const spots = list(raw.spots, 'spots').map((v, i) => block(v, `spot ${i}`));
  spots.forEach((s, i) => {
    if ([cake, ...spots.slice(0, i)].some((o) => Math.abs(o.x - s.x) < 2 && Math.abs(o.y - s.y) < 2))
      fail(`spot ${i} overlaps something`);
  });
  const nests = list(raw.nests, 'nests').map((v, i) => {
    const { x, y } = place(v, `nest ${i}`);
    if (x >= w || y >= h || height[y * w + x] === WALL) fail(`nest ${i} is in a wall`);
    return { x: x + 0.5, y: y + 0.5 };
  });
  const items = list(raw.items, 'items').map((k) =>
    typeof k === 'string' && Object.hasOwn(ITEMS, k) ? (k as ItemKind) : fail(`has no item called ${String(k)}`),
  );
  const waves = list(raw.waves, 'waves').map((wave, i) =>
    list(wave, `wasps in wave ${i + 1}`).map((g): Group => {
      if (!isObject(g)) return fail(`wave ${i + 1} has a bad group`);
      if (typeof g.wasp !== 'string' || !Object.hasOwn(WASPS, g.wasp)) fail(`wave ${i + 1} has an unknown wasp`);
      const nest = whole(g.nest, 'nest', 0);
      if (nest >= nests.length) fail(`wave ${i + 1} uses nest ${nest}, which does not exist`);
      return {
        wasp: g.wasp as Group['wasp'],
        nest,
        count: whole(g.count, 'count', 1),
        after: whole(g.after, 'after', 0),
        every: whole(g.every, 'every', 1),
      };
    }),
  );
  const level: Level = {
    id,
    name,
    story: typeof raw.story === 'string' && raw.story ? raw.story : fail('needs a story'),
    tip: typeof raw.tip === 'string' ? raw.tip : '',
    w,
    h,
    height,
    cake,
    nests,
    spots,
    items,
    crumbs: whole(raw.crumbs, 'crumbs', 0),
    bonus: whole(raw.bonus, 'bonus', 0),
    power: whole(raw.power ?? 0, 'power', 0),
    pay: whole(raw.pay ?? 100, 'pay', 1),
    nerves: whole(raw.nerves ?? 0, 'nerves', 0),
    waves,
    seed: whole(raw.seed, 'seed', 0),
  };
  const room = new Room(level);
  const flow = new Int32Array(room.cells);
  room.flow(new Int32Array(room.cells).fill(1), [room.cell(cake.x, cake.y)], flow);
  nests.forEach((n, i) => {
    if (flow[room.cell(n.x, n.y)] === NO_WAY) fail(`nest ${i} cannot reach the cake`);
  });
  return level;
}
