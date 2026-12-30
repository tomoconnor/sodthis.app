import type { Level } from './level';
import { Sim, type SimConfig } from './sim';

/** Aim changes as [tick, x]: before step number `tick` runs, aim at x. */
export type InputLog = readonly (readonly [tick: number, x: number])[];

/** Run a level from recorded input until it ends, or until maxTicks. */
export function replay(level: Level, log: InputLog, config?: SimConfig, maxTicks = Infinity): Sim {
  const sim = new Sim(level, config);
  let next = 0;
  while (sim.status === 'playing' && sim.tick < maxTicks) {
    while (next < log.length && log[next][0] <= sim.tick + 1) sim.aim(log[next++][1]);
    sim.step();
  }
  return sim;
}
