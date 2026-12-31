import { describe, expect, it } from 'vitest';
import {
  AIM_MAX,
  aimTowards,
  aimVelocity,
  BALL_RADIUS as R,
  BALL_SPEED,
  MAX_BALL_AGE,
  MIN_SLOPE,
  Sim,
  type Ball,
} from '../src/sim';
import { board, clearance, drop, dry, steps, table } from './helpers';

const open = (w: number, h: number): string[] => Array.from({ length: h }, () => '.'.repeat(w));
const speed = (b: Ball) => Math.hypot(b.vx, b.vy);

describe('aim', () => {
  it('is straight up at 0, symmetric, and always at full speed', () => {
    expect(aimVelocity(0).vx).toBe(0);
    expect(aimVelocity(0).vy).toBeCloseTo(-BALL_SPEED, 6);
    for (let a = 1; a <= AIM_MAX; a++) {
      const right = aimVelocity(a);
      const left = aimVelocity(-a);
      expect(right.vx).toBe(-left.vx);
      expect(right.vy).toBe(left.vy);
      expect(Math.hypot(right.vx, right.vy)).toBeCloseTo(BALL_SPEED, 6);
    }
  });

  it('round-trips through a direction, and refuses to point down', () => {
    for (let a = -AIM_MAX; a <= AIM_MAX; a++) {
      const { vx, vy } = aimVelocity(a);
      expect(aimTowards(vx, vy)).toBe(a);
    }
    expect(aimTowards(1, 0)).toBeNull();
    expect(aimTowards(0, 5)).toBeNull();
  });
});

describe('bouncing', () => {
  it('keeps constant speed and never falls: there is no gravity', () => {
    const sim = table(open(12, 40));
    const b = drop(sim, 4, 38, 0.1, -0.35);
    steps(sim, 50);
    expect(b.vx).toBe(0.1);
    expect(b.vy).toBe(-0.35);
    expect(b.y).toBeCloseTo(38 - 0.35 * 50, 9);
  });

  it('reflects off side walls and ceiling at the exact point of contact', () => {
    const sim = table(open(6, 10));
    const b = drop(sim, 5.6, 5, 0.3, -0.2);
    steps(sim, 1);
    expect(b.x).toBeCloseTo(2 * (6 - R) - 5.9, 9);
    expect(b.vx).toBe(-0.3);
    const c = drop(sim, 3, 0.4, 0.1, -0.3);
    steps(sim, 1);
    expect(c.y).toBeCloseTo(2 * R - 0.1, 9);
    expect(c.vy).toBe(0.3);
  });

  it('spends a ball that leaves the bottom, and only then', () => {
    const sim = table(open(6, 6));
    drop(sim, 3, 5.9, 0, 0.3);
    steps(sim, 1);
    expect(sim.balls).toHaveLength(1);
    steps(sim, 1);
    expect(sim.balls).toHaveLength(0);
  });

  it('lets balls pass through each other', () => {
    const sim = table(open(8, 8));
    const a = drop(sim, 2, 4, 0.3, 0.1);
    const b = drop(sim, 4, 4, -0.3, 0.1);
    steps(sim, 5);
    expect(a.vx).toBe(0.3);
    expect(b.vx).toBe(-0.3);
  });

  it('turns exactly 90 degrees on a deflector', () => {
    const sim = table(['.....', '.....', '..L..', '.....', '.....'], { L: { kind: 'deflector', corner: 'sw' } });
    const b = drop(sim, 2.5, 0.5, 0, 0.4);
    steps(sim, 6);
    expect(b.vx).toBeCloseTo(0.4 * Math.sqrt(1 - MIN_SLOPE ** 2), 5);
    // Exactly flat would never come back down, so it is tilted to the minimum slope.
    expect(Math.abs(b.vy)).toBeCloseTo(0.4 * MIN_SLOPE, 5);
  });
});

