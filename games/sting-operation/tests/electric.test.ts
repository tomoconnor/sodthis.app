import { describe, expect, it } from 'vitest';
import { FUSE, inBeam, ITEMS, Steam, type WaspKind, WAYS } from '../src/sim';
import { quiet, RAW, until } from './helpers';
import { fit, pin, wasp } from './kit';

const EAST = 2;

describe('desk fan', () => {
  it('blows the way it is pointed, and only there', () => {
    const speed = (way: number, y: number) => {
      const sim = quiet();
      fit(sim, 'fan', 0);
      sim.step([{ do: 'turn', spot: 0, way }]);
      // Long enough to turn round, and clear of the tick when wasps think again.
      for (let i = 0; i < 100; i++) sim.step();
      const w = wasp(sim, 5, y);
      // The same way in for both, so that only the wind differs.
      w.path = [0, 1, 2, 3].map((d) => sim.room.cell(5, y + d));
      for (let i = 0; i < 12; i++) sim.step();
      return w.vx;
    };
    const WEST = 6;
    expect(speed(EAST, 4)).toBeGreaterThan(speed(WEST, 4) + 1);
    // Outside the wind, only the choice of route differs.
    expect(Math.abs(speed(EAST, 1.5) - speed(WEST, 1.5))).toBeLessThan(0.4);
  });

  it.each(['worker', 'scout', 'drunk', 'hornet', 'queen'] as WaspKind[])(
    'never traps a %s, even wet, laden and against a headwind in every doorway',
    (kind) => {
      const sim = quiet({ map: RAW.map });
      for (const [spot, way] of [
        [2, 0],
        [3, 0],
        [4, 0],
      ] as const) {
        fit(sim, spot === 4 ? 'spray' : 'fan', spot, 2);
        if (spot !== 4) sim.step([{ do: 'turn', spot, way }]);
      }
      const w = wasp(sim, 6.5, 1.5, 1e6, kind);
      until(sim, () => sim.phase === 'lost' || w.slice >= 0 || !sim.wasps.includes(w), 60 * 240);
      until(sim, () => !sim.wasps.includes(w) || sim.count('stolen') > 0, 60 * 240);
    },
  );

  it('oscillates about the way it was pointed', () => {
    const sim = quiet();
    const it = fit(sim, 'fan', 0, 3);
    sim.step([{ do: 'turn', spot: 0, way: EAST }]);
    let [low, high] = [1, -1];
    for (let i = 0; i < 900; i++) {
      sim.step();
      if (i > 300) [low, high] = [Math.min(low, it.hy), Math.max(high, it.hy)];
    }
    expect(low).toBeLessThan(-0.6);
    expect(high).toBeGreaterThan(0.6);
    expect(it.hx).toBeGreaterThan(0);
  });
});

describe('steam', () => {
  it('spreads and fades, and never gets into walls', () => {
    const { room } = quiet();
    const steam = new Steam(room);
    steam.add({ x: 3.5, y: 4.5 }, 2);
    const total = () => steam.thick.reduce((a, b) => a + b, 0);
    let last = total();
    for (let i = 0; i < 400 && steam.any; i++) {
      steam.spread();
      expect(total()).toBeLessThan(last + 1e-9);
      last = total();
      for (let c = 0; c < room.cells; c++) if (!room.open(c)) expect(steam.thick[c]).toBe(0);
    }
    expect(steam.any).toBe(false);
  });

  it('is blown along by a fan', () => {
    const middle = (fan: boolean) => {
      const sim = quiet();
      if (fan) {
        fit(sim, 'fan', 0);
        sim.step([{ do: 'turn', spot: 0, way: EAST }]);
      }
      for (let i = 0; i < 60; i++) sim.step();
      sim.steam.add({ x: 5, y: 4 }, 3);
      for (let i = 0; i < 60; i++) sim.step();
      let [sum, x] = [0, 0];
      sim.steam.thick.forEach((s, c) => {
        sum += s;
        x += s * sim.room.x(c);
      });
      return x / sum;
    };
    expect(middle(true)).toBeGreaterThan(middle(false) + 0.5);
  });

  it('hides the smell of cake', () => {
    const sim = quiet();
    const at = sim.room.cell(6, 8);
    const before = sim.smell[at];
    sim.steam.add({ x: 6, y: 8 }, 2);
    sim.disturb();
    for (let i = 0; i < 20; i++) sim.step();
    expect(sim.smell[at]).toBeLessThan(before / 2);
  });

  it('loses wasps and scalds them a little, but they get through in the end', () => {
    const time = (steam: boolean) => {
      const sim = quiet();
      const w = wasp(sim, 6.5, 1.5);
      until(sim, () => {
        if (steam) for (let c = 0; c < sim.room.cells; c++) if (sim.room.open(c)) sim.steam.thick[c] = 1;
        sim.steam.any = steam;
        return w.slice >= 0;
      });
      return [sim.tick, w.health];
    };
    const [plain, well] = time(false);
    const [lost, hurt] = time(true);
    expect(lost).toBeGreaterThan(plain * 1.3);
    expect(well).toBe(1000);
    expect(hurt).toBeLessThan(1000);
  });
});

