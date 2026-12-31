import type { Level } from '../src/sim/level';

/** An empty 10 x 40 field with a token horde far away; override what matters. */
export function makeLevel(over: Partial<Level> = {}): Level {
  return {
    id: 'test',
    name: 'Test',
    hint: 'Test',
    seed: 1,
    field: { width: 10, length: 40 },
    cannon: { fireRate: 5, startX: 5 },
    player: { health: 100 },
    horde: { size: 50, speed: 0.5, frontY: 34 },
    rails: [],
    hedges: [],
    gates: [],
    ...over,
  };
}
