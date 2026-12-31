import { describe, expect, it } from 'vitest';
import { board, drop, dry, finish, steps, table } from './helpers';

const v = 0.4;

describe('brick kinds', () => {
  it('steel bounces balls and never breaks', () => {
    const sim = table(['...', '...', '.#.', '...', '...']);
    const b = drop(sim, 1.5, 3.4, 0, -v);
    steps(sim, 1);
    expect(b.vy).toBe(v);
    expect(sim.stands(0)).toBe(true);
  });

  it('a bomb damages all eight neighbours and nothing further', () => {
    const sim = table(['.......', '.99999.', '.99B99.', '.99999.', '.......', '.......'], {
      9: { hp: 30 },
      B: { kind: 'bomb', hp: 1, blast: 20 },
    });
    const i = sim.level.bricks.findIndex((b) => b.kind === 'bomb');
    (sim as unknown as { damage(i: number, n: number): void }).damage(i, 1);
    sim.level.bricks.forEach((b, n) => {
      if (n === i) return;
      expect(sim.hp[n]).toBe(Math.abs(b.x - 3) <= 1 ? 10 : 30);
    });
  });

  it('bombs set each other off, and leave steel alone', () => {
    const sim = table(['.....', '.....', '#BBB5', '.....', '.....'], {
      B: { kind: 'bomb', hp: 5, blast: 5 },
      5: { hp: 5 },
    });
    sim.hp[1] = 1;
    drop(sim, 1.5, 3.3, 0, -v);
    steps(sim, 1);
    expect([1, 2, 3, 4].map((i) => sim.stands(i))).toEqual([false, false, false, false]);
    expect(sim.stands(0)).toBe(true);
  });

  it('a one-way brick lets balls through one way only', () => {
    const map = ['...', '...', '#U#', '...', '...', '...'];
    const sim = table(map, { U: { kind: 'oneway', pass: 'up' } });
    const b = drop(sim, 1.5, 4, 0, -v);
    steps(sim, 5);
    expect(b.y).toBeLessThan(2.1);
    steps(sim, 12);
    // Back from the ceiling, it is held above the brick.
    expect(b.y).toBeLessThan(2);
    const up = drop(sim, 1.5, 1, 0, v);
    steps(sim, 3);
    expect(up.vy).toBe(-v);
  });

  it('every deflector turns balls on its slope and is square on its other two sides', () => {
    for (const [corner, nx, ny] of [
      ['sw', 1, -1],
      ['ne', -1, 1],
      ['se', -1, -1],
      ['nw', 1, 1],
    ] as const) {
      const sim = table(['.....', '.....', '..D..', '.....', '.....'], { D: { kind: 'deflector', corner } });
      const slope = drop(sim, 2.5 + nx, 2.5, -nx * v, 0);
      steps(sim, 4);
      expect(Math.sign(slope.vy)).toBe(ny);
      const flat = drop(sim, 2.5 - nx, 2.5, nx * v, 0.05);
      steps(sim, 2);
      expect(Math.sign(flat.vx)).toBe(-nx);
    }
  });
});

describe('pickups', () => {
  const row = ['.....', '.....', '..5..', '..5..', '.....', '.....', '.....'];

  it('double damage takes 2 per hit until the volley ends', () => {
    const sim = dry(board(row, { 5: { hp: 50 } }, { balls: 5, pickups: [{ kind: 'double', x: 2.5, y: 5.5 }] }));
    sim.fire(0);
    finish(sim);
    expect(sim.hp[1]).toBe(40);
    sim.fire(0);
    finish(sim);
    expect(sim.hp[1]).toBe(35);
  });

  it('pierce goes through numbered bricks, one hit each, but not steel', () => {
    const sim = table(
      ['.....', '..#..', '..5..', '..5..', '.....', '.....', '.....'],
      { 5: { hp: 50 } },
      {
        pickups: [{ kind: 'pierce', x: 2.5, y: 5.5 }],
      },
    );
    const b = drop(sim, 2.5, 6.4, 0, -v);
    steps(sim, 11);
    expect(b.vy).toBe(v);
    expect(sim.hp[1]).toBe(49);
    // It turned back inside the upper brick, then entered the lower one again.
    steps(sim, 8);
    expect([sim.hp[1], sim.hp[2]]).toEqual([49, 48]);
  });

  it('pierce at high speed still hits every brick on the way', () => {
    const sim = table(
      ['.....', '..5..', '..5..', '..5..', '.....', '.....'],
      { 5: { hp: 9 } },
      {
        pickups: [{ kind: 'pierce', x: 2.5, y: 5.5 }],
      },
    );
    drop(sim, 2.5, 5.5, 0, -5);
    steps(sim, 1);
    expect([...sim.hp]).toEqual([8, 8, 8]);
  });

  it('split turns each ball into two, once per ball', () => {
    const level = board(
      ['.......', '.......', '.......', '.......', '.......', '.......', '.......'],
      {},
      {
        balls: 4,
        pickups: [{ kind: 'split', x: 3.5, y: 3.5 }],
      },
    );
    const sim = dry(level);
    let most = 0;
    sim.fire(0);
    while (sim.phase === 'volley') {
      sim.step();
      most = Math.max(most, sim.balls.length);
    }
    expect(most).toBe(8);
    expect(sim.pickups[0]).toBe(2);
  });
});
