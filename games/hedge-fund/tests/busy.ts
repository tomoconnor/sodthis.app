import { Sim } from '../src/sim/sim';
import { makeLevel } from './makeLevel';

/** 3,000 blue against 3,000 red, packed, converging, with hedges being cut in between. */
export function busySim(): Sim {
  const sim = new Sim(
    makeLevel({
      field: { width: 20, length: 60 },
      cannon: { fireRate: 8, startX: 10 },
      horde: { size: 3000, speed: 1, frontY: 34 },
      rails: [{ x: 9.5, y: 8, w: 0.5, h: 8 }],
      hedges: [{ x: 0, y: 28, w: 20, h: 4, health: 40 }],
    }),
  );
  for (let i = 0; i < 2995; i++) sim.blue.spawn(0.3 + (i % 47) * 0.41, 8 + Math.floor(i / 47) * 0.3, 1, 0, 1);
  // Spawned at will, so clear any who landed in the railing.
  for (let i = 0; i < sim.blue.count; i++) if (sim.blue.x[i] > 9.4 && sim.blue.x[i] < 10.1) sim.blue.x[i] = 10.3;
  return sim;
}
