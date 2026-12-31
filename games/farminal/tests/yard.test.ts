import { describe, expect, it } from 'vitest';
import {
  ANIMAL,
  BUILD,
  type Command,
  Farm,
  GOOD,
  GOODS,
  type Good,
  goodAt,
  HOUSES,
  RECIPES,
  T,
  UPGRADES,
  WIDE,
  YARD,
} from '../src/sim';
import { fresh, play, STYLES } from '../tools/bot';

/** A farm in the second phase, with money and every idea, and no weather or orders. */
function works(): Farm {
  const farm = new Farm(1);
  farm.house = YARD;
  farm.phase = 2;
  farm.lesson = 99;
  farm.money = 50_000;
  UPGRADES.forEach((u, i) => {
    if (u !== 'hand' && u !== 'machines') farm.level[i] = 1;
  });
  return farm;
}
const recipe = (makes: Good): number => RECIPES.findIndex((r) => r.makes === makes);
const quiet = (farm: Farm): void => {
  for (const a of farm.ahead) a.weather = 'clear';
  farm.orders = [];
};
/** Touching the starting road, from below. */
const BELOW = 16 * WIDE + 13;
const ok = (farm: Farm, c: Command): void => expect(farm.run(c), farm.refusal(c) ?? c.do).toBe(true);
const stock = (farm: Farm, g: Good): number => farm.stock[goodAt(g)];

describe('factories', () => {
  it('are only for the second phase', () => {
    const farm = new Farm(1);
    farm.money = 5000;
    expect(farm.run({ do: 'build', build: 'factory', at: [BELOW] })).toBe(false);
    expect(farm.priceNext('machines')).toBe(null);
  });

  it('turn one thing into another, a batch an hour, until it runs out', () => {
    const farm = works();
    ok(farm, { do: 'build', build: 'factory', at: [BELOW] });
    ok(farm, { do: 'make', at: BELOW + WIDE + 1, recipe: recipe('flour') });
    farm.stock[0] = 7;
    ok(farm, { do: 'hour' });
    expect([stock(farm, 'wheat'), stock(farm, 'flour')]).toEqual([5, 1]);
    for (let h = 0; h < 5; h++) ok(farm, { do: 'hour' });
    expect([stock(farm, 'wheat'), stock(farm, 'flour')]).toEqual([1, 3]);
  });

  it('make more with faster machines', () => {
    const farm = works();
    farm.level[UPGRADES.indexOf('machines')] = 2;
    ok(farm, { do: 'build', build: 'factory', at: [BELOW] });
    ok(farm, { do: 'make', at: BELOW, recipe: recipe('flour') });
    farm.stock[0] = 60;
    for (let h = 0; h < 12; h++) ok(farm, { do: 'hour' });
    expect(stock(farm, 'flour')).toBe(farm.batches);
    expect(farm.batches).toBe(18);
  });

  it('do nothing away from a road', () => {
    const farm = works();
    ok(farm, { do: 'build', build: 'factory', at: [0] });
    ok(farm, { do: 'make', at: 0, recipe: recipe('flour') });
    farm.stock[0] = 10;
    ok(farm, { do: 'hour' });
    expect(stock(farm, 'flour')).toBe(0);
  });

  it('have their ingredients kept back at night, and only those', () => {
    const farm = works();
    ok(farm, { do: 'build', build: 'factory', at: [BELOW] });
    ok(farm, { do: 'make', at: BELOW, recipe: recipe('jam') });
    farm.hour = 12;
    farm.stock[goodAt('berries')] = 50;
    farm.stock[0] = 50;
    quiet(farm);
    ok(farm, { do: 'day' });
    expect([stock(farm, 'berries'), stock(farm, 'wheat')]).toEqual([36, 0]);
  });

  it('let the foreman pick something there is enough for', () => {
    const farm = works();
    ok(farm, { do: 'build', build: 'factory', at: [BELOW] });
    farm.stock[goodAt('milk')] = 40;
    ok(farm, { do: 'make', at: BELOW, recipe: -1 });
    expect(farm.places[0].makes).toBe(recipe('cheese'));
  });

  it('are worth using: every recipe sells for more than what goes in', () => {
    for (const { makes, needs } of RECIPES)
      expect(GOOD[makes].price, makes).toBeGreaterThan(1.1 * needs.reduce((n, [g, k]) => n + GOOD[g].price * k, 0));
  });

  it('go for good when knocked down, for half the price', () => {
    const farm = works();
    ok(farm, { do: 'build', build: 'factory', at: [BELOW] });
    expect(farm.run({ do: 'clear', at: BELOW })).toBe(false);
    const { money } = farm;
    ok(farm, { do: 'demolish', at: BELOW + 1 });
    expect(farm.money).toBe(money + BUILD.factory.price / 2);
    expect([farm.places.length, farm.tile.includes(T.factory)]).toEqual([0, false]);
  });

  it('can be undone, and must fit', () => {
    const farm = works();
    const before = farm.hash();
    ok(farm, { do: 'build', build: 'paddock', at: [BELOW] });
    ok(farm, { do: 'undo' });
    expect(farm.hash()).toBe(before);
    for (const at of [28, WIDE * 28, BELOW - WIDE])
      expect(farm.run({ do: 'build', build: 'paddock', at: [at] })).toBe(false);
  });
});

