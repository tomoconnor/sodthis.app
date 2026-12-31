import { StateHash } from '@sodthis/sim-core';
import { describe, expect, it } from 'vitest';
import { riverAt } from '../src/render/ground';
import {
  besideBlock,
  BLOCK_SQUARES,
  BLOCKS,
  BURNS,
  DIES,
  OUTBREAKS,
  SPREADS,
  UNION,
  UNITED,
  blockOf,
  CHOICES,
  Farm,
  HOME_SQUARE,
  HOUSES,
  LAND_SQUARES,
  PLOTS,
  RIVER,
  SKY,
  TERRAIN,
  TOWNS,
  World,
  type WorldAct,
} from '../src/sim';
import { playWorld, WORLD_STYLES } from '../tools/world-bot';

const ok = (world: World, a: WorldAct): void => expect(world.run(a), world.refusal(a) ?? a.act).toBe(true);
const months = (world: World, n: number): void => {
  for (let i = 0; i < n; i++) ok(world, { act: 'month' });
};
/** A world with some blocks already farmed. */
const farmed = (...blocks: number[]): World => {
  const world = new World();
  for (const b of blocks)
    for (const i of BLOCK_SQUARES[b])
      if (!world.farmed[i]) {
        world.farmed[i] = 1;
        world.count++;
      }
  world.picks = CHOICES.map(() => 1);
  world.picks[4] = 0;
  return world;
};
const hash = (world: World): string => {
  const h = new StateHash();
  world.hash(h);
  return h.digest();
};
const HOME = blockOf(HOME_SQUARE);

describe('the map', () => {
  it('has a river where it is drawn', () => {
    RIVER.forEach(([from, to], row) => {
      const at = Math.floor((riverAt(-3 + (row - 15 + 0.5) * 66) + 3) / 66) + 15;
      expect(at, `row ${row}`).toBeGreaterThanOrEqual(from);
      expect(at, `row ${row}`).toBeLessThanOrEqual(to);
    });
  });
  it('can all be reached, and starts at the farm', () => {
    const seen = new Set([HOME_SQUARE]);
    for (const i of seen)
      for (const n of [i % 30 > 0 ? i - 1 : -1, i % 30 < 29 ? i + 1 : -1, i - 30, i + 30])
        if (TERRAIN[n] && TERRAIN[n] !== 'sea') seen.add(n);
    expect(seen.size).toBe(LAND_SQUARES);
    expect(TOWNS.has(HOME)).toBe(false);
  });
});

describe('crews', () => {
  it('farm the block they are sent to, and pay for it', () => {
    const world = new World();
    months(world, 12);
    expect(world.count).toBeGreaterThan(3);
    expect([...world.farmed.keys()].filter((i) => world.farmed[i]).every((i) => blockOf(i) === HOME)).toBe(true);
    const [spent] = [world.money];
    expect(spent).toBeLessThan(80 + 12 * world.income);
  });
  it('only as many blocks at once as there are crews, and in order', () => {
    const world = farmed(HOME);
    world.list = [];
    for (const block of besideBlock(HOME).filter((b) => !world.towns[b])) ok(world, { act: 'send', block });
    expect(world.working).toEqual(world.list.slice(0, 1));
    world.money = 1000;
    ok(world, { act: 'crew' });
    expect(world.working).toEqual(world.list.slice(0, 2));
  });
  it('wait for money and for fertiliser', () => {
    const block = 6;
    const world = farmed(HOME, 20, 14, 13, 12, 7);
    // No blight here, so that only the crew changes the count.
    world.outbreaks = OUTBREAKS.length;
    // Leave only the desert to do.
    for (const i of BLOCK_SQUARES[block])
      if (TERRAIN[i] !== 'desert') {
        world.farmed[i] = 1;
        world.count++;
      }
    world.list = [block];
    world.money = 1e6;
    expect(world.short(block)).toBe('feed');
    const { count } = world;
    months(world, 30);
    expect(world.count).toBe(count);
    world.uses[HOME] = 1;
    months(world, 40);
    expect(world.count).toBeGreaterThan(count);
    const poor = farmed(HOME);
    poor.money = 0;
    expect(poor.short(20)).toBe('money');
  });
  it('work faster with machines', () => {
    const world = farmed(HOME, 20);
    const { pace } = world;
    ok(world, { act: 'use', block: 20, use: 'machines' });
    expect(world.pace).toBe(pace);
    months(world, 4);
    expect(world.pace).toBeGreaterThan(pace);
  });
});

