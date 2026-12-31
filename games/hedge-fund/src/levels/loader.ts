import { CANNON_MARGIN, CELL, MAX_GATES, MAX_TICKS, MUZZLE_Y, TICK_RATE } from '../sim/constants';
import type { GateDef, HedgeDef, Level, Rect } from '../sim/level';
import { OPEN, RAIL, Terrain } from '../sim/terrain';

export class LevelError extends Error {
  constructor(
    readonly path: string,
    problem: string,
  ) {
    super(`${path}: ${problem}`);
    this.name = 'LevelError';
  }
}

type Obj = Record<string, unknown>;

function object(v: unknown, path: string, keys: readonly string[], optional: readonly string[] = []): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new LevelError(path, 'must be an object');
  for (const k of Object.keys(v))
    if (!keys.includes(k) && !optional.includes(k)) throw new LevelError(`${path}.${k}`, 'is not a known field');
  for (const k of keys) if (!(k in v)) throw new LevelError(`${path}.${k}`, 'is missing');
  return v as Obj;
}

function list(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) throw new LevelError(path, 'must be an array');
  return v;
}

function text(v: unknown, path: string): string {
  if (typeof v !== 'string' || v.trim() === '') throw new LevelError(path, 'must be a non-empty string');
  return v;
}

function num(v: unknown, path: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new LevelError(path, 'must be a finite number');
  if (v < min || v > max) throw new LevelError(path, `must be between ${min} and ${max}, got ${v}`);
  return v;
}

function int(v: unknown, path: string, min: number, max: number): number {
  const n = num(v, path, min, max);
  if (!Number.isInteger(n)) throw new LevelError(path, 'must be a whole number');
  return n;
}

function aligned(v: unknown, path: string, min: number, max: number): number {
  const n = num(v, path, min, max);
  if (!Number.isInteger(n / CELL)) throw new LevelError(path, `must be a multiple of ${CELL}`);
  return n;
}

function rect(o: Obj, path: string, width: number, length: number): Rect {
  const x = aligned(o.x, `${path}.x`, 0, width);
  const y = aligned(o.y, `${path}.y`, 0, length);
  const w = aligned(o.w, `${path}.w`, CELL, width);
  const h = aligned(o.h, `${path}.h`, CELL, length);
  if (x + w > width || y + h > length) throw new LevelError(path, 'extends outside the field');
  if (y < MUZZLE_Y + 1) throw new LevelError(`${path}.y`, 'is too close to the cannon');
  return { x, y, w, h };
}

/** The most soldiers blue could ever own: every shot of the longest run through every gate. */
export function maxBlueTotal(fireRate: number, gates: readonly GateDef[]): number {
  const shots = Math.ceil((MAX_TICKS * fireRate) / TICK_RATE) + 1;
  return gates.reduce((n, g) => n * g.multiplier, shots);
}

