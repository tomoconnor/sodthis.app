import { describe, expect, it } from 'vitest';
import { BLADE_REACH, CELL_CAP, dozerRadius, MoveKind, MoveLog, Sim, WING_THICK, type DozerStats } from '../src/sim';
import { cell, DOWN, DOZER, ledger, level, misplaced, run, STILL, totalsAgree, UP, wander } from './helpers';

const heaps = [
  { gem: 'a', x: 20, z: 20, radius: 14, height: 9 },
  { gem: 'b', x: 34, z: 26, radius: 12, height: 8 },
  { gem: 'c', x: 24, z: 40, radius: 9, height: 6 },
];

/** A room with a bed of gems four deep ahead of the dozer, and bare ground beyond it. */
function bed(stats: Partial<DozerStats> = {}, gem = 0): Sim {
  const sim = new Sim(
    level(60, 110, {
      start: { x: 31, z: 95 },
      dozer: { ...DOZER, ...stats },
      pits: [{ id: 'pit', x: 8, z: 98, w: 4, d: 4 }],
    }),
  );
  for (let z = 65; z < 85; z++) for (let x = 14; x < 48; x++) sim.field.put(cell(sim, x, z), gem, 4);
  return sim;
}

/** Weight on the blade after pushing through the bed and out across bare ground. */
function carried(stats: Partial<DozerStats>, gem = 0): number {
  const sim = bed(stats, gem);
  for (let i = 0; i < 3000 && sim.z > 38; i++) sim.step(UP);
  expect(sim.z).toBeLessThan(39);
  return sim.load / sim.level.gems[gem].weight;
}

describe('conservation', () => {
  it.each([1, 2, 3])('keeps every gem of every type while driving about (path %i)', (seed) => {
    const sim = new Sim(level(60, 60, { heaps, pits: [{ id: 'pit', x: 26, z: 28, w: 10, d: 8 }] }));
    expect(Math.min(...sim.started)).toBeGreaterThan(200);
    for (const input of wander(seed, 2400)) {
      sim.step(input);
      expect(ledger(sim)).toEqual(sim.started);
    }
    expect(totalsAgree(sim)).toBe(true);
    expect(misplaced(sim)).toBe(0);
    expect(sim.field.sold.reduce((s, n) => s + n)).toBeGreaterThan(0);
    expect(sim.money).toBe(sim.field.sold.reduce((s, n, t) => s + n * sim.level.gems[t].value, 0));
  });
});

describe('blade sweep', () => {
  it.each([5, 16, 40, 300, 1500])('misses nothing at %i cells a second', (speed) => {
    const sim = new Sim(level(60, 110, { start: { x: 31, z: 95 } }));
    sim.stats = { ...sim.stats, speed };
    sim.speed = speed;
    const half = Math.floor(sim.stats.width / 2);
    for (let z = 40; z < 80; z += 3) for (let x = 31 - half; x < 31 + half; x++) sim.field.put(cell(sim, x, z), 0, 1);
    for (let i = 0; i < 2000 && sim.z > 30; i++) sim.step(UP);
    let behind = 0;
    for (let z = Math.ceil(sim.z); z < 80; z++)
      for (let x = 31 - half; x < 31 + half; x++) behind += sim.field.total[cell(sim, x, z)];
    expect(behind).toBe(0);
  });

  it('never leaves a gem under the blade, even when turning at full speed', () => {
    const sim = new Sim(level(60, 60, { heaps }));
    for (const input of wander(9, 1500)) {
      sim.step(input);
      if (sim.lifted) continue;
      // Any cell holding one of these points has its middle under the blade.
      for (let u = -3.5; u <= 3.5; u += 0.5) {
        const v = BLADE_REACH - 0.8;
        expect(sim.field.total[cell(sim, sim.x + sim.hx * v - sim.hz * u, sim.z + sim.hz * v + sim.hx * u)]).toBe(0);
      }
    }
  });

  it('swings right round with most of its load when the stick is pulled back', () => {
    const sim = bed();
    while (sim.z > 52) sim.step(UP);
    const before = sim.load;
    expect(before).toBeGreaterThan(40);
    for (let i = 0; i < 200 && sim.hz < 0.995; i++) {
      sim.step(DOWN);
      expect(sim.lifted).toBe(false);
    }
    expect(sim.hz).toBeGreaterThan(0.99);
    expect(sim.load).toBeGreaterThan(before * 0.7);
  });

  it('lifts the blade when backing out, and leaves the heap where it is', () => {
    const sim = bed();
    for (let i = 0; i < 300 && sim.z > 80; i++) sim.step(UP);
    run(sim, STILL, 30);
    const load = sim.load;
    expect(load).toBeGreaterThan(40);
    const ahead = () => {
      let n = 0;
      for (let z = 60; z < Math.floor(front); z++) for (let x = 27; x < 36; x++) n += sim.field.total[cell(sim, x, z)];
      return n;
    };
    const front = sim.z - BLADE_REACH;
    const before = ahead();
    sim.speed = -1; // As when jammed.
    run(sim, DOWN, 5);
    expect(sim.lifted).toBe(true);
    expect(sim.z).toBeGreaterThan(front + BLADE_REACH + 0.3);
    expect(ahead()).toBeGreaterThan(before * 0.85);
  });
});

