import { describe, expect, it } from 'vitest';
import { FULL, Sim, SUB, WATER_PER_BRICK, type Rect } from '../src/sim';
import { board, ledger } from './helpers';

const D = { D: { kind: 'door', hp: 1 } } as const;

/** Breaks every door, then runs the water until it is still, checking the ledger on every tick. */
function pour(map: string[], tanks: Rect[], fire?: Rect, need = 99, legend = {}): { sim: Sim; ticks: number } {
  const base = board(map);
  const sim = new Sim(
    board(
      map,
      { ...D, ...legend },
      {
        tanks,
        fire: { ...(fire ?? base.fire), need: need * WATER_PER_BRICK, look: 'car' },
      },
    ),
  );
  Object.defineProperty(sim, 'judge', { value: () => {} });
  sim.fire(0);
  sim.recall();
  const total = ledger(sim);
  expect(total).toBe(sim.totalWater);
  sim.level.bricks.forEach((b, i) => {
    if (b.kind === 'door') (sim as unknown as { damage(i: number, n: number): void }).damage(i, 1);
  });
  let ticks = 0;
  while (sim.water.active) {
    sim.step();
    if (ledger(sim) !== total) throw new Error(`volume changed on tick ${ticks}`);
    if (++ticks > 20000) throw new Error('water never settled');
  }
  return { sim, ticks };
}

const inRect = (sim: Sim, r: Rect): number => {
  let sum = 0;
  for (let y = r.y * SUB; y < (r.y + r.h) * SUB; y++) {
    for (let x = r.x * SUB; x < (r.x + r.w) * SUB; x++) sum += sim.water.vol[y * sim.water.w + x];
  }
  return sum / WATER_PER_BRICK;
};

