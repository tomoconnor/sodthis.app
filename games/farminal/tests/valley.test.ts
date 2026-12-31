import { describe, expect, it } from 'vitest';
import {
  BUILD,
  type Command,
  DEPOT_SILOS,
  DRONE_IDEAS,
  DRONE_JOBS,
  DRONE_KEEP,
  DRONE_SEEDS,
  Farm,
  LAND,
  LESSONS,
  LIE,
  PLOTS,
  plotTiles,
  SEED_DAYS,
  T,
  UPGRADES,
  VALLEY_LESSON,
} from '../src/sim';
import { fresh, play, STYLES } from '../tools/bot';

/** A farm just into the third phase, with money, corn and berries, and no weather. */
function valley(money = 1_000_000): Farm {
  const farm = new Farm(1);
  farm.house = LAND;
  farm.phase = 3;
  farm.lesson = LESSONS.length;
  farm.money = money;
  for (const u of ['corn', 'berries', 'apples'] as const) farm.level[UPGRADES.indexOf(u)] = 1;
  return farm;
}
const ok = (farm: Farm, c: Command): void => expect(farm.run(c), farm.refusal(c) ?? c.do).toBe(true);
const day = (farm: Farm, days = 1): void => {
  for (let d = 0; d < days; d++) {
    farm.weather = 'clear';
    for (const a of farm.ahead) a.weather = 'clear';
    farm.orders = [];
    ok(farm, { do: 'day' });
  }
};
const drones = (farm: Farm, count: number): void => {
  for (let i = 0; i < count; i++) ok(farm, { do: 'drone' });
};
const count = (farm: Farm, plot: number, t: number): number =>
  plotTiles(plot).filter((at) => farm.tile[at] === t).length;
const everyPlot = (farm: Farm): void => {
  for (let round = 0; round < 4; round++)
    for (let plot = 0; plot < PLOTS; plot++) {
      farm.money = 1_000_000;
      farm.run({ do: 'land', plot });
    }
  expect(farm.plotCount).toBe(PLOTS);
};

/** Builds one beside a road, and says where. */
const depot = (farm: Farm): number => {
  const at = [...farm.tile.keys()].find(
    (i) =>
      farm.refusal({ do: 'build', build: 'depot', at: [i] }) === null &&
      farm.covers('depot', [i]).some((t) => farm.byRoad(t)),
  )!;
  ok(farm, { do: 'build', build: 'depot', at: [at] });
  return at;
};

describe('before the third phase', () => {
  it('nothing hints at it', () => {
    const farm = valley();
    farm.phase = 2;
    expect(farm.run({ do: 'land', plot: 1 })).toBe(false);
    expect(farm.run({ do: 'drone' })).toBe(false);
    expect(farm.run({ do: 'build', build: 'depot', at: [plotTiles(5)[0]] })).toBe(false);
    for (const u of ['spray', 'rotors', 'export', 'agent', 'broker', 'soil'] as const)
      expect(farm.priceNext(u)).toBe(null);
  });
  it('leftover jobs are dropped when it begins', () => {
    const farm = valley();
    farm.lesson = VALLEY_LESSON - 1;
    drones(farm, 1);
    expect(farm.lessonNow).toBe(LESSONS[VALLEY_LESSON]);
  });
});

describe('land', () => {
  it('is bought a plot at a time, touching the farm, and costs more each time', () => {
    const farm = valley();
    expect(farm.refusal({ do: 'land', plot: 0 })).toBe('It must touch land you own.');
    expect(farm.refusal({ do: 'land', plot: 5 })).toBe('That is yours already.');
    const price = farm.landPrice(1);
    const had = farm.money;
    ok(farm, { do: 'land', plot: 1 });
    expect(farm.money).toBe(had - price);
    expect(plotTiles(1).every((at) => farm.tile[at] === T.grass)).toBe(true);
    expect(farm.refusal({ do: 'land', plot: 0 })).toBe(null);
    expect(farm.landPrice(13)).toBeGreaterThan(price);
    farm.money = 10;
    expect(farm.run({ do: 'land', plot: 0 })).toBe(false);
  });
  it('by the river is wet in a drought, and sheltered land is sheltered', () => {
    const farm = valley();
    everyPlot(farm);
    farm.weather = 'drought';
    for (let plot = 0; plot < PLOTS; plot++) {
      const at = plotTiles(plot)[112];
      expect(farm.piped()[at], `water on ${plot}`).toBe(LIE[plot] === 'river' ? 1 : 0);
      expect(farm.sheltered()[at], `shelter on ${plot}`).toBe(LIE[plot] === 'calm' ? 1 : 0);
    }
  });
  it('with rich soil gives one more', () => {
    const farm = valley();
    everyPlot(farm);
    const gives = (plot: number): number => {
      const at = plotTiles(plot)[0];
      farm.tile[at] = T.crop;
      farm.crop[at] = 0;
      return farm.gives(at);
    };
    expect(gives(LIE.indexOf('rich'))).toBe(gives(LIE.indexOf('plain')) + 1);
  });
});

