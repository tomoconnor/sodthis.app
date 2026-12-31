import { expect, it } from 'vitest';
import { endlessRound } from '../src/levels/endless';
import { centre, novices, play } from '../tools/bots';
import { expectBalanced } from './helpers';
import { replay } from '../src/sim/replay';

/** First-time players must get well into a run; standing in the middle must not. */
export function testEndless(seed: number): void {
  it.each([1, 2, 3, 4, 5, 6])(`run ${seed}, round %i: every novice clears it`, (round) => {
    const level = endlessRound(seed, round);
    for (const { name, bot } of novices(level)) {
      const o = play(level, bot());
      expect(o.won, name).toBe(true);
      expect(o.health, name).toBeGreaterThan(0.5);
    }
  });

  it(`run ${seed}: staying in the centre does not last ten rounds`, () => {
    let round = 1;
    while (round <= 10) {
      const level = endlessRound(seed, round);
      const o = play(level, centre(level));
      if (!o.won) break;
      expectBalanced(replay(level, o.log));
      round++;
    }
    expect(round).toBeLessThanOrEqual(10);
  });
}