describe('water', () => {
  it('stays put, and costs nothing, until something breaks', () => {
    const sim = new Sim(
      board(
        ['......', '#....#', '#....#', '######', '......', '......'],
        {},
        {
          tanks: [{ x: 1, y: 1, w: 4, h: 2 }],
        },
      ),
    );
    const before = sim.water.vol.slice();
    sim.water.wake();
    sim.water.step();
    expect(sim.water.active).toBe(false);
    expect(sim.water.vol).toEqual(before);
  });

  it('falls straight out of a broken floor and off the board', () => {
    const { sim } = pour(['......', '#....#', '#....#', '##DD##', '......', '......'], [{ x: 1, y: 1, w: 4, h: 2 }]);
    expect(sim.water.drained).toBeGreaterThan(sim.totalWater * 0.98);
  });

  it('opens cells on the very tick the brick breaks', () => {
    const sim = new Sim(
      board(['...', '#.#', '#D#', '...', '...'], D, { tanks: [{ x: 1, y: 1, w: 1, h: 1 }], balls: 1 }),
    );
    sim.fire(0);
    while (sim.stands(3)) sim.step();
    expect(sim.water.vol.slice(2 * SUB * sim.water.w).some((v) => v > 0)).toBe(true);
  });

  it('spreads out flat across a floor', () => {
    const { sim } = pour(
      ['.........', '...#.#...', '...#.#...', '...#.#...', '...#D#...', '#.......#', '#.......#', '#########'],
      [{ x: 4, y: 1, w: 1, h: 3 }],
    );
    const { vol, w } = sim.water;
    const depth = (x: number) => {
      let sum = 0;
      for (let y = 5 * SUB; y < 7 * SUB; y++) sum += vol[y * w + x];
      return sum;
    };
    const depths = Array.from({ length: 7 * SUB }, (_, i) => depth(SUB + i));
    expect(Math.max(...depths) - Math.min(...depths)).toBeLessThan(FULL);
    expect(inRect(sim, { x: 1, y: 5, w: 7, h: 2 })).toBe(3);
  });

  it('finds its level through a U-bend', () => {
    const map = ['.......', '#.###.#', '#.###.#', '#.###.#', '#.###.#', '#.D...#', '#######'];
    const { sim, ticks } = pour(map, [{ x: 1, y: 1, w: 1, h: 5 }]);
    // Five bricks of water in the left arm: three fill the bend, the other two share the arms.
    const left = inRect(sim, { x: 1, y: 0, w: 1, h: 5 });
    const right = inRect(sim, { x: 5, y: 0, w: 1, h: 5 });
    expect(left + right).toBeCloseTo(0, 5);
    expect(ticks).toBeLessThan(1000);

    const deep = map.map((r, y) => (y === 5 ? '#.D##.#'.replace('##', '..') : r));
    const tall = pour(['.......', ...deep.slice(1, 4), ...deep.slice(1)], [{ x: 1, y: 1, w: 1, h: 8 }]).sim;
    const a = inRect(tall, { x: 1, y: 0, w: 1, h: 8 });
    const b = inRect(tall, { x: 5, y: 0, w: 1, h: 8 });
    expect(a + b).toBeCloseTo(3, 5);
    expect(Math.abs(a - b)).toBeLessThanOrEqual(1 / SUB);
  });

  it('runs down a deflector instead of soaking through it', () => {
    const { sim } = pour(
      ['.....', '#.#..', '#D#..', '.L...', '###..', '.....', '.....'],
      [{ x: 1, y: 1, w: 1, h: 1 }],
      undefined,
      99,
      {
        L: { kind: 'deflector', corner: 'sw' },
      },
    );
    expect(inRect(sim, { x: 0, y: 3, w: 1, h: 1 })).toBeLessThan(0.02);
    expect(sim.water.drained).toBeGreaterThan(sim.totalWater * 0.9);
  });

  it('does not favour either side', () => {
    const { sim } = pour(
      ['.......', '..#.#..', '..#.#..', '..#D#..', '.......', '...#...', '.......', '.......'],
      [{ x: 3, y: 1, w: 1, h: 2 }],
    );
    const { sim: left } = pour(
      ['.......', '..#.#..', '..#.#..', '..#D#..', '.......', '...#...', '...#...', '...#...'],
      [{ x: 3, y: 1, w: 1, h: 2 }],
      { x: 0, y: 6, w: 3, h: 2 },
    );
    // It splits over the brick in the middle; the fire on the left catches that half.
    expect(left.water.used / left.totalWater).toBeCloseTo(0.5, 1);
    expect(sim.water.drained).toBeGreaterThan(sim.totalWater * 0.95);
  });

  it('is used by the fire up to exactly what it needs, and no more', () => {
    const { sim } = pour(
      ['.....', '#...#', '#DDD#', '#...#', '#...#', '#####'],
      [{ x: 1, y: 1, w: 3, h: 1 }],
      { x: 1, y: 3, w: 3, h: 2 },
      2,
    );
    expect(sim.water.used).toBe(2 * WATER_PER_BRICK);
    expect(sim.water.onBoard()).toBe(WATER_PER_BRICK);
  });

  it('pours down through the fire and is only used once it lands', () => {
    const sim = new Sim(
      board(['...', '#.#', '#D#', '#.#', '#.#', '#.#', '###', '...'], D, {
        tanks: [{ x: 1, y: 1, w: 1, h: 1 }],
        fire: { x: 1, y: 3, w: 1, h: 3, need: WATER_PER_BRICK, look: 'car' },
      }),
    );
    sim.fire(0);
    sim.recall();
    (sim as unknown as { damage(i: number, n: number): void }).damage(
      sim.level.bricks.findIndex((b) => b.kind === 'door'),
      1,
    );
    while (sim.water.used === 0) sim.step();
    // It has reached the floor, three bricks below the top of the fire.
    expect(inRect(sim, { x: 1, y: 5, w: 1, h: 1 })).toBeGreaterThan(0);
    while (sim.phase === 'volley') sim.step();
    expect(sim.phase).toBe('won');
  });

  it('always settles, and conserves volume, in random caves', () => {
    let s = 11;
    const rand = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647) / 2147483647;
    let slowest = 0;
    for (let n = 0; n < 60; n++) {
      const cave = Array.from({ length: 9 }, () =>
        Array.from({ length: 10 }, () => (rand() < 0.3 ? '#' : '.')).join(''),
      );
      const map = ['..........', '#........#', '#........#', '#DDDDDDDD#', ...cave];
      slowest = Math.max(slowest, pour(map, [{ x: 1, y: 1, w: 8, h: 2 }]).ticks);
    }
    expect(slowest).toBeLessThan(1800);
  });
});
