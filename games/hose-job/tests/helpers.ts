import { Sim, WATER_PER_BRICK, type Ball, type BrickDef, type LevelDef } from '../src/sim';
import { Geometry, type Shape } from '../src/sim/geometry';

type Legend = Record<string, Partial<BrickDef>>;

/** A bare level for sim tests. '#' is steel and '.' is open; unlike real levels, it may have no water. */
export function board(map: string[], legend: Legend = {}, extra: Partial<LevelDef> = {}): LevelDef {
  const all: Legend = { '#': { kind: 'steel' }, ...legend };
  const bricks: BrickDef[] = [];
  map.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c === '.') return;
      bricks.push({ x, y, w: 1, h: 1, kind: 'brick', hp: 0, blast: 0, pass: null, corner: null, ...all[c] });
    }),
  );
  return {
    id: 'test',
    name: 'Test',
    hint: '',
    seed: 1,
    cols: map[0].length,
    rows: map.length,
    balls: 1,
    volleys: 9,
    launcher: { x: map[0].length / 2, y: map.length - 0.5 },
    bricks,
    tanks: [],
    fire: { x: 0, y: 0, w: 1, h: 1, need: 0.5 * WATER_PER_BRICK, look: 'car' },
    pickups: [],
    ...extra,
  };
}

/** A sim for ball tests: pretends to hold plenty of water, so it is not lost for lack of any. */
export function dry(level: LevelDef): Sim {
  const sim = new Sim(level);
  Object.defineProperty(sim, 'totalWater', { value: 1e9 });
  return sim;
}

/** A sim mid-volley with no balls of its own, for placing balls by hand. Never judged won or lost. */
export function table(map: string[], legend: Legend = {}, extra: Partial<LevelDef> = {}): Sim {
  const sim = new Sim(board(map, legend, extra));
  sim.fire(0);
  sim.toLaunch = 0;
  Object.defineProperty(sim, 'judge', { value: () => {} });
  return sim;
}

export function drop(sim: Sim, x: number, y: number, vx: number, vy: number): Ball {
  sim.addBall({ x, y, px: x, py: y, vx, vy, age: 0, inside: -1, splitBy: 0 });
  return sim.balls[sim.balls.length - 1];
}

export const steps = (sim: Sim, n: number): void => {
  for (let i = 0; i < n; i++) sim.step();
};

export const outline = (map: string[], shapes: Record<string, Shape> = {}): Geometry =>
  new Geometry(map[0].length, map.length, (x, y) => (map[y][x] === '#' ? 'full' : (shapes[map[y][x]] ?? 'empty')));

/** Runs the current volley to its end. */
export function finish(sim: Sim): void {
  while (sim.phase === 'volley') sim.step();
}

/** Distance from a point to the nearest standing full brick. */
export function clearance(sim: Sim, x: number, y: number): number {
  let best = Math.min(x, y, sim.level.cols - x);
  sim.level.bricks.forEach((b, i) => {
    if (!sim.stands(i)) return;
    const dx = Math.max(b.x - x, 0, x - b.x - b.w);
    const dy = Math.max(b.y - y, 0, y - b.y - b.h);
    best = Math.min(best, Math.sqrt(dx * dx + dy * dy));
  });
  return best;
}

export const ledger = (sim: Sim): number => sim.water.onBoard() + sim.water.drained + sim.water.used;
