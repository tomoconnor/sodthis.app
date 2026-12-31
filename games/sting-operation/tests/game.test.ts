import { describe, expect, it } from 'vitest';
import { LEVEL } from '../src/content';
import { ITEMS, SLICES, Shots, Sim, WASPS } from '../src/sim';
import { cluster, play } from '../tools/bots';
import { level, place, quiet, RAW, until } from './helpers';

const total = (sim: Sim) => sim.count('cake') + sim.count('dropped') + sim.count('carried') + sim.count('stolen');

describe('slices', () => {
  it('are taken one at a time, carried home and lost', () => {
    const sim = quiet();
    const w = sim.addWasp('worker', sim.level.nests[0]);
    until(sim, () => w.slice >= 0);
    expect([sim.count('cake'), sim.count('carried')]).toEqual([7, 1]);
    until(sim, () => sim.count('stolen') === 1);
    expect(sim.wasps).toHaveLength(0);
    expect(sim.safe).toBe(7);
  });

  it('drop where the carrier dies, and go back when tapped', () => {
    const sim = quiet();
    const w = sim.addWasp('worker', sim.level.nests[0]);
    until(sim, () => w.slice >= 0);
    const slice = w.slice;
    expect(sim.allows({ do: 'rescue', slice })).toBe(false);
    sim.step([place('icing', 4)]);
    w.health = 1;
    until(sim, () => sim.count('dropped') === 1);
    expect(Math.hypot(sim.slices[slice].x - w.x, sim.slices[slice].y - w.y)).toBeLessThan(0.01);
    sim.step([{ do: 'rescue', slice }]);
    expect(sim.count('cake')).toBe(8);
  });

  it('are picked up by the next wasp if left lying about', () => {
    const sim = quiet();
    Object.assign(sim.slices[0], { is: 'dropped', x: 6.5, y: 4 });
    sim.step([place('candle', 0)]);
    const w = sim.addWasp('worker', sim.level.nests[0]);
    until(sim, () => w.slice === 0, 60 * 6);
    expect(w.y).toBeLessThan(5);
  });

  it('always add up to 8, and losing all of them loses', () => {
    const sim = new Sim(LEVEL);
    while (sim.phase !== 'lost') {
      sim.step(sim.phase === 'build' ? [{ do: 'wave' }] : []);
      expect(total(sim)).toBe(SLICES);
    }
    expect(sim.count('stolen')).toBe(SLICES);
  });

  it('left on the floor go back when a wave is over', () => {
    const sim = new Sim(level());
    sim.step([{ do: 'wave' }]);
    for (let i = 0; i < 5; i++) sim.step([place('icing', i)]);
    until(sim, () => sim.phase === 'won');
    expect(sim.count('dropped')).toBe(0);
  });
});

describe('danger', () => {
  const killAt = (item: 'icing' | 'jar') => {
    const sim = quiet();
    sim.step([place(item, 4)]);
    const w = sim.addWasp('worker', { x: 4.5, y: 6.5 });
    Object.assign(w, { sweet: true });
    until(sim, () => sim.killed === 1);
    return Math.max(...sim.danger);
  };

  it('comes from deaths, more from guns than from traps', () => {
    expect(killAt('icing')).toBeGreaterThan(killAt('jar') * 3);
    expect(killAt('jar')).toBeGreaterThan(0);
  });

  it('halves in about 30 seconds', () => {
    const sim = quiet();
    sim.danger[50] = 1;
    for (let t = 0; t < 60 * 30; t++) sim.step();
    expect(sim.danger[50]).toBeCloseTo(0.5, 1);
  });

  it('is only passed on by a scout that gets home', () => {
    for (const survives of [true, false]) {
      const sim = quiet();
      sim.step([place('icing', 4)]);
      // Never lets it fire, so that nothing else is learnt.
      sim.placed.get(4)!.reload = 1e6;
      const w = sim.addWasp('scout', sim.level.nests[0]);
      until(sim, () => w.doing === 'leave');
      expect([...w.seen]).toEqual([4]);
      expect(Math.max(...sim.danger)).toBe(0);
      if (!survives) w.health = 0;
      until(sim, () => sim.wasps.length === 0);
      expect(Math.max(...sim.danger) > 0).toBe(survives);
      expect(sim.count('cake')).toBe(8);
    }
  });

  it('wears out a perfect kill zone', () => {
    // A gun over the doorway they like best.
    const sim = new Sim(
      level({
        spots: [[8, 6], ...RAW.spots.slice(0, 2)],
        waves: [[{ wasp: 'worker', nest: 0, count: 40, after: 1, every: 50 }]],
      }),
    );
    sim.step([place('icing', 0)]);
    sim.step([place('newspaper', 2)]);
    sim.step([{ do: 'wave' }]);
    const doors: boolean[] = [];
    const done = new Set<number>();
    until(sim, () => {
      for (const w of sim.wasps) {
        if (done.has(w.id) || w.doing !== 'in' || Math.floor(w.y) !== 5) continue;
        done.add(w.id);
        doors.push(w.x > 6);
      }
      return sim.phase !== 'wave' || done.size > 24;
    });
    const right = (a: boolean[]) => a.filter(Boolean).length / a.length;
    expect(right(doors.slice(0, 5))).toBeGreaterThan(right(doors.slice(-10)));
  });
});

