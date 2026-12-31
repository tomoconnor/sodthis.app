import { describe, expect, it } from 'vitest';
import {
  BUILD,
  edge,
  edgesRound,
  CROP,
  CROPS,
  Farm,
  GRAN_MONEY,
  HOURS,
  HOUSES,
  LESSONS,
  SILO,
  START_MONEY,
  HOME,
  PLOT,
  plotTiles,
  T,
  type UPGRADES,
  WAGE,
  type Weather,
  WIDE,
  YARD,
} from '../src/sim';

/** A farm whose weather is always `weather`. */
function farmIn(weather: Weather = 'clear', seed = 1): Farm {
  const farm = new Farm(seed);
  calm(farm, weather);
  return farm;
}
const calm = (farm: Farm, weather: Weather = 'clear'): void => {
  for (const a of farm.ahead) a.weather = weather;
};
const nextDay = (farm: Farm, weather: Weather = 'clear'): void => {
  calm(farm, weather);
  farm.run({ do: 'day' });
};
const learn = (farm: Farm, what: (typeof UPGRADES)[number]): void => {
  if (what === 'hand') farm.house = Math.max(1, farm.house);
  farm.ideas = 10_000;
  expect(farm.run({ do: 'learn', what })).toBe(true);
};
/** A tile, counted from the corner the farm starts with. */
const tileAt = (x: number, y: number): number => (y + PLOT) * WIDE + x + PLOT;
/** Away from the road and everything else. */
const LONE = tileAt(10, 3);
/** Beside the starting road. */
const HERE = tileAt(15, 14);

describe('crops', () => {
  it('grows wheat in two days, and leaves the soil ready to sow again', () => {
    const farm = farmIn();
    expect(farm.run({ do: 'harvest', at: HERE })).toBe(false);
    expect(farm.run({ do: 'till', at: HERE })).toBe(true);
    expect(farm.run({ do: 'plant', at: HERE, crop: 'wheat' })).toBe(true);
    nextDay(farm);
    expect(farm.ripe(HERE)).toBe(false);
    nextDay(farm);
    expect(farm.ripe(HERE)).toBe(true);
    expect(farm.run({ do: 'harvest', at: HERE })).toBe(true);
    expect([farm.stock[0], farm.stored]).toEqual([1, 1]);
    expect(farm.tile[HERE]).toBe(T.soil);
  });

  it('gives more if it was wet every day, and not if it was dry for one', () => {
    for (const [days, count] of [
      [2, CROP.wheat.wetGives],
      [1, CROP.wheat.gives],
    ]) {
      const farm = farmIn();
      farm.run({ do: 'till', at: HERE });
      farm.run({ do: 'plant', at: HERE, crop: 'wheat' });
      for (let d = 0; d < 2; d++) {
        if (d < days) expect(farm.run({ do: 'water', at: HERE })).toBe(true);
        nextDay(farm);
      }
      expect(farm.gives(HERE)).toBe(count);
    }
  });

  it('grows trees only on wet days, and they fruit again', () => {
    const farm = farmIn();
    farm.money = 500;
    learn(farm, 'apples');
    farm.run({ do: 'till', at: HERE });
    farm.run({ do: 'plant', at: HERE, crop: 'apples' });
    for (let d = 0; d < 5; d++) nextDay(farm);
    expect(farm.age[HERE]).toBe(0);
    for (let d = 0; d < CROP.apples.days; d++) nextDay(farm, 'rain');
    expect(farm.run({ do: 'harvest', at: HERE })).toBe(true);
    expect(farm.cropAt(HERE)).toBe('apples');
    for (let d = 0; d < CROP.apples.again; d++) {
      expect(farm.ripe(HERE)).toBe(false);
      nextDay(farm, 'rain');
    }
    expect(farm.ripe(HERE)).toBe(true);
  });

  it('will not grow what the player has not learnt', () => {
    const farm = farmIn();
    farm.run({ do: 'till', at: HERE });
    expect(farm.run({ do: 'plant', at: HERE, crop: 'corn' })).toBe(false);
    learn(farm, 'corn');
    expect(farm.run({ do: 'plant', at: HERE, crop: 'corn' })).toBe(true);
  });
});

