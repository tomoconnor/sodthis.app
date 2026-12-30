import { GRAINS_PER_CELL as G, Sim } from '../src/sim';
import { parseLevel } from '../src/levels/loader';

type Rect = { x: number; y: number; w: number; h: number };
type Colored = Rect & { color: string };

export interface Spec {
  cols: number;
  rows: number;
  seed?: number;
  walls?: Rect[];
  trays?: (Rect & { sand: Colored[] })[];
  blocks: Colored[];
}

export const levelJson = (s: Spec) => ({
  id: 'test',
  name: 'Test',
  tier: 'easy',
  seed: s.seed ?? 1,
  grid: { cols: s.cols, rows: s.rows },
  walls: s.walls ?? [],
  trays: s.trays ?? [],
  blocks: s.blocks,
});

export const makeSim = (s: Spec): Sim => new Sim(parseLevel(levelJson(s)));

/** A board with nothing but blocks and walls, plus a tray tucked away on its own row. */
export function openBoard(cols: number, rows: number, blocks: Rect[], walls: Rect[] = []): Sim {
  const down = <T extends Rect>(r: T): T => ({ ...r, y: r.y + 2 });
  return makeSim({
    cols,
    rows: rows + 2,
    trays: [{ x: 0, y: 0, w: cols, h: 1, sand: [{ color: 'clay', x: 0, y: 0, w: cols, h: 1 }] }],
    walls: [{ x: 0, y: 1, w: cols, h: 1 }, ...walls.map(down)],
    blocks: blocks.map((b) => ({ color: 'clay', ...down(b) })),
  });
}

/** Grains of each colour byte in trays, in living blocks, and popped. */
export function census(sim: Sim): number[] {
  const totals = Array.from(sim.popped);
  for (const sand of sim.sand) for (const g of sand) if (g) totals[g]++;
  sim.level.blocks.forEach((b, i) => {
    if (sim.alive[i]) totals[b.color] += sim.fill[i];
  });
  return totals;
}

export const count = (sim: Sim, color: number, tray = 0): number =>
  sim.sand[tray].reduce((n, g) => n + (g === color ? 1 : 0), 0);

export const CELL = G * G;
