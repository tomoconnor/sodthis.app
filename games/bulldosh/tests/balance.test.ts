import { describe, expect, it } from 'vitest';
import { LEVEL } from '../src/content';
import { play, POLICIES } from '../tools/bots';

/** The brief's targets, for bots. Bot times are not human times. */
describe('pace', () => {
  it('every bot finishes, never waits over 3 minutes for a purchase, and none is over 40% slower than another', () => {
    const runs = POLICIES.map((p) => play(LEVEL, p, 60));
    for (const r of runs) {
      expect(r.finished, r.policy).toBe(true);
      expect(r.purchases.length, r.policy).toBeGreaterThanOrEqual(LEVEL.pads.length - 3);
      expect(r.longestGap, r.policy).toBeLessThanOrEqual(180);
    }
    const times = runs.map((r) => r.seconds);
    expect(Math.max(...times) / Math.min(...times)).toBeLessThanOrEqual(1.4);
  }, 120000);
});