describe('the day', () => {
  it('allows so many jobs, then gets dark', () => {
    const farm = farmIn();
    const reach = farm.reach();
    let done = 0;
    for (let at = 0; at < farm.size; at++) if (reach[at] && farm.run({ do: 'till', at })) done++;
    expect(done).toBe(HOUSES[0].jobs);
    expect(farm.refusal({ do: 'till', at: HERE - WIDE * 3 })).not.toBe(null);
    nextDay(farm);
    expect(farm.jobsLeft).toBe(HOUSES[0].jobs);
  });

  it('only allows work near a road', () => {
    const farm = farmIn();
    expect(farm.refusal({ do: 'till', at: tileAt(0, 0) })).toBe('Too far from a road.');
    farm.run({ do: 'build', build: 'road', at: [tileAt(3, 3)] });
    expect(farm.refusal({ do: 'till', at: tileAt(0, 0) })).toBe(null);
  });
});

describe('water', () => {
  it('flows from a well through joined pipes, and not past a gap', () => {
    const farm = farmIn();
    farm.money = 1000;
    const y = tileAt(0, 5);
    farm.run({ do: 'build', build: 'pipe', at: [y + 6, y + 7, y + 9] });
    expect(farm.piped()[y + 6]).toBe(0);
    farm.run({ do: 'build', build: 'well', at: [y + 5] });
    expect(farm.flowing()[y + 7]).toBe(1);
    expect(farm.flowing()[y + 9]).toBe(0);
    expect(farm.piped()[y + 2 * WIDE + 9]).toBe(1);
    expect(farm.piped()[y + 10]).toBe(0);
  });

  it('dries up in a drought, but a watering can still works', () => {
    const farm = farmIn();
    farm.money = 1000;
    farm.run({ do: 'build', build: 'well', at: [HERE] });
    const [a, b] = [HERE - WIDE - 1, HERE - WIDE - 2];
    for (const at of [a, b]) {
      farm.run({ do: 'till', at });
      farm.run({ do: 'plant', at, crop: 'wheat' });
    }
    farm.run({ do: 'water', at: b });
    nextDay(farm, 'drought');
    expect([farm.dry[a], farm.dry[b]]).toEqual([1, 0]);
  });
});

describe('building', () => {
  it('charges, and undo puts everything back', () => {
    const farm = farmIn();
    farm.run({ do: 'till', at: HERE });
    const before = farm.hash();
    expect(farm.run({ do: 'build', build: 'road', at: [HERE, HERE - 1] })).toBe(true);
    expect(farm.money).toBe(START_MONEY - 20);
    expect(farm.run({ do: 'undo' })).toBe(true);
    expect(farm.hash()).toBe(before);
    expect(farm.run({ do: 'undo' })).toBe(false);
  });

  it('cannot be undone the next day, or once cleared', () => {
    const farm = farmIn();
    farm.run({ do: 'build', build: 'road', at: [HERE] });
    nextDay(farm);
    expect(farm.canUndo).toBe(false);
    farm.run({ do: 'build', build: 'road', at: [HERE - 1] });
    farm.run({ do: 'clear', at: HERE - 1 });
    expect(farm.canUndo).toBe(false);
  });

  it('refuses all of it if any part is blocked or too dear', () => {
    const farm = farmIn();
    const silo = tileAt(13, 14);
    expect(farm.run({ do: 'build', build: 'pipe', at: [HERE, silo] })).toBe(false);
    expect(farm.run({ do: 'build', build: 'pipe', at: [HERE, HERE] })).toBe(false);
    expect(farm.run({ do: 'build', build: 'well', at: [0, 1, 2].map((x) => tileAt(x, 0)) })).toBe(false);
    expect(farm.money).toBe(START_MONEY);
  });

  it('only counts silos beside a road', () => {
    const farm = farmIn();
    expect(farm.room).toBe(SILO);
    farm.run({ do: 'build', build: 'silo', at: [tileAt(0, 0)] });
    expect(farm.room).toBe(SILO);
    farm.run({ do: 'build', build: 'road', at: [tileAt(1, 0)] });
    expect(farm.room).toBe(2 * SILO);
  });
});

