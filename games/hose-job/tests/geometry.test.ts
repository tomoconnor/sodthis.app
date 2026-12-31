import { describe, expect, it } from 'vitest';
import { outline } from './helpers';

const R = 0.22;

describe('merged edges', () => {
  it('joins flush bricks into one edge with no corner at the seam', () => {
    const g = outline(['......', '......', '.####.', '......']);
    const top = g.edges.filter((e) => e.ny === -1);
    expect(top).toHaveLength(1);
    expect(top[0]).toMatchObject({ x0: 1, x1: 5, y0: 2 });
    expect(g.points.map((p) => [p.x, p.y])).toEqual([
      [1, 2],
      [5, 2],
      [1, 3],
      [5, 3],
    ]);
  });

  it('has no faces between bricks that touch', () => {
    const g = outline(['....', '.##.', '.##.', '....']);
    const inner = g.edges.filter((e) => e.x0 > 0 && e.x0 < 4 && e.y0 > 0);
    expect(inner).toHaveLength(4);
    expect(g.points).toHaveLength(4);
  });

  it('puts no point on an inside corner, nor where bricks meet a side wall', () => {
    const g = outline(['....', '#...', '##..', '....']);
    expect(g.points.map((p) => [p.x, p.y])).toEqual([
      [1, 1],
      [2, 2],
      [2, 3],
    ]);
  });

  it('puts no point where deflectors line up with each other or with a brick', () => {
    const g = outline(['.....', '.L...', '.#L..', '.....', '.....'], { L: 'sw' });
    expect(g.points.map((p) => [p.x, p.y])).toEqual([
      [1, 1],
      [1, 3],
      [3, 3],
    ]);
  });

  it('agrees with a brute force check of the outline over many random boards', () => {
    let s = 7;
    const rand = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647) / 2147483647;
    for (let n = 0; n < 200; n++) {
      const map = Array.from({ length: 6 }, () =>
        Array.from({ length: 6 }, () => (rand() < 0.35 ? '#' : '.')).join(''),
      );
      const g = outline(map);
      const gap = (x: number, y: number) => {
        let d = Math.min(x, 6 - x, y);
        map.forEach((row, by) =>
          [...row].forEach((c, bx) => {
            if (c === '#')
              d = Math.min(d, Math.hypot(Math.max(bx - x, 0, x - bx - 1), Math.max(by - y, 0, y - by - 1)));
          }),
        );
        return d;
      };
      const [x, y] = [rand() * 6, rand() * 6];
      if (gap(x, y) < R) continue;
      const angle = rand() * 7;
      const [vx, vy] = [Math.cos(angle) * 4, Math.sin(angle) * 4];
      const t = g.sweep(x, y, vx, vy, R, 1);
      const end = t < 0 ? 1 : t;
      for (let k = 0; k < 400; k++) {
        const at = (end * k) / 400;
        if (y + vy * at < 6) expect(gap(x + vx * at, y + vy * at)).toBeGreaterThan(R - 1e-6);
      }
      if (t >= 0 && y + vy * t < 6) expect(gap(x + vx * t, y + vy * t)).toBeCloseTo(R, 6);
    }
  });
});

describe('contacts', () => {
  it('reports both faces when a circle lands exactly in an inside corner', () => {
    const g = outline(['.....', '.....', '.....', '..#..', '.....']);
    g.sweep(1, 1, -1, -1, R, 5);
    expect(g.contacts).toHaveLength(2);
    expect(g.contacts.map((c) => [c.nx, c.ny])).toEqual(
      expect.arrayContaining([
        [1, 0],
        [0, 1],
      ]),
    );
  });

  it('hits a corner dead on and sends the normal straight back', () => {
    const g = outline(['.....', '.....', '..#..', '.....']);
    const t = g.sweep(1, 1, 1, 1, R, 5);
    expect(t).toBeCloseTo(1 - R * Math.SQRT1_2, 9);
    expect(g.contacts[0].nx).toBeCloseTo(-Math.SQRT1_2, 9);
  });

  it('credits a hit exactly on a seam to the brick the ball came from', () => {
    const g = outline(['....', '....', '.##.', '....']);
    const drop = 1 - R;
    g.sweep(2 - drop, 1, 1, 1, R, 5);
    expect(g.contacts[0].cellX).toBe(1);
    g.sweep(2 + drop, 1, -1, 1, R, 5);
    expect(g.contacts[0].cellX).toBe(2);
  });
});
