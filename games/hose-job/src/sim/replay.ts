import type { Sim } from './sim';

/** One volley as the player made it. */
export interface Shot {
  readonly aim: number;
  /** Ticks after firing at which the balls were recalled, if they were. */
  readonly recall?: number;
}

/** Balls expire and water always settles, so this is only reached if one of those is broken. */
const MAX_VOLLEY_TICKS = 60 * 60 * 5;

/** Fires one volley and runs it to its end. Returns false if it could not be fired. */
export function playShot(sim: Sim, shot: Shot): boolean {
  if (!sim.fire(shot.aim)) return false;
  for (let t = 0; sim.phase === 'volley'; t++) {
    if (t === MAX_VOLLEY_TICKS) throw new Error('volley never ended');
    if (t === shot.recall) sim.recall();
    sim.step();
  }
  return true;
}