describe('defences', () => {
  it('shoot what they can see, with shots that take time', () => {
    const sim = quiet();
    sim.step([place('icing', 0)]);
    const w = sim.addWasp('worker', { x: 5.5, y: 2.5 });
    until(sim, () => sim.shots.count > 0);
    expect(w.health).toBe(WASPS.worker.health);
    const flight = until(sim, () => w.health < WASPS.worker.health).length;
    expect(flight).toBeGreaterThanOrEqual(1);
    expect(w.health).toBe(WASPS.worker.health - ITEMS.icing.damage);
  });

  it('cannot see over anything taller than they stand', () => {
    const map = [...RAW.map];
    map[7] = '#.....t.....#';
    const from = (row: string, spot: number[]) => {
      const m = [...map];
      m[7] = m[8] = row;
      const sim = new Sim(level({ map: m, spots: [spot] }));
      return sim.view(ITEMS.icing.range, 0)[sim.room.cell(5, 7)];
    };
    expect(from('#...w.......#', [1, 7])).toBe(0);
    expect(from('#.ww.ww.....#', [2, 7])).toBe(1);
    expect(from('#.wwt.......#', [2, 7])).toBe(0);
    expect(from('#.ttt.......#', [2, 7])).toBe(1);
    expect(from('#.tt#.......#', [2, 7])).toBe(0);
  });

  it('pick the target they were told to', () => {
    const pick = (aim: 'nearest' | 'strongest' | 'carrier') => {
      const sim = quiet();
      sim.step([place('icing', 0)]);
      sim.step([{ do: 'aim', spot: 0, aim }]);
      const ids: number[] = [];
      for (const [x, health] of [
        [4.5, 3],
        [5.5, 8],
        [6.4, 4],
      ]) {
        const w = sim.addWasp('worker', { x, y: 4.2 });
        w.health = health;
        ids.push(w.id);
      }
      const last = sim.wasps[2];
      last.slice = 0;
      last.doing = 'out';
      sim.slices[0].is = 'carried';
      until(sim, () => sim.placed.get(0)!.target >= 0);
      return ids.indexOf(sim.placed.get(0)!.target);
    };
    expect([pick('nearest'), pick('strongest'), pick('carrier')]).toEqual([0, 1, 2]);
  });

  it('newspaper hits a clump at once, after a windup', () => {
    const sim = quiet();
    sim.step([place('newspaper', 0)]);
    for (let i = 0; i < 3; i++) sim.addWasp('worker', { x: 4.2, y: 4 + i * 0.1 });
    until(sim, () => sim.happened.some((h) => h.is === 'swing'));
    expect(sim.wasps.every((w) => w.health === WASPS.worker.health)).toBe(true);
    until(sim, () => sim.wasps.filter((w) => w.health < WASPS.worker.health).length === 3, 30);
  });

  it('a jar fills, stops working, and works again once emptied', () => {
    const sim = quiet();
    sim.step([place('jar', 4)]);
    const add = () => Object.assign(sim.addWasp('worker', { x: 4.5, y: 7.5 }), { sweet: true });
    for (let i = 0; i < ITEMS.jar.holds; i++) add();
    const before = sim.crumbs;
    until(sim, () => sim.placed.get(4)!.held === ITEMS.jar.holds);
    expect(sim.crumbs).toBe(before + ITEMS.jar.holds * WASPS.worker.pay);
    const spare = add();
    until(sim, () => spare.slice >= 0);
    sim.step([{ do: 'empty', spot: 4 }]);
    add();
    until(sim, () => sim.placed.get(4)!.held === 1);
  });

  it('jars ignore scouts, carriers and wasps with no sweet tooth', () => {
    const sim = quiet();
    sim.step([place('jar', 4)]);
    sim.addWasp('scout', { x: 5, y: 7.5 });
    Object.assign(sim.addWasp('worker', { x: 5, y: 7.5 }), { sweet: false });
    until(sim, () => sim.wasps.length === 0);
    expect(sim.placed.get(4)!.held).toBe(0);
  });
});