describe('animals', () => {
  it('eat, give, and share a paddock only with their own kind', () => {
    const farm = works();
    ok(farm, { do: 'build', build: 'paddock', at: [BELOW] });
    ok(farm, { do: 'buy', at: BELOW, animal: 'hens', count: 5 });
    expect(farm.run({ do: 'buy', at: BELOW, animal: 'sheep', count: 1 })).toBe(false);
    expect(farm.run({ do: 'buy', at: BELOW, animal: 'hens', count: ANIMAL.hens.fits })).toBe(false);
    farm.stock[0] = 3;
    farm.hold.fill(true);
    quiet(farm);
    ok(farm, { do: 'day' });
    // Three were fed. The hungry two gave nothing, and are still there.
    expect([stock(farm, 'wheat'), stock(farm, 'eggs'), farm.places[0].count]).toEqual([0, 6, 5]);
  });
});

describe('orders', () => {
  it('keep what they need, pay on their own, and lapse without a fine', () => {
    const farm = works();
    const jam = goodAt('jam');
    farm.orders = [
      { good: jam, count: 10, pays: 2000, until: 5, taken: false },
      { good: 0, count: 500, pays: 9000, until: 2, taken: false },
    ];
    ok(farm, { do: 'take', order: 0 });
    // The works can only take one.
    expect(farm.run({ do: 'take', order: 1 })).toBe(false);
    farm.stock[jam] = 6;
    ok(farm, { do: 'day' });
    expect(farm.stock[jam]).toBe(6);
    farm.stock[jam] = 13;
    const { money } = farm;
    ok(farm, { do: 'hour' });
    expect([farm.stock[jam], farm.filled, farm.money]).toEqual([3, 1, money + 2000]);
    for (let d = 0; d < 3; d++) ok(farm, { do: 'day' });
    expect(farm.orders.some((o) => o.count === 500)).toBe(false);
  });

  it('only ask for things the farm could make', () => {
    const farm = new Farm(4);
    farm.phase = 2;
    farm.house = YARD;
    const asked = new Set<string>();
    for (let d = 0; d < 150; d++) {
      ok(farm, { do: 'day' });
      for (const o of farm.orders) asked.add(GOODS[o.good]);
    }
    expect([...asked].sort()).toEqual(['eggs', 'flour', 'wheat']);
  });
});

describe.each(STYLES.filter((s) => s.name !== 'wheat only'))('$name bot', (style) => {
  it('gets through the second phase', () => {
    const farm = fresh(2);
    play(farm, style, 400, undefined, 3);
    expect([farm.phase, farm.house]).toEqual([3, HOUSES.length - 1]);
    // Whatever happened, a save of it loads.
    expect(Farm.restore(JSON.parse(JSON.stringify(farm.snapshot()))).hash()).toBe(farm.hash());
  });
});
