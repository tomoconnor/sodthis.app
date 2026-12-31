import { describe, expect, it } from 'vitest';
import { SLICE } from './fixtures/slice';
import { Sim } from '../src/sim/sim';
import { HEDGE } from '../src/sim/terrain';
import { countInsideSolids, makeLevel } from './helpers';

describe('collision', () => {
  it('keeps everyone out of railings and hedges for a whole level', () => {
    const sim = new Sim(SLICE);
    while (sim.status === 'playing') {
      sim.aim(sim.tick % 200 < 100 ? 7 : 8.5);
      sim.step();
      expect(countInsideSolids(sim)).toBe(0);
    }
  });

  it('holds a crushed crowd inside a sealed pen', () => {
    // Railings on three sides and an unbreakable hedge on top; 1,500 soldiers in 4 x 4 units.
    const sim = new Sim(
      makeLevel({
        cannon: { fireRate: 0.1, startX: 1 },
        horde: { size: 1, speed: 0.05, frontY: 38 },
        rails: [
          { x: 3, y: 10, w: 0.5, h: 5 },
          { x: 7.5, y: 10, w: 0.5, h: 5 },
          { x: 3.5, y: 10, w: 4, h: 0.5 },
        ],
        hedges: [{ x: 3.5, y: 14.5, w: 4, h: 0.5, health: 1e6 }],
      }),
    );
    for (let i = 0; i < 1500; i++) sim.blue.spawn(5.5 + (i % 10) * 0.01, 12 + (i % 7) * 0.01, 1, 0, i % 2);
    for (let t = 0; t < 200; t++) {
      sim.step();
      expect(countInsideSolids(sim)).toBe(0);
    }
    let penned = 0;
    for (let i = 0; i < sim.blue.count; i++) {
      if (sim.blue.x[i] > 3.5 && sim.blue.x[i] < 7.5 && sim.blue.y[i] > 10.5 && sim.blue.y[i] < 14.5) penned++;
    }
    expect(penned).toBe(1500);
  });

  it('stops long moves at a railing one cell thick, from any starting offset', () => {
    const sim = new Sim(makeLevel({ rails: [{ x: 0, y: 15, w: 9, h: 0.5 }] }));
    const { blue } = sim;
    type Mover = { move(c: typeof blue, i: number, dx: number, dy: number, isBlue: boolean): number };
    for (let k = 0; k < 500; k++) {
      const i = blue.spawn(4, 14 + k * 0.0016, 1);
      (sim as unknown as Mover).move(blue, i, 0, 0.3 + (k % 37) * 0.1, true);
      expect(blue.y[i]).toBeLessThan(15);
    }
  });

  it('does not let contact reach through a railing', () => {
    const sim = new Sim(
      makeLevel({
        cannon: { fireRate: 0.1, startX: 1 },
        horde: { size: 1, speed: 0.05, frontY: 38 },
        rails: [{ x: 5, y: 10, w: 0.5, h: 10 }],
      }),
    );
    sim.red.x[0] = 5.55;
    sim.red.y[0] = 15;
    sim.blue.spawn(4.95, 15, 1);
    sim.step();
    expect(sim.ledger.cancelled).toBe(0);
  });
});

describe('hedges', () => {
  const wall = (health: number) =>
    makeLevel({
      cannon: { fireRate: 0.1, startX: 5 },
      horde: { size: 1, speed: 0.05, frontY: 38 },
      rails: [{ x: 0, y: 12, w: 0.5, h: 1 }],
      hedges: [{ x: 0.5, y: 12, w: 9.5, h: 0.5, health }],
    });
  const cutTime = (strength: number): number => {
    const sim = new Sim(wall(10));
    sim.blue.spawn(5.2, 11, strength);
    while (sim.terrain.version === 0) sim.step();
    return sim.tick;
  };

  it('take damage in proportion to strength, and only while touched', () => {
    const sim = new Sim(wall(10));
    sim.blue.spawn(5.2, 11, 1);
    const cell = sim.terrain.cellAt(5.2, 12.2);
    sim.step();
    expect(sim.terrain.hp[cell]).toBe(10);
    // Ten times the strength cuts at least five times faster, the walk included.
    expect(cutTime(1)).toBeGreaterThan(5 * cutTime(10));
    // 10 health at 2 per second is five seconds of work.
    expect(cutTime(1)).toBeGreaterThanOrEqual(150);
    expect(cutTime(1)).toBeLessThan(180);
  });

  it('are cut by the red horde too, and slow it down', () => {
    const arrival = (health: number): number => {
      const sim = new Sim(
        makeLevel({
          cannon: { fireRate: 0.1, startX: 1 },
          horde: { size: 100, speed: 2, frontY: 20 },
          hedges: health ? [{ x: 0, y: 12, w: 10, h: 2, health }] : [],
        }),
      );
      while (sim.ledger.breached === 0) sim.step();
      if (health) expect(sim.terrain.kind.filter((k) => k === HEDGE).length).toBeLessThan(80);
      return sim.tick;
    };
    expect(arrival(20)).toBeGreaterThan(arrival(0) + 60);
  });

  it('respect the player’s aim: soldiers cut the hedge ahead rather than change lane', () => {
    const sim = new Sim(
      makeLevel({
        cannon: { fireRate: 5, startX: 8 },
        horde: { size: 1, speed: 0.05, frontY: 38 },
        rails: [{ x: 4.5, y: 8, w: 0.5, h: 8 }],
        hedges: [{ x: 5, y: 8, w: 5, h: 2, health: 500 }],
      }),
    );
    for (let t = 0; t < 400; t++) sim.step();
    for (let i = 0; i < sim.blue.count; i++) expect(sim.blue.x[i]).toBeGreaterThan(5);
  });
});
