import { describe, expect, it } from 'vitest';
import { FlowField } from '../src/sim/flow';
import { Terrain } from '../src/sim/terrain';
import { makeLevel } from './helpers';

const COSTS = { hedge: 1, strictBelowRow: 0, down: 1 };

function towardsBottom(t: Terrain): FlowField {
  const f = new FlowField(t);
  f.begin();
  for (let c = 0; c < t.cols; c++) f.addGoal(c);
  f.solve(COSTS);
  return f;
}

/** Follow the field from a point; returns the cells visited. */
function walk(t: Terrain, f: FlowField, x: number, y: number): number[] {
  let c = t.cellAt(x, y);
  const path = [c];
  while (f.dist[c] > 0 && path.length < 1000) {
    c += Math.sign(f.dirX[c]) + Math.sign(f.dirY[c]) * t.cols;
    path.push(c);
  }
  return path;
}

describe('flow field', () => {
  it('goes straight across open ground', () => {
    const t = new Terrain(makeLevel());
    const f = towardsBottom(t);
    const c = t.cellAt(5, 20);
    expect([f.dirX[c], f.dirY[c]]).toEqual([0, -1]);
    expect(f.dist[c]).toBe(40);
  });

  it('routes round railings without cutting corners', () => {
    const t = new Terrain(makeLevel({ rails: [{ x: 0, y: 10, w: 8, h: 1 }] }));
    const path = walk(t, towardsBottom(t), 2, 20);
    expect(path.some((c) => t.kind[c] !== 0)).toBe(false);
    expect(path.at(-1)).toBeLessThan(t.cols);
  });

  it('goes round a tough hedge but through a weak one', () => {
    const through = (health: number): boolean => {
      const t = new Terrain(makeLevel({ hedges: [{ x: 0, y: 10, w: 7, h: 1, health }] }));
      return walk(t, towardsBottom(t), 2, 20).some((c) => t.kind[c] !== 0);
    };
    expect(through(0.5)).toBe(true);
    expect(through(500)).toBe(false);
  });

  it('uses a gap as soon as a cell is broken', () => {
    const t = new Terrain(makeLevel({ hedges: [{ x: 0, y: 10, w: 10, h: 0.5, health: 100 }] }));
    const gap = t.cellAt(7.2, 10.2);
    expect(walk(t, towardsBottom(t), 2, 20)).not.toContain(gap);
    expect(t.damage(gap, 60)).toBe(false);
    expect(t.version).toBe(0);
    expect(t.damage(gap, 60)).toBe(true);
    expect(t.version).toBe(1);
    expect(walk(t, towardsBottom(t), 2, 20)).toContain(gap);
  });
});