describe('drones', () => {
  it('till, sow and pick a whole plot, with no road', () => {
    const farm = valley();
    ok(farm, { do: 'land', plot: 1 });
    drones(farm, 12);
    ok(farm, { do: 'plan', plot: 1, plan: 'wheat' });
    farm.happened = [];
    day(farm, 2);
    expect(count(farm, 1, T.crop)).toBe(225);
    // One line for each tile would be far too many.
    expect(farm.happened.some((h) => h.is === 'planted' || h.is === 'harvested')).toBe(false);
    expect(count(farm, 5, T.crop)).toBe(0);
    const { earned } = farm;
    day(farm, 6);
    expect(farm.earned).toBeGreaterThan(earned);
  });
  it('do so many jobs a day and no more', () => {
    const farm = valley();
    drones(farm, 2);
    ok(farm, { do: 'plan', plot: 5, plan: 'wheat' });
    day(farm);
    expect(farm.yesterday?.did).toBe(2 * DRONE_JOBS);
    expect(farm.yesterday?.left).toBeGreaterThan(0);
    farm.level[UPGRADES.indexOf('rotors')] = 2;
    expect(farm.droneJobs).toBe(4 * DRONE_JOBS);
  });
  it('leave some money, and use seed from the store first', () => {
    const farm = valley();
    drones(farm, 8);
    ok(farm, { do: 'duty', from: 'field', to: 'seeds' });
    ok(farm, { do: 'plan', plot: 5, plan: 'wheat' });
    farm.money = DRONE_KEEP + 1;
    day(farm);
    expect(farm.money).toBeGreaterThanOrEqual(DRONE_KEEP);
    expect(count(farm, 5, T.crop)).toBe(0);
    expect(farm.seedStore).toBe(DRONE_SEEDS);
    day(farm);
    expect(count(farm, 5, T.crop)).toBeGreaterThan(0);
    expect(farm.yesterday?.bought).toBe(0);
  });
  it('store only a few days of seed', () => {
    const farm = valley();
    drones(farm, 1);
    ok(farm, { do: 'duty', from: 'field', to: 'seeds' });
    day(farm, 9);
    expect(farm.seedStore).toBe(SEED_DAYS * DRONE_SEEDS);
  });
  it('are the only ones with ideas', () => {
    const farm = valley();
    farm.stock[0] = 20;
    ok(farm, { do: 'sell', good: 'wheat' });
    expect(farm.ideas).toBe(0);
    drones(farm, 1);
    ok(farm, { do: 'duty', from: 'field', to: 'ideas' });
    day(farm);
    expect(farm.ideas).toBe(DRONE_IDEAS);
  });
  it('plant apples only where it is wet, and take them out when plans change', () => {
    const farm = valley();
    ok(farm, { do: 'land', plot: 4 });
    drones(farm, 20);
    ok(farm, { do: 'plan', plot: 5, plan: 'apples' });
    day(farm, 2);
    expect(count(farm, 5, T.crop)).toBe(0);
    ok(farm, { do: 'plan', plot: 5, plan: 'none' });
    ok(farm, { do: 'plan', plot: 4, plan: 'apples' });
    day(farm, 2);
    expect(count(farm, 4, T.crop)).toBeGreaterThan(100);
    ok(farm, { do: 'plan', plot: 4, plan: 'wheat' });
    for (let i = 0; i < 5; i++) depot(farm);
    day(farm, 14);
    expect(plotTiles(4).some((at) => farm.cropAt(at) === 'apples')).toBe(false);
  });
  it('leave ripe crops standing when there is no room', () => {
    const farm = valley();
    drones(farm, 20);
    ok(farm, { do: 'plan', plot: 5, plan: 'wheat' });
    farm.hold[0] = true;
    day(farm, 12);
    expect(farm.stored).toBeLessThanOrEqual(farm.room);
    expect(farm.yesterday?.full).toBeGreaterThan(0);
  });
  it('need the broker to choose for themselves', () => {
    const farm = valley();
    drones(farm, 8);
    expect(farm.run({ do: 'plan', plot: 5, plan: 'best' })).toBe(false);
    farm.level[UPGRADES.indexOf('broker')] = 1;
    ok(farm, { do: 'plan', plot: 5, plan: 'best' });
    day(farm, 2);
    expect(count(farm, 5, T.crop)).toBeGreaterThan(0);
  });
});

describe('a depot', () => {
  it('holds as much as many silos, beside a road', () => {
    const farm = valley();
    const { room } = farm;
    const road = depot(farm);
    expect(farm.room).toBe(room + DEPOT_SILOS * farm.siloSize);
    ok(farm, { do: 'demolish', at: road });
    expect(farm.room).toBe(room);
    expect(farm.money).toBe(1_000_000 - BUILD.depot.price / 2);
  });
});

describe('the end of the phase', () => {
  it('needs the whole valley, then the tower', () => {
    const farm = valley();
    expect(farm.refusal({ do: 'house' })).toBe('You must own the whole valley first.');
    everyPlot(farm);
    farm.money = 1_000_000;
    ok(farm, { do: 'house' });
    expect(farm.phase).toBe(4);
  });
});

it('the same farm comes back from a save, and carries on the same', () => {
  const farm = valley();
  ok(farm, { do: 'land', plot: 4 });
  drones(farm, 9);
  ok(farm, { do: 'duty', from: 'field', to: 'seeds' });
  ok(farm, { do: 'plan', plot: 4, plan: 'berries' });
  day(farm, 5);
  const again = Farm.restore(JSON.parse(JSON.stringify(farm.snapshot())));
  expect(again.hash()).toBe(farm.hash());
  for (const f of [farm, again]) for (let d = 0; d < 9; d++) ok(f, { do: 'day' });
  expect(again.hash()).toBe(farm.hash());
});

describe.each(STYLES.filter((s) => s.name !== 'wheat only'))('$name bot', (style) => {
  it('gets through the third phase', () => {
    const farm = fresh(2);
    play(farm, style, 700, undefined, 4);
    expect([farm.phase, farm.plotCount]).toEqual([4, PLOTS]);
    // With depots, drones and all, a save of it loads.
    expect(Farm.restore(JSON.parse(JSON.stringify(farm.snapshot()))).hash()).toBe(farm.hash());
  });
});
