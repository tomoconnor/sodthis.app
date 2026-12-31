import { loadLevel } from '../src/content/loader';
import { dozerRadius, type Sim, type Input, type Level } from '../src/sim';

export const GEMS = [
  { id: 'a', name: 'A', value: 1, weight: 1, shape: 'nugget', colour: '#44ddaa' },
  { id: 'b', name: 'B', value: 5, weight: 2, shape: 'bar', colour: '#dd44aa' },
  { id: 'c', name: 'C', value: 25, weight: 4, shape: 'disc', colour: '#aa44dd' },
];

export const DOZER = { width: 9, height: 4, power: 1000, speed: 16, plates: 0 };

/** An open room of w by h cells inside a one-cell wall, as JSON. The pit is in the bottom right corner. */
export function room(w: number, h: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const map = Array.from({ length: h + 2 }, (_, z) =>
    z === 0 || z === h + 1 ? '#'.repeat(w + 2) : `#${'.'.repeat(w)}#`,
  );
  return {
    id: 'room',
    name: 'Room',
    seed: 7,
    tile: 1,
    map,
    start: { x: w / 2 + 1, z: h - 10 },
    dozer: DOZER,
    gems: GEMS,
    heaps: [],
    pits: [{ id: 'pit', x: w - 14, z: h - 14, w: 6, d: 6 }],
    gates: [],
    pads: [],
    ...extra,
  };
}

export const level = (w: number, h: number, extra?: Record<string, unknown>): Level => loadLevel(room(w, h, extra));

export const UP: Input = { x: 0, z: -64 };
export const DOWN: Input = { x: 0, z: 64 };
export const STILL: Input = { x: 0, z: 0 };

export function run(sim: Sim, input: Input, ticks: number, each?: () => void): void {
  for (let i = 0; i < ticks; i++) {
    sim.step(input);
    each?.();
  }
}

export const cell = (sim: Sim, x: number, z: number): number => Math.floor(z) * sim.level.w + Math.floor(x);

/** Per type: on the ground + sold, which must always equal what the level began with. */
export const ledger = (sim: Sim): number[] => sim.field.remaining().map((n, t) => n + sim.field.sold[t]);

/** Checks that the running totals in each cell agree with the counts. */
export function totalsAgree(sim: Sim): boolean {
  const { counts, total } = sim.field;
  return total.every((n, c) => counts.reduce((s, a) => s + a[c], 0) === n);
}

/** Gems inside a wall, or resting in the pit. */
export function misplaced(sim: Sim): number {
  let n = 0;
  sim.field.total.forEach((v, c) => {
    if (sim.field.solid[c] || sim.field.pit[c]) n += v;
  });
  return n;
}

/** Drives towards a point until close to it. Returns false if it does not arrive in time. */
export function driveTo(sim: Sim, x: number, z: number, near = 1, limit = 1200, each?: () => void): boolean {
  for (let i = 0; i < limit; i++) {
    const dx = x - sim.x;
    const dz = z - sim.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < near) return true;
    const push = 64 * Math.min(1, d / 4 + 0.15);
    sim.step({ x: Math.round((dx / d) * push), z: Math.round((dz / d) * push) });
    each?.();
  }
  return false;
}

/** Pseudo-random stick movements that hold each direction for a while, the same every time. */
export function wander(seed: number, ticks: number): Input[] {
  let s = seed;
  const next = (n: number): number => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return (s >>> 8) % n;
  };
  const out: Input[] = [];
  while (out.length < ticks) {
    const input = { x: next(129) - 64, z: next(129) - 64 };
    for (let i = 15 + next(80); i > 0 && out.length < ticks; i--) out.push(input);
  }
  return out;
}

export { dozerRadius };