describe('spilling', () => {
  it('fills up, then sheds off both ends', () => {
    const sim = bed();
    const spilt = [0, 0];
    let most = 0;
    run(sim, UP, 260, () => {
      const { data, count } = sim.field.log;
      for (let i = 0; i < count; i++) {
        if (data[i * MoveLog.STRIDE + 3] === MoveKind.Spill)
          spilt[data[i * MoveLog.STRIDE + 1] % sim.level.w < 31 ? 0 : 1]++;
      }
      if (sim.z < 55) most = Math.max(most, sim.load);
    });
    expect(Math.min(...spilt)).toBeGreaterThan(50);
    expect(Math.abs(spilt[0] - spilt[1])).toBeLessThan(0.15 * (spilt[0] + spilt[1]));
    expect(most).toBeLessThan(DOZER.width * DOZER.height * (DOZER.height + 1));
  });

  it('a wider blade, a taller blade and side plates each carry clearly more', () => {
    const base = carried({});
    expect(base).toBeGreaterThan(40);
    expect(carried({ width: 14 })).toBeGreaterThan(base * 1.4);
    expect(carried({ height: 6 })).toBeGreaterThan(base * 1.25);
    expect(carried({ plates: 5 })).toBeGreaterThan(base * 1.25);
  });

  /** Load just after leaving a bed of gems at a given heading, and again 45 cells later. */
  const slanted = (x: number, z: number): [number, number] => {
    const sim = new Sim(
      level(200, 200, { start: { x: 100, z: 100 }, pits: [{ id: 'pit', x: 10, z: 180, w: 4, d: 4 }] }),
    );
    const len = Math.sqrt(x * x + z * z);
    sim.hx = x / len;
    sim.hz = z / len;
    const along = (px: number, pz: number) => (px - 100) * sim.hx + (pz - 100) * sim.hz;
    const { hx, hz } = sim;
    for (let cz = 0; cz < 200; cz++) {
      for (let cx = 0; cx < 200; cx++) {
        const v = along(cx, cz);
        if (v > 10 && v < 28 && Math.abs((cz - 100) * hx - (cx - 100) * hz) < 18)
          sim.field.put(cell(sim, cx, cz), 0, 4);
      }
    }
    while (along(sim.x, sim.z) < 30) sim.step({ x, z });
    const first = sim.load;
    while (along(sim.x, sim.z) < 75) sim.step({ x, z });
    return [first, sim.load];
  };

  it('carries a load across open ground in every direction, not just along the grid', () => {
    const [, straight] = slanted(0, -64);
    for (const [x, z] of [
      [17, -62],
      [32, -55],
      [45, -45],
      [55, -32],
      [64, 0],
      [45, 45],
      [-22, 60],
      [-55, -32],
    ]) {
      const [first, last] = slanted(x, z);
      expect(last).toBeGreaterThan(first * 0.75);
      expect(last).toBeGreaterThan(straight * 0.6);
    }
  });

  it('keeps most of its load through a right-angle turn', () => {
    const sim = new Sim(level(120, 120, { start: { x: 40, z: 105 }, pits: [{ id: 'pit', x: 8, z: 108, w: 4, d: 4 }] }));
    for (let z = 80; z < 95; z++) for (let x = 20; x < 60; x++) sim.field.put(cell(sim, x, z), 0, 3);
    while (sim.z > 65) sim.step(UP);
    const before = sim.load;
    run(sim, { x: 64, z: 0 }, 90);
    expect(sim.hx).toBeGreaterThan(0.99);
    expect(sim.load).toBeGreaterThan(before * 0.7);
  });

  it('comes out of a heap much taller than the blade with a full load', () => {
    const deep = (rows: number): number => {
      const sim = new Sim(
        level(60, 110, {
          start: { x: 31, z: 95 },
          dozer: { ...DOZER, power: 200 },
          pits: [{ id: 'pit', x: 8, z: 98, w: 4, d: 4 }],
        }),
      );
      for (let z = 65; z < 80; z++) for (let x = 8; x < 54; x++) sim.field.put(cell(sim, x, z), 0, rows);
      for (let i = 0; i < 3000 && sim.z > 38; i++) sim.step(UP);
      expect(sim.z).toBeLessThan(39);
      return sim.load;
    };
    expect(deep(12)).toBeGreaterThan(deep(4) * 0.85);
  });

  it('a weak engine carries fewer heavy gems, and goes slower', () => {
    expect(carried({ power: 60 }, 2)).toBeLessThan(carried({ power: 1000 }, 2) * 0.8);
    const time = (power: number): number => {
      const sim = bed({ power });
      while (sim.z > 40) sim.step(UP);
      return sim.tick;
    };
    expect(time(60)).toBeGreaterThan(time(1000) * 1.25);
  });
});