describe('kettle', () => {
  it('boils, pours out steam, and boils again', () => {
    const sim = quiet();
    fit(sim, 'kettle', 4);
    const at = until(sim, () => sim.happened.some((h) => h.is === 'boil'));
    expect(at).toBeDefined();
    until(sim, () => sim.steam.thick[sim.room.cell(6, 8)] > 0.3);
    until(sim, () => sim.happened.some((h) => h.is === 'boil'), ITEMS.kettle.reload + ITEMS.kettle.windup + 5);
  });

  it('a whistle sends wasps away', () => {
    const sim = quiet();
    fit(sim, 'kettle', 4, 2);
    until(sim, () => sim.happened.some((h) => h.is === 'boil') || sim.placed.get(4)!.reload === 1);
    const w = wasp(sim, 7.5, 8);
    until(sim, () => sim.happened.some((h) => h.is === 'whistle'));
    for (let i = 0; i < 30; i++) sim.step();
    expect(Math.hypot(w.x - 6, w.y - 8)).toBeGreaterThan(2.2);
  });
});

describe('microwave', () => {
  const set = (tier: 0 | 1 | 2 | 3 = 0) => {
    const sim = quiet();
    fit(sim, 'microwave', 0, tier);
    sim.step([{ do: 'turn', spot: 0, way: EAST }]);
    for (let i = 0; i < 60; i++) sim.step();
    return sim;
  };

  it('pops everything in front of it, and nothing behind', () => {
    const sim = set();
    const front = [5, 6, 7].map((x) => pin(wasp(sim, x, 4, 8)));
    const back = pin(wasp(sim, 1.5, 4, 8));
    const heard = until(sim, () => front.every((w) => w.health <= 0), ITEMS.microwave.windup);
    expect(heard.filter((h) => h.is === 'pop').length).toBe(3);
    expect(back.health).toBe(8);
  });

  it('pings, then takes a long time to charge', () => {
    const sim = set();
    pin(wasp(sim, 5, 4));
    until(sim, () => sim.happened.some((h) => h.is === 'ping'));
    const heat = sim.wasps[0].heat;
    for (let i = 0; i < 200; i++) sim.step();
    expect(sim.wasps[0].heat).toBeLessThan(heat);
    until(sim, () => sim.wasps[0].heat > heat + 0.1, ITEMS.microwave.reload);
  });

  it('a turntable goes all the way round, and defrost never stops', () => {
    const table = set(2);
    const back = pin(wasp(table, 1.5, 4, 1e6));
    pin(wasp(table, 5, 4, 1e6));
    until(table, () => back.heat > 0, 60 * 30);
    const defrost = set(3);
    const w = pin(wasp(defrost, 5, 4, 1e6));
    let last = 0;
    for (let i = 0; i < 600; i++) {
      defrost.step();
      expect(w.heat).toBeGreaterThan(last);
      last = w.heat;
    }
  });

  it('beams widen as they go', () => {
    const at = { x: 0, y: 0 };
    expect(inBeam(at, WAYS[EAST], 5, 0.5, 4, 2)).toBe(true);
    expect(inBeam(at, WAYS[EAST], 5, 0.5, 1, 2)).toBe(false);
    expect(inBeam(at, WAYS[EAST], 5, 0.5, -1, 0)).toBe(false);
    expect(inBeam(at, WAYS[EAST], 5, 0.5, 6, 0)).toBe(false);
  });
});