describe('shopping', () => {
  it('refunds everything between waves, and nothing during one', () => {
    const sim = new Sim(level({ crumbs: 60 }));
    sim.step([place('icing', 0)]);
    expect(sim.crumbs).toBe(10);
    sim.step([place('jar', 1)]);
    expect(sim.placed.size).toBe(1);
    sim.step([{ do: 'move', from: 0, spot: 3 }]);
    expect([...sim.placed.keys()]).toEqual([3]);
    sim.step([{ do: 'sell', spot: 3 }]);
    expect(sim.crumbs).toBe(60);
    sim.step([place('icing', 0)]);
    sim.step([{ do: 'wave' }]);
    sim.step([
      { do: 'sell', spot: 0 },
      { do: 'move', from: 0, spot: 1 },
    ]);
    expect([...sim.placed.keys()]).toEqual([0]);
    expect(sim.crumbs).toBe(60 - ITEMS.icing.price);
  });

  it('ignores nonsense', () => {
    const sim = new Sim(level());
    const before = sim.crumbs;
    sim.step([
      place('icing', 99),
      { do: 'move', from: 1, spot: 2 },
      { do: 'sell', spot: 0 },
      { do: 'rescue', slice: 0 },
      { do: 'rescue', slice: 50 },
      { do: 'empty', spot: 0 },
      { do: 'aim', spot: 0, aim: 'nearest' },
    ]);
    expect([sim.crumbs, sim.placed.size, sim.count('cake')]).toEqual([before, 0, 8]);
  });
});

describe('shots', () => {
  const shell = { damage: 1, push: 0, bounce: 0, over: 0, from: 0 };
  it('come from a fixed pool that survives being full', () => {
    const shots = new Shots();
    for (let i = 0; i < Shots.MOST; i++) expect(shots.fire(i, 0, 0, 0, 10, shell)).toBe(true);
    expect(shots.fire(0, 0, 0, 0, 10, shell)).toBe(false);
    shots.remove(0);
    expect(shots.x[0]).toBe(Shots.MOST - 1);
    expect(shots.count).toBe(Shots.MOST - 1);
  });
});

describe('repeatable', () => {
  it('gives the same hash for the same seed and commands, and another for another seed', () => {
    const run = (seed: number) => play(LEVEL, cluster, seed).hash;
    expect(run(3)).toBe(run(3));
    expect(run(3)).not.toBe(run(4));
  });

  it('is not changed by looking at forecasts', () => {
    const run = (look: boolean) => {
      const sim = new Sim(LEVEL);
      sim.step([place('icing', 1)]);
      sim.step([{ do: 'wave' }]);
      for (let t = 0; t < 900; t++) {
        if (look && t % 50 === 0) sim.forecast({ item: 'candle', spot: 4 });
        sim.step();
      }
      return sim.hash();
    };
    expect(run(true)).toBe(run(false));
  });
});

it('has no place in the first level that only one gun spot can reach', () => {
  const sim = new Sim(LEVEL);
  const lonely: string[] = [];
  for (let c = 0; c < sim.room.cells; c++) {
    if (!sim.room.open(c)) continue;
    const [x, y] = [sim.room.x(c), sim.room.y(c)];
    // Wasps can hug the wall, so ask about the far edge of the cell.
    const edge = x < 2 ? 1.1 : x > LEVEL.w - 2 ? LEVEL.w - 1.1 : x;
    const spots = LEVEL.spots.filter(
      (s, i) => sim.view(ITEMS.icing.range, i)[c] && Math.hypot(edge - s.x, y - s.y) <= ITEMS.icing.range,
    );
    // From the lower nest to the cake. They all have to cross this.
    if (spots.length < 2 && y > 5 && y < 16) lonely.push(`${x},${y}`);
  }
  expect(lonely).toEqual([]);
});

it('wasps always reach the cake from anywhere near it', () => {
  const sim = quiet();
  const { cake } = sim.level;
  for (let dx = -2.4; dx <= 2.4; dx += 0.15)
    for (let dy = -2.4; dy <= 2.4; dy += 0.15) {
      if (!sim.room.open(sim.room.cell(cake.x + dx, cake.y + dy))) continue;
      const w = sim.addWasp('worker', { x: cake.x + dx, y: cake.y + dy });
      until(sim, () => w.slice >= 0, 60 * 4);
      sim.slices[w.slice].is = 'cake';
      w.slice = -1;
      w.health = 0;
      sim.step();
    }
});