describe('hedges', () => {
  it('take up no land, share a side, and shelter both sides', () => {
    const farm = farmIn();
    farm.money = 1000;
    const box = edgesRound(tileAt(5, 2), tileAt(8, 5));
    expect(box.length).toBe(16);
    expect(farm.run({ do: 'build', build: 'hedge', at: box })).toBe(true);
    expect(farm.money).toBe(1000 - 16 * BUILD.hedge.price);
    expect(
      plotTiles(HOME[0])
        .slice(30, 90)
        .every((i) => farm.tile[i] === T.grass),
    ).toBe(true);
    const next = edgesRound(tileAt(9, 2), tileAt(12, 5)).filter((id) => farm.canHedge(id));
    expect(next.length).toBe(12);
    const lee = farm.sheltered();
    // Row 3 of a field in columns 5 to 8: three more tiles on each side.
    expect([1, 2, 5, 8, 11, 12].map((x) => lee[tileAt(x, 3)])).toEqual([0, 1, 1, 1, 1, 0]);
  });

  it('can be undone, or cleared from bare ground', () => {
    const farm = farmIn();
    const before = farm.hash();
    farm.run({ do: 'build', build: 'hedge', at: edgesRound(LONE, LONE) });
    farm.run({ do: 'undo' });
    expect(farm.hash()).toBe(before);
    farm.run({ do: 'build', build: 'hedge', at: edgesRound(LONE, LONE) });
    farm.tile[LONE] = T.soil;
    expect(farm.run({ do: 'prune', at: LONE })).toBe(true);
    expect([farm.hedges.includes(1), farm.tile[LONE]]).toEqual([false, T.soil]);
    farm.tile[LONE] = T.grass;
    farm.run({ do: 'build', build: 'hedge', at: edgesRound(LONE, LONE) });
    expect(farm.run({ do: 'clear', at: LONE })).toBe(true);
    expect(farm.hedges.includes(1)).toBe(false);
    expect(farm.run({ do: 'clear', at: LONE })).toBe(false);
  });

  it('will not grow off the farm or through the house', () => {
    const farm = farmIn();
    expect(farm.canHedge(edge(PLOT, PLOT, false))).toBe(true);
    expect(farm.canHedge(edge(PLOT, PLOT - 1, false))).toBe(false);
    expect(farm.canHedge(edge(WIDE, 0, false))).toBe(false);
    expect(farm.canHedge(edge(0, farm.tall + 1, false))).toBe(false);
    const x = farm.houseAt % WIDE;
    const y = Math.floor(farm.houseAt / WIDE);
    expect([farm.canHedge(edge(x, y, true)), farm.canHedge(edge(x + 1, y, true))]).toEqual([true, false]);
  });
});

describe('pipes under roads', () => {
  const road = tileAt(13, 15);
  const wet = (farm: Farm): number => farm.piped()[road + 6 - 2 * WIDE];
  it('carry water, and leave the road working', () => {
    const farm = farmIn();
    farm.money = 1000;
    farm.run({ do: 'build', build: 'well', at: [road - 1] });
    const reach = [...farm.reach()];
    expect(wet(farm)).toBe(0);
    expect(farm.run({ do: 'build', build: 'pipe', at: [0, 1, 2, 3, 4].map((d) => road + d) })).toBe(true);
    expect(wet(farm)).toBe(1);
    expect([...farm.reach()]).toEqual(reach);
    expect(farm.run({ do: 'build', build: 'pipe', at: [road] })).toBe(false);
  });

  it('can be laid first, and are left when the road is cleared', () => {
    const farm = farmIn();
    farm.run({ do: 'build', build: 'pipe', at: [LONE] });
    const before = farm.hash();
    expect(farm.run({ do: 'build', build: 'road', at: [LONE] })).toBe(true);
    expect([farm.tile[LONE], farm.under[LONE]]).toEqual([T.road, 1]);
    farm.run({ do: 'undo' });
    expect(farm.hash()).toBe(before);
    farm.run({ do: 'build', build: 'road', at: [LONE] });
    farm.run({ do: 'clear', at: LONE });
    expect([farm.tile[LONE], farm.under[LONE]]).toEqual([T.pipe, 0]);
    farm.run({ do: 'clear', at: LONE });
    expect(farm.tile[LONE]).toBe(T.grass);
  });
});

describe('the market', () => {
  it('pays less for each one in a big sale, then recovers', () => {
    const farm = farmIn();
    expect(farm.worth('corn', 200)).toBeLessThan(200 * farm.priceOf('corn'));
    farm.stock[1] = 200;
    farm.run({ do: 'sell', good: 'corn' });
    const low = farm.price[1];
    expect(low).toBeLessThan(1);
    for (const a of farm.ahead) a.push.fill(0);
    nextDay(farm);
    expect(farm.price[1]).toBeGreaterThan(low);
  });

  it('sells overnight unless told to hold', () => {
    const farm = farmIn();
    farm.stock[0] = farm.stock[1] = 10;
    farm.run({ do: 'hold', good: 'corn', on: true });
    nextDay(farm);
    expect([farm.stock[0], farm.stock[1]]).toEqual([0, 10]);
    expect(farm.earned).toBeGreaterThan(0);
    expect(farm.ideas).toBe(Math.floor(farm.earned / 10));
  });

  it('shows a price that comes true if nothing is sold', () => {
    const farm = farmIn();
    const promised = CROPS.map((c) => farm.priceIn(c, 1));
    farm.run({ do: 'day' });
    expect(CROPS.map((c) => farm.priceOf(c))).toEqual(promised);
  });
});

