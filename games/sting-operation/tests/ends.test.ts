import { expect, it } from 'vitest';
import { LEVEL } from '../src/content';
import { BOTS, play } from '../tools/bots';

/** A wasp that gets stuck means a wave that never ends. Whole games, because that is where it has happened. */
it.each(Object.entries(BOTS))('every game ends: %s', { timeout: 30_000 }, (_, bot) => {
  for (let seed = 100; seed < 112; seed++) {
    const r = play(LEVEL, bot(), seed);
    expect(r.won || r.left === 0, `seed ${seed} stopped in wave ${r.wave}`).toBe(true);
  }
});