describe('pile collapse', () => {
  const tower = (n: number): Sim => {
    const sim = new Sim(level(60, 60, { start: { x: 12, z: 50 } }));
    sim.field.put(cell(sim, 31, 25), 0, n);
    return sim;
  };

  it('comes to rest with no step too steep, and then costs nothing', () => {
    const sim = tower(900);
    run(sim, STILL, 600);
    expect(sim.field.activeCount).toBe(0);
    const { total } = sim.field;
    const w = sim.level.w;
    for (let z = 5; z < 50; z++) {
      for (let x = 15; x < 50; x++) {
        const c = z * w + x;
        for (const n of [c - 1, c + 1, c - w, c + w]) expect(total[c] - total[n]).toBeLessThan(2);
      }
    }
    expect(sim.field.remaining()[0]).toBe(900);
  });

  it('spreads evenly, without drifting', () => {
    const sim = tower(900);
    run(sim, STILL, 600);
    let mx = 0;
    let mz = 0;
    sim.field.total.forEach((n, c) => {
      mx += n * ((c % sim.level.w) - 31);
      mz += n * (Math.floor(c / sim.level.w) - 25);
    });
    expect(Math.abs(mx / 900)).toBeLessThan(0.1);
    expect(Math.abs(mz / 900)).toBeLessThan(0.1);
  });
});

describe('walls and full spaces', () => {
  it('stops the dozer rather than losing gems when there is no room, and lets it back out', () => {
    const sim = new Sim(level(40, 50, { start: { x: 21, z: 38 }, pits: [{ id: 'pit', x: 20, z: 41, w: 3, d: 2 }] }));
    const { field } = sim;
    for (let z = 1; z < 30; z++) for (let x = 1; x < 41; x++) field.put(cell(sim, x, z), 0, CELL_CAP);
    for (let z = 30; z < 50; z++)
      for (const x of [
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40,
      ])
        if (!field.pit[cell(sim, x, z)]) field.put(cell(sim, x, z), 0, CELL_CAP);
    const all = field.remaining()[0];
    let blocked = 0;
    run(sim, UP, 400, () => {
      if (sim.blocked) blocked++;
      expect(field.remaining()[0] + field.sold[0]).toBe(all);
    });
    expect(blocked).toBeGreaterThan(20);
    const z = sim.z;
    run(sim, DOWN, 25);
    expect(sim.z).toBeGreaterThan(z + 1);
    expect(misplaced(sim)).toBe(0);
  });

  it('keeps the whole dozer clear of walls', () => {
    const sim = new Sim(level(60, 60, { heaps }));
    const r = dozerRadius(sim.stats.width);
    for (const input of wander(4, 3000)) {
      sim.step(input);
      expect(Math.min(sim.x - 1, sim.z - 1, 61 - sim.x, 61 - sim.z)).toBeGreaterThan(r - 0.05);
    }
  });

  it('holds gems in the blade end pieces no wider than stated', () => {
    expect(dozerRadius(9)).toBeCloseTo(Math.sqrt((4.5 + WING_THICK) ** 2 + BLADE_REACH ** 2));
  });
});