describe('towns', () => {
  const [town] = [...TOWNS.keys()];
  it('must be bought', () => {
    const world = farmed(HOME);
    expect(world.refusal({ act: 'send', block: town })).toBe('People live there.');
    expect(world.run({ act: 'town', block: town })).toBe(false);
    world.money = 5000;
    ok(world, { act: 'town', block: town });
    expect(world.list).toContain(town);
  });
  it('or leave once there is farm on every side', () => {
    const world = farmed(HOME, ...besideBlock(town));
    months(world, 1);
    expect(world.towns[town]).toBe(0);
    expect(world.news).toContainEqual({ is: 'town', block: town, bought: false });
  });
});

describe('blight', () => {
  /** Two plain blocks side by side, used for the same thing, with blight in the first. */
  const sick = (): World => {
    const world = farmed(HOME, 20);
    world.outbreaks = OUTBREAKS.length;
    world.raises = UNION.length;
    world.list = [];
    world.blight[HOME] = 1;
    return world;
  };
  it('breaks out where neighbours are alike', () => {
    const world = farmed(HOME, 20, 14, 15, 9, 27);
    expect(world.count).toBeGreaterThanOrEqual(OUTBREAKS[0]);
    months(world, 1);
    expect(world.blight.filter((n) => n > 0)).toHaveLength(1);
  });
  it('finds nothing where no neighbours are', () => {
    const world = farmed(HOME, 20, 14, 15, 9, 27);
    for (const b of [HOME, 20, 14, 15, 9, 27]) world.uses[b] = (b + Math.floor(b / 6)) % 2;
    months(world, 1);
    expect(world.blight.every((n) => n === 0)).toBe(true);
    expect(world.news).toContainEqual({ is: 'spared' });
  });
  it('spreads, then kills half of the block', () => {
    const world = sick();
    months(world, SPREADS - 1);
    expect(world.blight[20]).toBe(0);
    months(world, 1);
    expect(world.blight[20]).toBe(1);
    const { count } = world;
    months(world, DIES - SPREADS);
    expect(world.blight[HOME]).toBe(0);
    expect(world.count).toBeLessThan(count);
    expect(world.farmed[HOME_SQUARE]).toBe(1);
    expect(world.farmed.reduce((n, on) => n + on, 0)).toBe(world.count);
    expect(world.list).toContain(HOME);
  });
  it('does not spread to a block used for something else', () => {
    const world = sick();
    ok(world, { act: 'use', block: 20, use: 'machines' });
    months(world, SPREADS + 2);
    expect(world.blight[20]).toBe(0);
  });
  it('can be burnt out in time, which takes a crew', () => {
    const world = sick();
    world.list = [14];
    expect(world.working).toEqual([14]);
    ok(world, { act: 'burn', block: HOME });
    expect(world.working).toEqual([]);
    expect(world.refusal({ act: 'burn', block: 20 })).toBe('There is no blight there.');
    const before = [HOME, 20].map((b) => world.countIn(b));
    months(world, BURNS);
    expect([world.blight[HOME], world.blight[20]]).toEqual([0, 0]);
    expect([HOME, 20].map((b) => world.countIn(b))).toEqual(before);
    expect(world.working).toEqual([14]);
  });
  it('is saved', () => {
    const world = sick();
    ok(world, { act: 'burn', block: HOME });
    months(world, 2);
    const again = World.restore(JSON.parse(JSON.stringify(world.snapshot())));
    for (const w of [world, again]) months(w, 20);
    expect(hash(again)).toBe(hash(world));
  });
  it('left alone, costs time but never the game', () => {
    const [handled, ignored] = [true, false].map((careful) => {
      const world = new World();
      playWorld(world, { ...WORLD_STYLES[0], careful }, 3000);
      expect(world.whole).toBe(true);
      return world.month;
    });
    expect(ignored).toBeGreaterThan(handled * 1.1);
    expect(ignored).toBeLessThan(handled * 2);
  });
});