describe('weather', () => {
  const planted = (): Farm => {
    const farm = farmIn();
    farm.money = 5000;
    const reach = farm.reach();
    for (let at = 0; at < farm.size; at++) {
      if (!reach[at] || farm.tile[at] !== T.grass) continue;
      farm.jobs = 0;
      farm.run({ do: 'till', at });
      farm.run({ do: 'plant', at, crop: 'wheat' });
    }
    return farm;
  };
  const growing = (farm: Farm): number => farm.tile.reduce((n, t) => n + (t === T.crop ? 1 : 0), 0);

  it('storms ruin one patch and leave buildings alone', () => {
    const farm = planted();
    const before = growing(farm);
    const roads = farm.tile.filter((t) => t === T.road).length;
    nextDay(farm, 'storm');
    const storm = farm.happened.find((h) => h.is === 'storm');
    expect(storm?.is === 'storm' && before - growing(farm)).toBe(storm?.is === 'storm' && storm.lost);
    expect(before - growing(farm)).toBeLessThanOrEqual(25);
    expect(farm.tile.filter((t) => t === T.road).length).toBe(roads);
  });

  it('frost ruins every crop, but only the fruit on trees', () => {
    const farm = planted();
    learn(farm, 'apples');
    farm.tile[HERE] = T.crop;
    farm.crop[HERE] = 3;
    farm.age[HERE] = 6;
    nextDay(farm, 'frost');
    expect(growing(farm)).toBe(1);
    expect(farm.cropAt(HERE)).toBe('apples');
    expect(farm.age[HERE]).toBeLessThanOrEqual(1);
  });

  it('spares whatever a hedge shelters', () => {
    for (const weather of ['storm', 'frost'] as const) {
      const farm = planted();
      expect(farm.run({ do: 'build', build: 'hedge', at: edgesRound(HERE - 3 * WIDE - 4, HERE) })).toBe(true);
      const lee = farm.sheltered();
      const safe = [...lee.keys()].filter((i) => lee[i] && farm.tile[i] === T.crop);
      expect(safe.length).toBeGreaterThan(8);
      for (let d = 0; d < 12; d++) nextDay(farm, weather);
      expect(safe.every((i) => farm.tile[i] === T.crop)).toBe(true);
    }
  });

  it('is never worse than rain in the first week', () => {
    for (let seed = 0; seed < 200; seed++) {
      const farm = new Farm(seed);
      for (let d = 0; d < 7; d++) {
        farm.run({ do: 'day' });
        expect(['clear', 'rain']).toContain(farm.weather);
      }
    }
  });
});

describe('farmhands', () => {
  it('pick, sow the same crop again, and are paid for each job', () => {
    const farm = farmIn();
    learn(farm, 'hand');
    farm.run({ do: 'till', at: HERE });
    farm.run({ do: 'plant', at: HERE, crop: 'wheat' });
    nextDay(farm);
    nextDay(farm);
    const { money, seeds } = farm;
    farm.run({ do: 'hour' });
    expect(farm.stock[0]).toBe(1);
    farm.run({ do: 'hour' });
    expect(farm.cropAt(HERE)).toBe('wheat');
    expect([farm.money, farm.seeds]).toEqual([money - 2 * WAGE, seeds - 1]);
    farm.run({ do: 'hour' });
    expect(farm.money).toBe(money - 2 * WAGE);
  });

  it('work the same whether the day is watched or skipped', () => {
    const make = (): Farm => {
      const farm = farmIn();
      learn(farm, 'hand');
      for (let i = 0; i < 12; i++) {
        farm.run({ do: 'till', at: HERE - WIDE * 2 + i - 6 });
        farm.run({ do: 'plant', at: HERE - WIDE * 2 + i - 6, crop: 'wheat' });
      }
      nextDay(farm);
      nextDay(farm);
      return farm;
    };
    const watched = make();
    const skipped = make();
    for (let h = 0; h < HOURS; h++) expect(watched.run({ do: 'hour' })).toBe(true);
    expect(watched.run({ do: 'hour' })).toBe(false);
    nextDay(watched);
    nextDay(skipped);
    expect(watched.hash()).toBe(skipped.hash());
  });
});

