import {
  bladeWidths,
  dozerRadius,
  flood,
  groundHeights,
  inRect,
  solidCells,
  standable,
  type Area,
  type DozerStats,
  type Gate,
  type GemType,
  type Heap,
  type Level,
  type Pad,
  type Pit,
  type Purchase,
  type Rect,
} from '../sim';

/** Shapes the renderer can draw. */
export const GEM_SHAPES = ['nugget', 'bar', 'disc', 'spike', 'star'] as const;

/** Gems within reach must be worth at least this many times what there is to buy, so nobody has to hunt for the last few. */
export const SPARE_VALUE = 1.25;

const STAT_LIMITS: Record<keyof DozerStats, readonly [number, number]> = {
  width: [7, 17],
  height: [2, 20],
  power: [10, 100000],
  speed: [4, 40],
  plates: [0, 8],
  magnet: [0, 12],
};

class ContentError extends Error {}

const fail = (where: string, what: string): never => {
  throw new ContentError(`${where}: ${what}`);
};

type Json = Record<string, unknown>;

function object(v: unknown, where: string, keys: readonly string[]): Json {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(where, 'must be an object');
  for (const k of Object.keys(v)) if (!keys.includes(k)) fail(`${where}.${k}`, 'is not a known field');
  return v as Json;
}

function list<T>(v: unknown, where: string, read: (item: unknown, where: string) => T): T[] {
  if (!Array.isArray(v)) return fail(where, 'must be a list');
  return v.map((item, i) => read(item, `${where}[${i}]`));
}

function number(v: unknown, where: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max)
    return fail(where, `must be a number from ${min} to ${max}`);
  return v;
}

function whole(v: unknown, where: string, min: number, max: number): number {
  if (!Number.isInteger(number(v, where, min, max))) fail(where, 'must be a whole number');
  return v as number;
}

function text(v: unknown, where: string): string {
  if (typeof v !== 'string' || v.trim() === '') return fail(where, 'must be text');
  return v;
}

function unique(items: readonly { id: string }[], where: string): void {
  items.forEach((item, i) => {
    if (items.findIndex((o) => o.id === item.id) !== i) fail(`${where}[${i}].id`, `"${item.id}" is used twice`);
  });
}