it('towns left alone put their prices up, and hold out together', () => {
  const [town] = [...TOWNS.keys()];
  const world = farmed(HOME, ...besideBlock(town), 14, 15, 9, 27);
  world.outbreaks = OUTBREAKS.length;
  const price = world.townPrice(town);
  expect(world.count).toBeGreaterThanOrEqual(UNION[0]);
  months(world, 1);
  expect(world.townPrice(town)).toBeGreaterThan(price);
  expect([world.united, world.towns[town]]).toEqual([true, 1]);
  // With too few left to hold out, one that is surrounded goes.
  for (const b of [...TOWNS.keys()].slice(1, TOWNS.size - UNITED + 2)) world.towns[b] = 0;
  expect(world.united).toBe(false);
  months(world, 1);
  expect(world.towns[town]).toBe(0);
});

describe('choices', () => {
  it('stop the months until one is made, and cannot be made twice', () => {
    const world = farmed(HOME, 20);
    world.picks = [];
    expect(world.choice).toBe(CHOICES[0]);
    expect(world.run({ act: 'month' })).toBe(false);
    ok(world, { act: 'choose', option: 0 });
    expect(world.choice).toBe(null);
    expect(world.run({ act: 'choose', option: 1 })).toBe(false);
  });
  it('each do something', () => {
    const with_ = (n: number, option: number): World => {
      const world = farmed(HOME, 20);
      world.picks = Array.from({ length: n + 1 }, (_, i) => (i === n ? option : 9));
      return world;
    };
    const plain = farmed(HOME, 20);
    plain.picks = [];
    expect(with_(0, 0).pace).toBeGreaterThan(plain.pace);
    expect(with_(0, 1).income).toBeGreaterThan(plain.income);
    expect(with_(1, 0).costOf('hill').work).toBeLessThan(plain.costOf('hill').work);
    expect(with_(1, 1).costOf('desert').feed).toBeLessThan(plain.costOf('desert').feed);
    expect(with_(2, 1).costOf('plain').money).toBeLessThan(plain.costOf('plain').money);
    expect(with_(3, 0).income).toBeGreaterThan(plain.income);
    expect(with_(3, 1).pace).toBeGreaterThan(plain.pace);
    expect(with_(4, 0).pace).toBeGreaterThan(plain.pace);
    expect(with_(4, 1).townPrice([...TOWNS.keys()][0])).toBe(0);
    const maps = farmed(HOME, 20, 14, 15, 9, 27, 33, 13, 19, 16, 25, 32);
    maps.picks = [0, 0];
    ok(maps, { act: 'choose', option: 0 });
    expect([maps.crews, maps.bought]).toEqual([2, 0]);
  });
});

it('begins when the tower is built, and is saved with the farm', () => {
  const farm = new Farm(1);
  expect(farm.run({ do: 'world', act: 'month' })).toBe(false);
  farm.phase = 3;
  farm.house = SKY - 1;
  for (let round = 0; round < 4; round++)
    for (let plot = 0; plot < PLOTS; plot++) {
      farm.money = 1e7;
      farm.run({ do: 'land', plot });
    }
  farm.money = HOUSES[SKY].price;
  expect(farm.run({ do: 'house' })).toBe(true);
  for (let m = 0; m < 25; m++) farm.run({ do: 'world', act: 'month' });
  const again = Farm.restore(JSON.parse(JSON.stringify(farm.snapshot())));
  expect(again.hash()).toBe(farm.hash());
  for (const f of [farm, again]) for (let m = 0; m < 25; m++) f.run({ do: 'world', act: 'month' });
  expect(again.hash()).toBe(farm.hash());
});

describe.each(WORLD_STYLES)('$name bot', (style) => {
  it('farms the whole world, and any save on the way loads', () => {
    const world = new World();
    for (let most = 25; !world.whole && most < 2000; most += 25) {
      playWorld(world, style, most);
      const again = World.restore(JSON.parse(JSON.stringify(world.snapshot())));
      expect(hash(again)).toBe(hash(world));
    }
    expect(world.whole).toBe(true);
    expect(world.list).toEqual([]);
    expect(BLOCKS).toBe(36);
  });
});