/** Validate untrusted JSON. Throws a LevelError naming the offending field. */
export function parseLevel(data: unknown): Level {
  const o = object(
    data,
    'level',
    ['id', 'name', 'hint', 'seed', 'field', 'cannon', 'player', 'horde', 'rails', 'hedges', 'gates'],
    ['intro'],
  );
  const f = object(o.field, 'field', ['width', 'length']);
  const width = aligned(f.width, 'field.width', 6, 64);
  const length = aligned(f.length, 'field.length', 16, 128);

  const c = object(o.cannon, 'cannon', ['fireRate', 'startX']);
  const fireRate = num(c.fireRate, 'cannon.fireRate', 0.1, 30);
  const startX = num(c.startX, 'cannon.startX', CANNON_MARGIN, width - CANNON_MARGIN);

  const p = object(o.player, 'player', ['health']);
  const h = object(o.horde, 'horde', ['size', 'speed', 'frontY']);
  const frontY = num(h.frontY, 'horde.frontY', MUZZLE_Y + 4, length - 1);

  const rails = list(o.rails, 'rails').map((v, i) => {
    const path = `rails[${i}]`;
    return rect(object(v, path, ['x', 'y', 'w', 'h']), path, width, length);
  });
  const hedges: HedgeDef[] = list(o.hedges, 'hedges').map((v, i) => {
    const path = `hedges[${i}]`;
    const e = object(v, path, ['x', 'y', 'w', 'h', 'health']);
    return { ...rect(e, path, width, length), health: num(e.health, `${path}.health`, 0.01, 1e6) };
  });
  const gates: GateDef[] = list(o.gates, 'gates').map((v, i) => {
    const path = `gates[${i}]`;
    const e = object(v, path, ['x', 'y', 'w', 'multiplier']);
    const g = {
      x: num(e.x, `${path}.x`, 0, width),
      y: num(e.y, `${path}.y`, MUZZLE_Y + 1, frontY),
      w: num(e.w, `${path}.w`, CELL, width),
      multiplier: int(e.multiplier, `${path}.multiplier`, 2, 99),
    };
    if (g.x + g.w > width) throw new LevelError(path, 'extends outside the field');
    return g;
  });
  if (gates.length > MAX_GATES) throw new LevelError('gates', `at most ${MAX_GATES} are allowed`);
  rails.forEach((r, i) => {
    if (r.y + r.h > frontY) throw new LevelError(`rails[${i}]`, 'reaches into the horde');
  });

  const most = maxBlueTotal(fireRate, gates);
  if (!Number.isSafeInteger(most)) {
    throw new LevelError('gates', `could produce ${most.toExponential(2)} soldiers, beyond exact counting`);
  }

  const level: Level = {
    id: text(o.id, 'id'),
    name: text(o.name, 'name'),
    ...(o.intro === undefined ? {} : { intro: text(o.intro, 'intro') }),
    hint: text(o.hint, 'hint'),
    seed: int(o.seed, 'seed', 0, 0xffffffff),
    field: { width, length },
    cannon: { fireRate, startX },
    player: { health: int(p.health, 'player.health', 1, Number.MAX_SAFE_INTEGER) },
    horde: {
      size: int(h.size, 'horde.size', 1, Number.MAX_SAFE_INTEGER),
      speed: num(h.speed, 'horde.speed', 0.05, 6),
      frontY,
    },
    rails,
    hedges,
    gates,
  };
  checkOverlaps(level);
  checkOpen(level);
  return level;
}

function checkOverlaps(level: Level): void {
  const all = [
    ...level.rails.map((r, i) => ({ r, path: `rails[${i}]` })),
    ...level.hedges.map((r, i) => ({ r, path: `hedges[${i}]` })),
  ];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i].r;
      const b = all[j].r;
      if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) {
        throw new LevelError(all[j].path, `overlaps ${all[i].path}`);
      }
    }
  }
}

/** Every open or hedge cell must be reachable from the cannon, or a game could never finish. */
function checkOpen(level: Level): void {
  const t = new Terrain(level);
  const seen = new Uint8Array(t.kind.length);
  const queue = [0];
  seen[0] = 1;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q];
    const cx = c % t.cols;
    for (const n of [cx > 0 ? c - 1 : -1, cx < t.cols - 1 ? c + 1 : -1, c - t.cols, c + t.cols]) {
      if (n < 0 || n >= seen.length || seen[n] || t.kind[n] === RAIL) continue;
      seen[n] = 1;
      queue.push(n);
    }
  }
  for (let c = 0; c < seen.length; c++) {
    if (!seen[c] && t.kind[c] !== RAIL) throw new LevelError('rails', 'seal off part of the field');
  }
  let entrances = 0;
  for (let cx = 0; cx < t.cols; cx++) if (t.kind[(t.rows - 1) * t.cols + cx] === OPEN) entrances++;
  if (entrances === 0) throw new LevelError('hedges', 'cover the whole top edge, where the horde enters');
}