/** Reads and checks a level. Throws an error that says where the problem is. */
export function loadLevel(data: unknown): Level {
  const o = object(data, 'level', [
    'id',
    'name',
    'seed',
    'tile',
    'map',
    'start',
    'dozer',
    'gems',
    'heaps',
    'pits',
    'gates',
    'pads',
    'areas',
  ]);
  const tile = whole(o.tile, 'level.tile', 1, 8);
  const rows = list(o.map, 'level.map', text);
  if (rows.length === 0) fail('level.map', 'is empty');
  const w = rows[0].length * tile;
  const h = rows.length * tile;
  if (w > 512 || h > 1024) fail('level.map', 'is too large');
  const walls = new Uint8Array(w * h);
  rows.forEach((row, r) => {
    if (row.length !== rows[0].length) fail(`level.map[${r}]`, 'is not as long as the first row');
    [...row].forEach((ch, i) => {
      if (ch !== '#' && ch !== '.') fail(`level.map[${r}]`, `has "${ch}"; use # for wall and . for ground`);
      const edge = r === 0 || i === 0 || r === rows.length - 1 || i === row.length - 1;
      if (ch === '.' && edge) fail(`level.map[${r}]`, 'must have wall all round the edge');
      if (ch === '#')
        for (let z = r * tile; z < (r + 1) * tile; z++) walls.fill(1, z * w + i * tile, z * w + (i + 1) * tile);
    });
  });

  const onMap = (v: Json, where: string): Rect => {
    const r = {
      x: whole(v.x, `${where}.x`, 0, w),
      z: whole(v.z, `${where}.z`, 0, h),
      w: whole(v.w, `${where}.w`, 1, w),
      d: whole(v.d, `${where}.d`, 1, h),
    };
    if (r.x + r.w > w || r.z + r.d > h) fail(where, 'runs off the map');
    return r;
  };
  const rect = (v: Json, where: string): Rect => {
    const r = onMap(v, where);
    for (let z = r.z; z < r.z + r.d; z++)
      for (let x = r.x; x < r.x + r.w; x++) if (walls[z * w + x]) return fail(where, `covers a wall at ${x}, ${z}`);
    return r;
  };

  const stats = (v: unknown, where: string): Partial<DozerStats> => {
    const s = object(v, where, Object.keys(STAT_LIMITS));
    const out: { -readonly [K in keyof DozerStats]?: number } = {};
    for (const k of Object.keys(s) as (keyof DozerStats)[]) out[k] = number(s[k], `${where}.${k}`, ...STAT_LIMITS[k]);
    return out;
  };
  const dozer = { magnet: 0, ...stats(o.dozer, 'level.dozer') } as DozerStats;
  for (const k of Object.keys(STAT_LIMITS)) if (!(k in dozer)) fail(`level.dozer.${k}`, 'is missing');

  const hex = (v: unknown, where: string): string => {
    const colour = text(v, where);
    return /^#[0-9a-f]{6}$/i.test(colour) ? colour : fail(where, 'must look like #12abef');
  };
  const gems = list(o.gems, 'level.gems', (v, where): GemType => {
    const g = object(v, where, ['id', 'name', 'value', 'weight', 'shape', 'colour']);
    const shape = text(g.shape, `${where}.shape`);
    if (!(GEM_SHAPES as readonly string[]).includes(shape))
      fail(`${where}.shape`, `must be one of ${GEM_SHAPES.join(', ')}`);
    return {
      id: text(g.id, `${where}.id`),
      name: text(g.name, `${where}.name`),
      shape,
      colour: hex(g.colour, `${where}.colour`),
      value: whole(g.value, `${where}.value`, 1, 1e6),
      weight: number(g.weight, `${where}.weight`, 0.1, 1000),
    };
  });
  if (gems.length === 0) fail('level.gems', 'is empty');
  unique(gems, 'level.gems');
  gems.forEach((g, i) => {
    if (gems.findIndex((other) => other.shape === g.shape) !== i)
      fail(`level.gems[${i}].shape`, 'is already used by another gem');
  });

  const index = (items: readonly { id: string }[], v: unknown, where: string): number => {
    const i = items.findIndex((item) => item.id === v);
    return i < 0 ? fail(where, `there is no "${String(v)}"`) : i;
  };

  const heaps = list(o.heaps, 'level.heaps', (v, where): Heap => {
    const p = object(v, where, ['gem', 'x', 'z', 'radius', 'height']);
    return {
      gem: index(gems, p.gem, `${where}.gem`),
      x: number(p.x, `${where}.x`, 0, w),
      z: number(p.z, `${where}.z`, 0, h),
      radius: number(p.radius, `${where}.radius`, 1, 200),
      height: whole(p.height, `${where}.height`, 1, 40),
    };
  });
  const pits = list(o.pits, 'level.pits', (v, where): Pit => {
    const p = object(v, where, ['id', 'closed', 'x', 'z', 'w', 'd']);
    if (p.closed !== undefined && typeof p.closed !== 'boolean') fail(`${where}.closed`, 'must be true or false');
    return { id: text(p.id, `${where}.id`), closed: p.closed === true, ...rect(p, where) };
  });
  if (pits.length === 0) fail('level.pits', 'is empty');
  unique(pits, 'level.pits');
  const gates = list(o.gates, 'level.gates', (v, where): Gate => {
    const g = object(v, where, ['id', 'opens', 'x', 'z', 'w', 'd']);
    return { id: text(g.id, `${where}.id`), opens: text(g.opens, `${where}.opens`), ...rect(g, where) };
  });
  unique(gates, 'level.gates');
  const pads = list(o.pads, 'level.pads', (v, where): Pad => {
    const p = object(v, where, ['id', 'label', 'price', 'buy', 'x', 'z', 'w', 'd']);
    const b = object(p.buy, `${where}.buy`, ['gate', 'pit', 'dozer', 'finish']);
    if (Object.keys(b).length !== 1) fail(`${where}.buy`, 'must have one of gate, pit, dozer or finish');
    if ('finish' in b && b.finish !== true) fail(`${where}.buy.finish`, 'must be true');
    const buy: Purchase =
      'gate' in b
        ? { kind: 'gate', gate: index(gates, b.gate, `${where}.buy.gate`) }
        : 'pit' in b
          ? { kind: 'pit', pit: index(pits, b.pit, `${where}.buy.pit`) }
          : 'finish' in b
            ? { kind: 'finish' }
            : { kind: 'dozer', stats: stats(b.dozer, `${where}.buy.dozer`) };
    return {
      id: text(p.id, `${where}.id`),
      label: text(p.label, `${where}.label`),
      buy,
      price: whole(p.price, `${where}.price`, 1, 1e9),
      ...rect(p, where),
    };
  });
  unique(pads, 'level.pads');
  gates.forEach((g, i) => {
    const sellers = pads.filter((p) => p.buy.kind === 'gate' && p.buy.gate === i).length;
    if (sellers !== 1) fail(`level.gates[${i}]`, `"${g.id}" must be sold by exactly one pad, not ${sellers}`);
  });
  pits.forEach((p, i) => {
    const sellers = pads.filter((q) => q.buy.kind === 'pit' && q.buy.pit === i).length;
    if (sellers !== (p.closed ? 1 : 0))
      fail(`level.pits[${i}]`, `"${p.id}" must be sold by exactly one pad if it is closed, and by none if it is not`);
  });
  if (pads.filter((p) => p.buy.kind === 'finish').length > 1) fail('level.pads', 'can only finish the game once');
  const areas = list(o.areas ?? [], 'level.areas', (v, where): Area => {
    const a = object(v, where, ['id', 'name', 'sand', 'rock', 'x', 'z', 'w', 'd']);
    return {
      id: text(a.id, `${where}.id`),
      name: text(a.name, `${where}.name`),
      sand: hex(a.sand, `${where}.sand`),
      rock: hex(a.rock, `${where}.rock`),
      ...onMap(a, where),
    };
  });
  unique(areas, 'level.areas');

  const s = object(o.start, 'level.start', ['x', 'z']);
  const level: Level = {
    id: text(o.id, 'level.id'),
    name: text(o.name, 'level.name'),
    seed: whole(o.seed, 'level.seed', 0, 0xffffffff),
    w,
    h,
    walls,
    dozer,
    gems,
    heaps,
    pits,
    gates,
    pads,
    areas,
    start: { x: number(s.x, 'level.start.x', 0, w), z: number(s.z, 'level.start.z', 0, h) },
  };
  checkPlayable(level);
  return level;
}

