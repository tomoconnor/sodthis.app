import { expect } from 'vitest';
import type { Sim } from '../src/sim/sim';
import { OPEN } from '../src/sim/terrain';

export { makeLevel } from './makeLevel';

/** Every soldier must be accounted for, exactly. */
export function expectBalanced(sim: Sim): void {
  const { fired, gained, cancelled, breached } = sim.ledger;
  expect(sim.blueTotal + cancelled).toBe(fired + gained);
  expect(sim.redTotal + cancelled + breached).toBe(sim.level.horde.size);
  for (const c of [sim.blue, sim.red]) {
    let bad = 0;
    for (let i = 0; i < c.count; i++) if (!Number.isSafeInteger(c.strength[i]) || c.strength[i] < 1) bad++;
    expect(bad).toBe(0);
    expect(c.count).toBeLessThanOrEqual(c.cap);
  }
}

/** Agents standing inside a railing or an intact hedge. */
export function countInsideSolids(sim: Sim): number {
  let n = 0;
  for (const c of [sim.blue, sim.red]) {
    for (let i = 0; i < c.count; i++) if (sim.terrain.kind[sim.terrain.cellAt(c.x[i], c.y[i])] !== OPEN) n++;
  }
  return n;
}
