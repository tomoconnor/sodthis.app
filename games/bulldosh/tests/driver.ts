import { DT, Sim, standable, type DozerStats, type Level } from '../src/sim';

export interface Yield {
  /** Coins earned per minute. */
  readonly rate: number;
  /** Average coins per run to the pit. */
  readonly trip: number;
  /** Coins from each run home, as a share of the load when it began. Can pass 1 by gathering more on the way. */
  readonly kept: number;
  /** Average speed, in cells a second. */
  readonly speed: number;
  /** Runs given up because the dozer got nowhere. */
  readonly stuck: number;
}

/**
 * Drives as plainly as a person might: full stick at a good heap, then full stick at the pit, with no planning of
 * turns. Not a model of a real player, but enough to compare one dozer with another. Stays in the first area.
 */
export function measureYield(level: Level, stats: Partial<DozerStats>, seconds: number): Yield {
  const sim = new Sim(level);
  sim.stats = { ...sim.stats, ...stats };
  const { w, h } = level;
  const { total, solid } = sim.field;
  const stand = standable(solid, w, h, sim.stats.width);
  const pit = { x: level.pits[0].x + level.pits[0].w / 2, z: level.pits[0].z + level.pits[0].d / 2 };
  const top = Math.max(0, ...level.gates.map((g) => g.z));

  /** The best heap to go for next, or null when only scraps are left. */
  const pick = (): { x: number; z: number } | null => {
    let best = 0.4;
    let goal = null;
    for (let z = top + 8; z < h - 8; z += 2) {
      for (let x = 8; x < w - 8; x += 2) {
        if (!stand[z * w + x]) continue;
        let near = 0;
        for (let dz = -5; dz <= 5; dz++)
          for (let dx = -5; dx <= 5; dx++) near += Math.min(4, total[(z + dz) * w + x + dx]);
        const score = near / (12 + Math.hypot(x - sim.x, z - sim.z) + Math.hypot(x - pit.x, z - pit.z));
        if (score <= best) continue;
        best = score;
        goal = { x, z };
      }
    }
    return goal;
  };

  let travelled = 0;
  let stuck = 0;
  const go = (to: { x: number; z: number }, near: number): void => {
    for (let i = 0; i < 600 && sim.tick * DT < seconds; i++) {
      const dx = to.x - sim.x;
      const dz = to.z - sim.z;
      const d = Math.hypot(dx, dz);
      if (d < near) return;
      const { x, z } = sim;
      sim.step({ x: Math.round((dx / d) * 64), z: Math.round((dz / d) * 64) });
      travelled += Math.hypot(sim.x - x, sim.z - z);
    }
    if (sim.tick * DT < seconds) stuck++;
  };

  let trips = 0;
  let loaded = 0;
  let delivered = 0;
  while (sim.tick * DT < seconds) {
    const heap = pick();
    if (!heap) break;
    go(heap, 3);
    loaded += sim.load;
    const before = sim.money;
    go(pit, 2);
    delivered += sim.money - before;
    trips++;
  }
  const time = sim.tick * DT;
  return {
    rate: (sim.money * 60) / time,
    trip: sim.money / trips,
    kept: delivered / Math.max(1, loaded),
    speed: travelled / time,
    stuck,
  };
}
