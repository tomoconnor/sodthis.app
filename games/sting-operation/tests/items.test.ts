import { describe, expect, it } from 'vitest';
import { ITEMS, statsOf, WASPS } from '../src/sim';
import { place, quiet, until } from './helpers';
import { fit, wasp as tough } from './kit';

describe('upgrades', () => {
  it('are one basic step, then one of two finals, and come back in full when sold', () => {
    const sim = quiet();
    sim.phase = 'build';
    sim.crumbs = 1000;
    sim.step([place('icing', 0)]);
    const up = (to: 1 | 2 | 3) => sim.allows({ do: 'upgrade', spot: 0, to });
    expect([up(1), up(2), up(3)]).toEqual([true, false, false]);
    sim.step([{ do: 'upgrade', spot: 0, to: 1 }]);
    expect([up(1), up(2), up(3)]).toEqual([false, true, true]);
    sim.step([{ do: 'upgrade', spot: 0, to: 3 }]);
    expect([up(1), up(2), up(3)]).toEqual([false, false, false]);
    const [a, , c] = ITEMS.icing.steps;
    expect(sim.crumbs).toBe(1000 - ITEMS.icing.price - a.price - c.price);
    sim.step([{ do: 'sell', spot: 0 }]);
    expect(sim.crumbs).toBe(1000);
  });

  it('cost what they say, and are refused without the crumbs', () => {
    const sim = quiet();
    fit(sim, 'icing', 0);
    sim.crumbs = ITEMS.icing.steps[0].price - 1;
    sim.step([{ do: 'upgrade', spot: 0, to: 1 }]);
    expect(sim.placed.get(0)!.tier).toBe(0);
  });

  it('give every item two finals that differ from each other and from the basic one', () => {
    for (const { tiers } of Object.values(ITEMS)) {
      const [a, b, c, d] = tiers.map((t) => JSON.stringify(t));
      expect(new Set([a, b, c, d]).size).toBe(4);
    }
  });

  it('star nozzle fires three, royal icing bounces to a second wasp', () => {
    const star = quiet();
    fit(star, 'icing', 0, 2);
    tough(star, 5.5, 4);
    until(star, () => star.shots.count > 0);
    expect(star.shots.count).toBe(3);
    const royal = quiet();
    fit(royal, 'icing', 0, 3);
    const near = tough(royal, 5, 4);
    const far = tough(royal, 6.5, 4.4);
    until(royal, () => near.health < 1000 && far.health < 1000, 300);
  });

  it('a trapdoor jar empties itself, and chutney is smelt from further off', () => {
    const sim = quiet();
    fit(sim, 'jar', 4, 3).held = 3;
    until(sim, () => sim.placed.get(4)!.held === 0, 60 * 10);
    const reach = (tier: 0 | 2) => {
      const s = quiet();
      return statsOf(fit(s, 'jar', 4, tier)).range;
    };
    expect(reach(2)).toBeGreaterThan(reach(0));
  });

  it('incense clears danger faster nearby, and not far away', () => {
    const sim = quiet();
    fit(sim, 'candle', 0, 3);
    sim.danger.fill(1);
    for (let t = 0; t < 300; t++) sim.step();
    expect(sim.danger[sim.room.cell(3, 4)]).toBeLessThan(sim.danger[sim.room.cell(11, 10)] / 2);
  });
});

describe('salt shotgun', () => {
  it('hits several at once at close range, and knocks them back', () => {
    const sim = quiet();
    fit(sim, 'shotgun', 0);
    const all = [3.6, 4, 4.4].map((y) => tough(sim, 5, y));
    until(sim, () => all.every((w) => w.health < 1000), 200);
    expect(Math.max(...all.map((w) => w.vx))).toBeGreaterThan(WASPS.worker.speed);
  });

  it('two barrels fire twice, close together', () => {
    const sim = quiet();
    fit(sim, 'shotgun', 0, 3);
    tough(sim, 5, 4);
    const shots = until(sim, () => sim.tick > 80).filter((h) => h.is === 'shot');
    expect(shots).toHaveLength(2);
  });

  it('never knocks a wasp into a wall or leaves it lost', () => {
    const sim = quiet();
    // Five of these can keep wasps that never die in the air for ever, so stop firing after a while.
    for (const spot of [0, 1, 2, 3, 4]) fit(sim, 'shotgun', spot, 2);
    for (let i = 0; i < 40; i++) tough(sim, 6.5, 1.5);
    until(sim, () => {
      expect(sim.wasps.every((w) => sim.room.open(sim.room.cell(w.x, w.y)))).toBe(true);
      if (sim.tick === 1200) sim.placed.clear();
      return sim.phase !== 'wave' || sim.wasps.length === 0;
    });
  });
});

describe('spray bottle', () => {
  const time = (wet: boolean) => {
    const sim = quiet();
    if (wet) for (const spot of [0, 1, 2, 3, 4]) fit(sim, 'spray', spot);
    const w = tough(sim, 6.5, 1.5);
    const from = sim.tick;
    until(sim, () => w.slice >= 0);
    expect(w.health).toBe(1000);
    return sim.tick - from;
  };

  it('slows wasps without hurting them', () => {
    expect(time(true)).toBeGreaterThan(time(false) * 1.4);
  });

  it('wets a group, prefers dry ones, and wears off', () => {
    const sim = quiet();
    fit(sim, 'spray', 0);
    const all = [3.7, 4, 4.3].map((y) => tough(sim, 5, y));
    until(sim, () => all.every((w) => w.wet > 0), 200);
    sim.placed.clear();
    until(sim, () => all.every((w) => w.wet === 0), ITEMS.spray.slow + 1);
  });

  it('is the only thing that slows', () => {
    for (const [kind, { tiers }] of Object.entries(ITEMS))
      for (const t of tiers) expect(t.slow > 0, kind).toBe(kind === 'spray');
  });
});

describe('dodging', () => {
  const misses = (nerves: number, fear: number, kind: 'worker' | 'hornet' = 'worker') => {
    const sim = quiet({ nerves });
    fit(sim, 'icing', 0);
    const w = tough(sim, 5.5, 4, 1e6, kind);
    let dodged = 0;
    for (let i = 0; i < 900; i++) {
      sim.danger.fill(fear);
      Object.assign(w, { x: 5.5, y: 4 });
      sim.step();
      dodged += sim.happened.filter((h) => h.is === 'dodged').length;
    }
    return dodged;
  };
  it('happens only to frightened wasps, on levels where they are jumpy, and never to hornets', () => {
    expect(misses(80, 2)).toBeGreaterThan(15);
    expect(misses(80, 0)).toBe(0);
    expect(misses(0, 2)).toBe(0);
    expect(misses(80, 2, 'hornet')).toBe(0);
  });
  it('is no help against things that hit an area', () => {
    const sim = quiet({ nerves: 100 });
    fit(sim, 'newspaper', 0);
    const w = tough(sim, 4, 4);
    until(sim, () => {
      sim.danger.fill(3);
      return w.health < 1000;
    });
  });
});