describe('bug zapper', () => {
  const taught = (tier: 0 | 2) => {
    const sim = quiet();
    fit(sim, 'zapper', 0, tier);
    const near = [2.5, 3.5].map((y) => pin(wasp(sim, 4, y)));
    const far = pin(wasp(sim, 9, 4));
    for (let i = 0; i < 200; i++) sim.step();
    expect(near.every((w) => w.health < 1000)).toBe(true);
    expect(far.health).toBe(1000);
    return sim.danger[sim.room.cell(3, 4)];
  };
  it('hurts everything near it, and teaches wasps to keep away, but blue light hardly does', () => {
    expect(taught(0)).toBeGreaterThan(0.8);
    expect(taught(2)).toBeLessThan(0.3);
  });
});

describe('power', () => {
  /** Three zappers draw 6 between them. */
  const busy = (power: number) => {
    const sim = quiet({ power });
    for (const [spot, x, y] of [
      [0, 3, 2.5],
      [1, 10, 2.5],
      [2, 3, 7],
    ]) {
      fit(sim, 'zapper', spot);
      pin(wasp(sim, x, y));
    }
    sim.step();
    sim.step();
    return sim;
  };

  it('is only used while something works', () => {
    const sim = quiet({ power: 10 });
    fit(sim, 'zapper', 0);
    for (let i = 0; i < 10; i++) sim.step();
    expect(sim.used).toBe(0);
    expect(sim.demand).toBe(ITEMS.zapper.watts);
    pin(wasp(sim, 3, 2.5));
    for (let i = 0; i < 3; i++) sim.step();
    expect(sim.used).toBe(ITEMS.zapper.watts);
  });

  it('trips after a warning, stays off until reset, and then comes back', () => {
    const sim = busy(5);
    expect(sim.used).toBe(6);
    expect(sim.allows({ do: 'fuse' })).toBe(false);
    const heard = until(sim, () => sim.tripped, FUSE.warn + 5);
    expect(sim.tick).toBeGreaterThan(FUSE.warn);
    expect(heard.some((h) => h.is === 'tripped') || sim.happened.some((h) => h.is === 'tripped')).toBe(true);
    const health = sim.wasps.map((w) => w.health);
    for (let i = 0; i < 300; i++) sim.step();
    expect(sim.wasps.map((w) => w.health)).toEqual(health);
    expect([sim.used, sim.tripped]).toEqual([0, true]);
    sim.step([{ do: 'fuse' }]);
    expect(sim.allows({ do: 'fuse' })).toBe(false);
    expect(until(sim, () => !sim.tripped, FUSE.reset + 1)).toBeDefined();
    until(sim, () => sim.wasps[0].health < health[0], 60);
  });

  it('does not trip once something is switched off, or with no limit', () => {
    const sim = busy(5);
    sim.step([{ do: 'switch', spot: 0 }]);
    for (let i = 0; i < 600; i++) sim.step();
    expect([sim.used, sim.tripped]).toEqual([4, false]);
    const free = busy(0);
    for (let i = 0; i < 600; i++) free.step();
    expect(free.tripped).toBe(false);
  });

  it('does not matter to things with no plug', () => {
    const sim = busy(5);
    fit(sim, 'icing', 4);
    const w = pin(wasp(sim, 6, 6.5));
    until(sim, () => sim.tripped);
    const { health } = w;
    until(sim, () => w.health < health, 120);
    expect(sim.allows({ do: 'switch', spot: 4 })).toBe(false);
  });
});