describe('corners', () => {
  it('sends a dead-on ball back the way it came, for one hit', () => {
    const sim = table(['.....', '.....', '..5..', '.....', '.....'], { 5: { hp: 5 } });
    const v = BALL_SPEED * Math.SQRT1_2;
    const b = drop(sim, 1, 1, v, v);
    steps(sim, 4);
    expect(b.vx).toBeCloseTo(-v, 6);
    expect(b.vy).toBeCloseTo(-v, 6);
    expect(sim.hp[0]).toBe(4);
  });

  it('turns back from an inside corner, hitting both bricks once each', () => {
    const l = table(['....', '...5', '..5.', '....'], { 5: { hp: 5 } });
    const b = drop(l, 2.4, 1.4, 0.3, 0.3);
    steps(l, 2);
    expect(b.vx).toBe(-0.3);
    expect(b.vy).toBe(-0.3);
    expect([...l.hp]).toEqual([4, 4]);
  });

  it('counts one hit when a face and its own corner are touched together', () => {
    const sim = table(['....', '....', '.5..', '....'], { 5: { hp: 5 } });
    drop(sim, 2, 1.5, 0, 0.35);
    steps(sim, 1);
    expect(sim.hp[0]).toBe(4);
  });
});

describe('seams', () => {
  it('slides over joined bricks at a shallow angle without catching', () => {
    const sim = table(['..........', '..........', '..........', '5555555555', '..........'], { 5: { hp: 999 } });
    for (let i = 0; i < 90; i++) {
      const b = drop(sim, 0.5 + i * 0.1, 2.7, 0.39, 0.09);
      steps(sim, 1);
      expect(b.vx === 0.39 || b.x > 9).toBe(true);
      expect(b.vy).toBe(-0.09);
      sim.balls = [];
    }
    expect(sim.hp.reduce((sum, h) => sum + 999 - h, 0)).toBe(90);
  });

  it('cannot squeeze between bricks that touch only at their corners', () => {
    const sim = table(['....', '.#..', '..#.', '....']);
    const v = BALL_SPEED * Math.SQRT1_2;
    const b = drop(sim, 2.5, 1.5, -v, v);
    steps(sim, 60);
    expect(clearance(sim, b.x, b.y)).toBeGreaterThan(R - 1e-6);
  });

  it('opens the outline as soon as a brick breaks, within the same tick', () => {
    const sim = table(['.....', '.....', '#.1.#', '.....', '.....', '.....'], { 1: { hp: 1 } });
    const first = drop(sim, 2.5, 3.3, 0, -0.4);
    const second = drop(sim, 2.5, 3.3, 0, -0.4);
    steps(sim, 1);
    expect(sim.stands(1)).toBe(false);
    expect(first.vy).toBe(0.4);
    expect(second.vy).toBe(-0.4);
  });

  it('exposes the faces and corners a broken brick was hiding', () => {
    const sim = table(['.....', '.....', '.#1#.', '.....', '.....', '.....'], { 1: { hp: 1 } });
    drop(sim, 2.5, 3.3, 0, -0.4);
    steps(sim, 1);
    sim.balls = [];
    const b = drop(sim, 2.5, 2.5, 0.35, -0.1);
    steps(sim, 1);
    expect(b.vx).toBe(-0.35);
  });
});

describe('high speed', () => {
  it('never tunnels or overlaps a brick, even crossing many cells per tick', () => {
    const map = [
      '..........',
      '.##..#..#.',
      '..........',
      '#..##..#..',
      '......#...',
      '.#..#....#',
      '..#....#..',
      '##########',
    ];
    const sim = table(map);
    let s = 3;
    const rand = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647) / 2147483647;
    for (let n = 0; n < 300; n++) {
      const [x, y] = [0.5 + rand() * 9, 0.5 + rand() * 6];
      if (clearance(sim, x, y) < R) continue;
      const v = 0.5 + rand() * 12;
      const angle = rand() * 7;
      const b = drop(sim, x, y, v * Math.cos(angle), v * Math.sin(angle));
      for (let k = 0; k < 40; k++) {
        steps(sim, 1);
        expect(sim.balls).toHaveLength(1);
        expect(clearance(sim, b.x, b.y)).toBeGreaterThan(R - 1e-6);
      }
      sim.balls = [];
    }
  });

  it('counts every bounce of a ball rattling between two bricks within one tick', () => {
    const sim = table(['.......', '.......', '.5...5.', '.......', '.......'], { 5: { hp: 99 } });
    const between = 3 - 2 * R;
    drop(sim, 2 + R, 2.1, between * 6.5, 0.7);
    steps(sim, 1);
    expect([...sim.hp]).toEqual([96, 96]);
  });
});

