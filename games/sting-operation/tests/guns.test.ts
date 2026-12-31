import { describe, expect, it } from 'vitest';
import { ITEMS, WASPS } from '../src/sim';
import { quiet, RAW, until } from './helpers';
import { fit, pin, wasp } from './kit';

describe('spud gun', () => {
  it('hits one wasp hard, far away', () => {
    const sim = quiet();
    fit(sim, 'spud', 0);
    const [a, b] = [pin(wasp(sim, 8.5, 3.5)), pin(wasp(sim, 9.2, 3.5))];
    until(sim, () => a.health < 1000 || b.health < 1000);
    expect([a.health, b.health]).toEqual([1000 - ITEMS.spud.damage, 1000]);
  });

  it('King Edward makes a carrier let go without killing it', () => {
    const sim = quiet();
    fit(sim, 'spud', 0, 2);
    const w = wasp(sim, 6.5, 3.5);
    Object.assign(sim.slices[0], { is: 'carried' });
    Object.assign(w, { slice: 0, doing: 'out' });
    until(sim, () => sim.count('dropped') === 1);
    expect(w.health).toBeGreaterThan(0);
  });

  it('chipper hits what is behind', () => {
    const sim = quiet();
    fit(sim, 'spud', 0, 3);
    const behind = [3.4, 4, 4.6].map((y) => pin(wasp(sim, 7.8, y)));
    pin(wasp(sim, 6.5, 4));
    until(sim, () => behind.some((w) => w.health < 1000));
  });
});

describe('toaster mortar', () => {
  /** A wall of tall units round the gun, which stands on the floor. */
  const boxed = () => {
    const map = [...RAW.map];
    map[1] = map[5 + 1] = '#...........#';
    map[2] = '#.tttttt....#';
    map[3] = '#t..t.......#';
    map[4] = '#t..t.......#';
    return quiet({ map });
  };

  it('lobs over furniture that stops everything else', () => {
    for (const [item, hits] of [
      ['toaster', true],
      ['spud', false],
    ] as const) {
      const sim = boxed();
      fit(sim, item, 0);
      const w = pin(wasp(sim, 6.5, 3.5));
      for (let i = 0; i < 600; i++) sim.step();
      expect(w.health < 1000, item).toBe(hits);
    }
  });

  it('hits everything where it lands, but misses what has flown on', () => {
    const still = quiet();
    fit(still, 'toaster', 0);
    const group = [6, 6.6, 7.2].map((x) => pin(wasp(still, x, 3.5)));
    until(still, () => group.every((w) => w.health < 1000), 600);
    const moving = quiet();
    fit(moving, 'toaster', 0);
    const scout = wasp(moving, 6.5, 1.5, 1000, 'scout');
    until(moving, () => moving.happened.some((h) => h.is === 'burst'));
    expect(scout.health).toBe(1000);
  });

  it('four-slice lands four times, and a crumpet goes on burning', () => {
    const four = quiet();
    fit(four, 'toaster', 0, 2);
    pin(wasp(four, 6.5, 3.5));
    expect(until(four, () => four.tick > 100).filter((h) => h.is === 'burst')).toHaveLength(4);
    const burnt = quiet();
    fit(burnt, 'toaster', 0, 3);
    const w = pin(wasp(burnt, 6.5, 3.5));
    until(burnt, () => burnt.embers.length > 0);
    const then = w.health;
    for (let i = 0; i < 60; i++) burnt.step();
    expect(w.health).toBeLessThan(then - 1);
    burnt.placed.clear();
    until(burnt, () => burnt.embers.length === 0, 300);
  });
});

describe('rolling pin launcher', () => {
  it('flattens a whole line, once each, then takes an age', () => {
    const sim = quiet();
    fit(sim, 'pin', 0);
    const line = [5, 6.5, 8, 9.5].map((x) => pin(wasp(sim, x, 4)));
    until(sim, () => line.every((w) => w.health < 1000), 300);
    until(sim, () => sim.shots.count === 0);
    expect(line.map((w) => w.health)).toEqual(line.map(() => 1000 - ITEMS.pin.damage));
    expect(sim.placed.get(0)!.reload).toBeGreaterThan(200);
  });

  it('a boomerang hits them again on the way back', () => {
    const sim = quiet();
    fit(sim, 'pin', 0, 3);
    const line = [5, 6.5, 8].map((x) => pin(wasp(sim, x, 4)));
    until(sim, () => sim.shots.count > 0);
    until(sim, () => sim.shots.count === 0);
    expect(line.map((w) => w.health)).toEqual(line.map(() => 1000 - 2 * ITEMS.pin.damage));
  });

  it('only marble goes through walls', () => {
    for (const tier of [1, 2] as const) {
      const sim = quiet();
      // Beside the wall, with one target in the open and one behind it.
      fit(sim, 'pin', 4, tier);
      pin(wasp(sim, 6, 6.3));
      const behind = pin(wasp(sim, 6, 3));
      until(sim, () => sim.shots.count > 0);
      until(sim, () => sim.shots.count === 0);
      expect(behind.health < 1000).toBe(tier === 2);
    }
  });
});

describe('wasps', () => {
  it('hornets shrug off weak hits, and are not put off by candles', () => {
    const sim = quiet();
    fit(sim, 'icing', 0);
    const w = pin(wasp(sim, 5.5, 4, 42, 'hornet'));
    until(sim, () => w.health < 42);
    expect(42 - w.health).toBeCloseTo(ITEMS.icing.damage - WASPS.hornet.hide, 5);

    const way = (kind: 'worker' | 'hornet', candle: boolean) => {
      const s = quiet({ nests: [[3, 1]], spots: [[2, 6]] });
      if (candle) fit(s, 'candle', 0, 2);
      for (let i = 0; i < 40; i++) s.step();
      const cells = s.addWasp(kind, s.level.nests[0]).path;
      return cells.some((c) => Math.floor(s.room.y(c)) === 5 && s.room.x(c) < 6);
    };
    expect([way('worker', false), way('worker', true)]).toEqual([true, false]);
    expect([way('hornet', false), way('hornet', true)]).toEqual([true, true]);
  });

  it('drunks wander, but get the cake home', () => {
    const sim = quiet();
    for (let i = 0; i < 8; i++) wasp(sim, 6.5, 1.5, 11, 'drunk');
    let widest = 0;
    until(sim, () => {
      for (const w of sim.wasps) widest = Math.max(widest, Math.abs(w.sway.x));
      return sim.phase === 'lost';
    });
    expect(widest).toBeGreaterThan(0.5);
  });

  it('a queen keeps coming back until the cake is gone', () => {
    const sim = quiet();
    const queen = wasp(sim, 6.5, 1.5, 520, 'queen');
    until(sim, () => sim.count('stolen') === 1);
    expect(queen.health).toBe(520);
    until(sim, () => sim.phase === 'lost', 60 * 300);
  });

  it('a queen goes for the biggest lot of slices', () => {
    const sim = quiet();
    sim.slices.forEach((s, i) => {
      if (i < 5) Object.assign(s, { is: 'dropped', x: 2.5 + i * 0.2, y: 7.5 });
    });
    fit(sim, 'candle', 1);
    for (let i = 0; i < 30; i++) sim.step();
    const queen = wasp(sim, 9.5, 7.5, 520, 'queen');
    until(sim, () => queen.slice >= 0);
    expect(queen.x).toBeLessThan(4);
  });
});
