import { describe, expect, it } from 'vitest';
import { SLICE as LEVEL } from './fixtures/slice';
import { measureYield } from './driver';

/** From the first round of phone feedback: the dozer felt sluggish, and the wider blade felt like a step back. */
describe('feel', () => {
  const upgrade = LEVEL.pads[0].buy;
  const base = measureYield(LEVEL, {}, 40);
  const wide = measureYield(LEVEL, upgrade.kind === 'dozer' ? upgrade.stats : {}, 40);

  it('spends its time moving, even with the first blade', () => {
    expect(base.speed).toBeGreaterThan(LEVEL.dozer.speed * 0.6);
    expect(base.stuck).toBe(0);
  });

  it('earns at least half as much again with the wider blade, and is no slower', () => {
    expect(wide.rate).toBeGreaterThan(base.rate * 1.5);
    expect(wide.speed).toBeGreaterThan(base.speed * 0.95);
    expect(wide.stuck).toBe(0);
  });
});
