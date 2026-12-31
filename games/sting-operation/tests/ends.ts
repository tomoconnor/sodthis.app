import { expect, it } from 'vitest';
import { LEVEL } from '../src/content';
import { BOTS, play } from '../tools/bots';

/**
 * A wasp that gets stuck means a wave that never ends. Whole games, because that is where it has happened. One file for
 * each half, so that they run side by side.
 */
export const everyGameEnds = (seeds: readonly number[]): void => {
  it.each(Object.entries(BOTS))('every game ends: %s', { timeout: 30_000 }, (_, bot) => {
    for (const seed of seeds) {
      const r = play(LEVEL, bot(), seed);
      expect(r.won || r.left === 0, `seed ${seed} stopped in wave ${r.wave}`).toBe(true);
    }
  });
};
