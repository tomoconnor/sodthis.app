import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/content';
import { ITEMS, NO_WAY, Sim } from '../src/sim';
import { BOTS, play, type Recording, type Result, replay } from '../tools/bots';

/**
 * Every bot plays whole games of some levels. One file for each few levels, so that they run side by side. Everyone gets
 * the level's own seed, so that is the one the results are pinned for. `npm run balance` tries others.
 */
export const levelTests = (numbers: readonly number[]): void => {
  describe.each(numbers)('level %i', (n) => {
    const level = LEVELS[n - 1];

    it('has a recorded win that still wins, to the bit', () => {
      const saved = JSON.parse(readFileSync(`tests/fixtures/${level.id}.json`, 'utf8')) as {
        left: number;
        hash: string;
        recording: Recording;
      };
      const sim = replay(level, saved.recording);
      expect(sim.phase).toBe('won');
      expect(sim.safe).toBe(saved.left);
      expect(sim.hash()).toBe(saved.hash);
    });

    /** A stuck wasp means a wave that never ends, so every game must be won or lost. */
    const ends = (bot: string, seed: number): Result => {
      const r = play(level, BOTS[bot](), seed);
      expect(r.won || r.left === 0, `${bot} stopped in wave ${r.wave}`).toBe(true);
      return r;
    };
    it.each(Object.keys(BOTS))('ends for %s, and is won or lost as it should be', { timeout: 30_000 }, (bot) => {
      ends(bot, level.seed + 500);
      const { won } = ends(bot, level.seed);
      if (bot === 'adaptive') expect(won).toBe(true);
      if (bot === 'idle') expect(won).toBe(false);
      if (n >= 5 && (bot === 'cluster' || bot === 'guns only')) expect(won).toBe(false);
      if (n >= 8 && bot === 'electric only') expect(won).toBe(false);
    });

    it('leaves wasps no way round the defences', () => {
      const { room } = new Sim(level);
      const covered = new Int32Array(room.cells);
      for (const s of level.spots) {
        const seen = room.view(s, ITEMS.icing.range);
        for (let c = 0; c < room.cells; c++) {
          // Wasps can hug the wall, so ask about the far side of the cell.
          const far = Math.hypot(Math.abs(room.x(c) - s.x) + 0.35, Math.abs(room.y(c) - s.y));
          if (seen[c] && far <= ITEMS.icing.range) covered[c]++;
        }
      }
      // The way in that spends least time where two gun spots can reach.
      const cost = Int32Array.from(covered, (k, c) => (room.open(c) ? (k >= 2 ? 100 : 1) : NO_WAY));
      const flow = new Int32Array(room.cells);
      room.flow(cost, [room.cell(level.cake.x, level.cake.y)], flow);
      for (const nest of level.nests) expect(flow[room.cell(nest.x, nest.y)]).toBeGreaterThan(6 * 1000);
    });
  });
};