describe('hit counts', () => {
  it('takes exactly 1 per hit, breaks at 0 and never goes below', () => {
    const sim = table(['...', '...', '.3.', '...', '...'], { 3: { hp: 3 } });
    for (const want of [2, 1, 0]) {
      drop(sim, 1.5, 3.5, 0, -0.4);
      steps(sim, 1);
      expect(sim.hp[0]).toBe(want);
      sim.balls = [];
    }
    drop(sim, 1.5, 3.5, 0, -0.4);
    steps(sim, 3);
    expect(sim.hp[0]).toBe(0);
  });

  it('matches the number of bounces reported, over a whole volley', () => {
    const sim = dry(
      board(['......', '.9..9.', '..99..', '......', '......', '......'], { 9: { hp: 500 } }, { balls: 60 }),
    );
    let hits = 0;
    sim.listener = { hit: () => hits++ };
    sim.fire(150);
    while (sim.phase === 'volley') sim.step();
    expect(hits).toBeGreaterThan(60);
    expect(sim.hp.reduce((sum, h) => sum + 500 - h, 0)).toBe(hits);
  });

  it('gives a door of several cells one shared count', () => {
    const level = board(['....', '....', '....', '....', '....', '....']);
    const door = { x: 1, y: 2, w: 2, h: 1, kind: 'door', hp: 5, blast: 0, pass: null, corner: null } as const;
    const sim = table(open(4, 6), {}, { ...level, bricks: [door] });
    drop(sim, 1.5, 3.5, 0, -0.4);
    drop(sim, 2.5, 3.5, 0, -0.4);
    steps(sim, 1);
    expect(sim.hp[0]).toBe(3);
  });
});

describe('endless loops', () => {
  it('tilts a flat path enough to escape, the same way every time', () => {
    const run = () => {
      const sim = table(open(6, 12));
      const b = drop(sim, 3, 6, 0.4, 0);
      steps(sim, 40);
      return [b.x, b.y, b.vy];
    };
    expect(run()).toEqual(run());
    expect(Math.abs(run()[2])).toBeCloseTo(BALL_SPEED * MIN_SLOPE, 6);
  });

  it('spends a trapped ball once it reaches its age limit', () => {
    const sim = table(['.....', '.###.', '.#.#.', '.###.', '.....']);
    drop(sim, 2.5, 2.5, 0.1, 0.38);
    steps(sim, MAX_BALL_AGE - 1);
    expect(sim.balls).toHaveLength(1);
    steps(sim, 1);
    expect(sim.balls).toHaveLength(0);
  });

  it('recall spends balls in play and balls still waiting', () => {
    const sim = dry(board(open(6, 12), {}, { balls: 30 }));
    expect(sim.recall()).toBe(false);
    sim.fire(100);
    steps(sim, 10);
    expect(sim.balls.length).toBeGreaterThan(1);
    expect(sim.recall()).toBe(true);
    steps(sim, 1);
    expect(sim.balls).toHaveLength(0);
    expect(sim.phase).toBe('aim');
  });
});

it('previews the same path the first ball takes', () => {
  const level = board(['......', '..##..', '......', '......', '......', '......', '......', '......']);
  for (const aim of [-300, -90, 0, 41, 222]) {
    const [, bounce] = new Sim(level).preview(aim);
    const sim = dry(level);
    sim.fire(aim);
    let nearest = Infinity;
    for (let i = 0; i < 40 && sim.phase === 'volley'; i++) {
      sim.step();
      const b = sim.balls[0];
      if (b) nearest = Math.min(nearest, Math.hypot(b.x - bounce.x, b.y - bounce.y));
    }
    expect(nearest).toBeLessThan(BALL_SPEED);
  }
});

it('never changes speed, however many bounces', () => {
  const sim = table(['..........', '.#..#..#..', '...#..#..#', '.#...#....', '..#.....#.', '##########']);
  for (let i = 1; i < 60; i++) {
    const { vx, vy } = aimVelocity(i * 7 - 210);
    drop(sim, 5.5, 4.5, vx, vy);
  }
  for (let i = 0; i < 1400; i++) {
    sim.step();
    for (const b of sim.balls) if (Math.abs(speed(b) - BALL_SPEED) > 1e-6) expect(speed(b)).toBeCloseTo(BALL_SPEED, 6);
  }
  expect(sim.balls).toHaveLength(59);
});