/** How many gems of each type a heap leaves in each cell is random, so count the least it can leave. */
function heapValue(level: Level, open: Uint8Array): number {
  const seen = new Uint8Array(level.w * level.h);
  for (const p of level.pits)
    for (let z = p.z; z < p.z + p.d; z++) seen.fill(1, z * level.w + p.x, z * level.w + p.x + p.w);
  let sum = 0;
  for (const heap of level.heaps) {
    for (let c = 0; c < open.length; c++) {
      if (!open[c] || seen[c]) continue;
      const dx = (c % level.w) + 0.5 - heap.x;
      const dz = Math.floor(c / level.w) + 0.5 - heap.z;
      const edge = heap.radius - Math.sqrt(dx * dx + dz * dz);
      if (edge > 0) sum += Math.min(heap.height, Math.floor(edge * 0.8)) * level.gems[heap.gem].value;
    }
  }
  return sum;
}

/**
 * Plays the gates through in the order they can be reached. At each point the dozer must fit everywhere, every gem
 * must be able to reach it, and the gems on hand must pay for everything on sale, bought before any gate.
 */
function checkPlayable(level: Level): void {
  const { w, h } = level;
  const widths = bladeWidths(level);
  const start = Math.floor(level.start.z) * w + Math.floor(level.start.x);
  const gateOpen = level.gates.map(() => false);
  for (;;) {
    const solid = solidCells(level, gateOpen);
    const ground = groundHeights(solid, w, h, widths);
    for (let c = 0; c < solid.length; c++) {
      if (!solid[c] && ground[c] === 255)
        fail('level.map', `no dozer fits near ${c % w}, ${Math.floor(c / w)}, so gems could be stranded there`);
    }
    const open = flood(
      solid.map((v) => 1 - v),
      w,
      start,
    );
    let stand = open;
    for (const width of widths) {
      const fits = standable(solid, w, h, width);
      if (!fits[start])
        fail(
          'level.start',
          `a dozer with a ${width} wide blade does not fit (it needs ${dozerRadius(width).toFixed(1)} cells all round)`,
        );
      stand = flood(fits, w, start);
      // Every place it could stand in the open part of the map must be joined up.
      for (let c = 0; c < fits.length; c++) {
        if (open[c] && fits[c] && !stand[c])
          fail('level.map', `a ${width} wide blade cannot get through to ${c % w}, ${Math.floor(c / w)}`);
      }
      const meets = (r: Rect): boolean => {
        for (let z = r.z; z < r.z + r.d; z++) for (let x = r.x; x < r.x + r.w; x++) if (stand[z * w + x]) return true;
        return false;
      };
      const inside = (r: Rect): boolean => !!open[r.z * w + r.x];
      level.pads.forEach((p, i) => {
        if (inside(p) && !meets(p)) fail(`level.pads[${i}]`, `a ${width} wide blade cannot park on "${p.id}"`);
      });
      level.pits.forEach((p, i) => {
        if (inside(p) && !meets(p)) fail(`level.pits[${i}]`, `a ${width} wide blade cannot reach "${p.id}"`);
      });
    }
    if (!level.pits.some((p) => !p.closed && open[p.z * w + p.x]))
      fail('level.pits', 'none can be reached from the start');

    // Everything on sale so far, the gates included, whether or not it has been bought.
    const onSale = level.pads.filter((p) => open[p.z * w + p.x]);
    const cost = onSale.reduce((sum, p) => sum + p.price, 0);
    const value = heapValue(level, open);
    if (value < cost * SPARE_VALUE) {
      fail(
        'level.pads',
        `with ${gateOpen.filter(Boolean).length} gates open, gems within reach are worth ${value} but ${cost} is on sale; ` +
          `there must be at least ${SPARE_VALUE} times as much`,
      );
    }
    const next = onSale.find((p) => p.buy.kind === 'gate' && !gateOpen[p.buy.gate]);
    if (next?.buy.kind !== 'gate') break;
    gateOpen[next.buy.gate] = true;
  }
  const locked = gateOpen.indexOf(false);
  if (locked >= 0) fail(`level.gates[${locked}]`, `"${level.gates[locked].id}" can never be bought`);
  const solid = solidCells(level, gateOpen);
  const open = flood(
    solid.map((v) => 1 - v),
    w,
    start,
  );
  for (let c = 0; c < open.length; c++)
    if (!solid[c] && !open[c]) fail('level.map', `${c % w}, ${Math.floor(c / w)} is walled off`);
  level.pads.forEach((p, i) => {
    level.pits.forEach((q) => {
      for (let z = q.z; z < q.z + q.d; z++)
        for (let x = q.x; x < q.x + q.w; x++)
          if (inRect(p, x, z)) fail(`level.pads[${i}]`, `overlaps the pit "${q.id}"`);
    });
  });
}