describe('the farmhouse', () => {
  it('costs money, gives longer days and beds, and the last one ends the phase', () => {
    const farm = farmIn();
    expect(farm.run({ do: 'house' })).toBe(false);
    farm.ideas = 1000;
    expect(farm.refusal({ do: 'learn', what: 'hand' })).toBe('Needs a bigger house.');
    farm.money = HOUSES.reduce((n, h) => n + h.price, 0);
    while (farm.phase === 1) {
      const jobs = farm.jobsADay;
      expect(farm.run({ do: 'house' })).toBe(true);
      expect(farm.jobsADay).toBeGreaterThanOrEqual(jobs);
      if (farm.house === 1) expect(farm.run({ do: 'learn', what: 'hand' })).toBe(true);
    }
    expect(farm.house).toBe(YARD);
  });

  it('cannot be cleared or built on', () => {
    const farm = farmIn();
    for (const at of farm.homeTiles) {
      expect(farm.run({ do: 'clear', at })).toBe(false);
      expect(farm.run({ do: 'build', build: 'pipe', at: [at] })).toBe(false);
    }
  });
});

describe('lessons', () => {
  const at = (n: number): Farm => {
    const farm = farmIn();
    farm.lesson = LESSONS.findIndex((l) => 'have' in l.count && l.count.have === 'silos') + n;
    farm.money = 1000;
    return farm;
  };
  const silo = tileAt(14, 16);

  it('count jobs, pay, and move on', () => {
    const farm = farmIn();
    for (let i = 0; i < LESSONS[0].goal; i++) {
      expect(farm.lessonCount).toBe(i);
      farm.run({ do: 'till', at: HERE - WIDE * 2 - i });
    }
    expect([farm.lesson, farm.lessonDone, farm.money]).toEqual([1, 0, START_MONEY + LESSONS[0].pays]);
  });

  it('can be skipped, for no pay', () => {
    const farm = farmIn();
    farm.run({ do: 'skip' });
    expect([farm.lesson, farm.money]).toEqual([1, START_MONEY]);
  });

  it('cannot be paid twice by undoing', () => {
    const farm = at(0);
    const before = farm.hash();
    farm.run({ do: 'build', build: 'silo', at: [silo] });
    expect(farm.lesson).toBe(7);
    farm.run({ do: 'undo' });
    expect(farm.hash()).toBe(before);
  });

  it('only count pipes that carry water', () => {
    const farm = at(1);
    farm.run({ do: 'build', build: 'well', at: [LONE] });
    expect(farm.lessonNow?.job).toContain('pipes');
    farm.run({ do: 'build', build: 'pipe', at: [LONE + 2, LONE + 3] });
    expect(farm.lessonCount).toBe(0);
    farm.run({ do: 'build', build: 'pipe', at: [LONE + 1] });
    expect(farm.lessonCount).toBe(3);
  });
});

describe('Gran', () => {
  it('helps whenever nothing is left to sell, sow or pick', () => {
    const farm = farmIn();
    farm.money = 0;
    farm.seeds = 0;
    nextDay(farm);
    expect([farm.rescued, farm.money]).toEqual([1, GRAN_MONEY]);
    nextDay(farm);
    expect(farm.rescued).toBe(1);
  });

  it('gives enough to start again even after everything was cleared', () => {
    const farm = farmIn();
    for (let at = 0; at < farm.size; at++) farm.run({ do: 'clear', at });
    farm.money = 0;
    farm.seeds = 0;
    nextDay(farm);
    const at = LONE;
    expect(farm.run({ do: 'build', build: 'road', at: [at] })).toBe(true);
    expect(farm.run({ do: 'build', build: 'silo', at: [at + 1] })).toBe(true);
    expect(farm.run({ do: 'till', at: at + 2 })).toBe(true);
    expect(farm.run({ do: 'plant', at: at + 2, crop: 'wheat' })).toBe(true);
    nextDay(farm);
    nextDay(farm);
    expect(farm.run({ do: 'harvest', at: at + 2 })).toBe(true);
  });

  it('stays away while there is something in the ground', () => {
    const farm = farmIn();
    farm.run({ do: 'till', at: HERE });
    farm.run({ do: 'plant', at: HERE, crop: 'wheat' });
    farm.money = 0;
    farm.seeds = 0;
    nextDay(farm);
    expect(farm.rescued).toBe(0);
  });
});
