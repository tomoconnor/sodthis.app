import { expect, it } from 'vitest';
import { endlessRound } from '../src/levels/endless';
import { Sim } from '../src/sim/sim';

it('makes the same garden from the same seed and round, and different ones otherwise', () => {
  expect(endlessRound(5, 7)).toEqual(endlessRound(5, 7));
  expect(endlessRound(5, 7)).not.toEqual(endlessRound(6, 7));
  expect(endlessRound(5, 7).seed).not.toBe(endlessRound(5, 8).seed);
});

it('always passes the level loader, however far a run goes', () => {
  // endlessRound ends in parseLevel, which throws on any unsafe or unplayable garden.
  for (let seed = 0; seed < 150; seed++) {
    for (const round of [1, 2, 3, 4, 6, 8, 10, 13, 16, 20, 24, 30, 50, 200]) {
      expect(() => endlessRound(seed * 28633115, round), `seed ${seed * 28633115} round ${round}`).not.toThrow();
    }
  }
});

it('asks more of the player as rounds go on', () => {
  const mean = (round: number, f: (l: ReturnType<typeof endlessRound>) => number) =>
    Array.from({ length: 40 }, (_, s) => f(endlessRound(s, round))).reduce((a, b) => a + b, 0) / 40;
  expect(mean(10, (l) => l.horde.size)).toBeGreaterThan(100 * mean(1, (l) => l.horde.size));
  expect(mean(20, (l) => l.horde.speed)).toBeGreaterThan(1.5 * mean(1, (l) => l.horde.speed));
});

it('carries health into a round without changing the full amount', () => {
  const level = endlessRound(1, 3);
  const sim = new Sim(level, { health: 7 });
  expect(sim.health).toBe(7);
  expect(sim.level.player.health).toBe(level.player.health);
});
