import { describe, expect, it } from 'vitest';
import { reachable, type Sim, UNITS_PER_CELL as U } from '../src/sim';
import { openBoard } from './helpers';

/** Cell coordinates below are on the open part of the board, which starts two rows down. */
const drag = (sim: Sim, x: number, y: number): [number, number] => {
  sim.dragTo(x * U, (y + 2) * U);
  return [sim.heldX / U, sim.heldY / U - 2];
};
const cell = (sim: Sim, b: number): [number, number] => [sim.blockX[b], sim.blockY[b] - 2];

describe('dragging', () => {
  it('follows the finger exactly in open space', () => {
    const sim = openBoard(6, 6, [{ x: 0, y: 0, w: 2, h: 1 }]);
    sim.grab(0);
    expect(drag(sim, 1.25, 3.5)).toEqual([1.25, 3.5]);
    expect(drag(sim, 3.75, 0.5)).toEqual([3.75, 0.5]);
  });

  it('stays on the board', () => {
    const sim = openBoard(4, 4, [{ x: 1, y: 1, w: 2, h: 2 }]);
    sim.grab(0);
    expect(drag(sim, 99, 99)).toEqual([2, 2]);
    expect(drag(sim, -99, -99)).toEqual([0, 0]);
  });

  it('cannot jump a thin wall or another block, however fast the drag', () => {
    const walled = openBoard(12, 1, [{ x: 0, y: 0, w: 1, h: 1 }], [{ x: 5, y: 0, w: 1, h: 1 }]);
    walled.grab(0);
    expect(drag(walled, 11, 0)).toEqual([4, 0]);
    expect(drag(walled, 1e6, 0)).toEqual([4, 0]);

    const blocked = openBoard(12, 3, [
      { x: 0, y: 1, w: 1, h: 1 },
      { x: 6, y: 0, w: 1, h: 3 },
    ]);
    blocked.grab(0);
    expect(drag(blocked, 11, 1)).toEqual([5, 1]);
    blocked.release();
    expect(cell(blocked, 0)).toEqual([5, 1]);
  });

  it('cannot cut a diagonal corner', () => {
    const sim = openBoard(
      2,
      2,
      [{ x: 0, y: 0, w: 1, h: 1 }],
      [
        { x: 1, y: 0, w: 1, h: 1 },
        { x: 0, y: 1, w: 1, h: 1 },
      ],
    );
    sim.grab(0);
    expect(drag(sim, 1, 1)).toEqual([0, 0]);
  });

  it('slides along an obstacle instead of sticking to it', () => {
    const sim = openBoard(6, 4, [{ x: 0, y: 0, w: 1, h: 1 }], [{ x: 0, y: 1, w: 4, h: 1 }]);
    sim.grab(0);
    expect(drag(sim, 2.5, 0.8)).toEqual([2.5, 0]);
    // Past the end of the wall it carries on round the corner in one drag.
    expect(drag(sim, 4.5, 3)).toEqual([4.5, 3]);
  });

  it('lines itself up to enter a gap exactly its own size', () => {
    const sim = openBoard(
      5,
      3,
      [{ x: 0, y: 1, w: 1, h: 1 }],
      [
        { x: 2, y: 0, w: 1, h: 1 },
        { x: 2, y: 2, w: 1, h: 1 },
      ],
    );
    sim.grab(0);
    expect(drag(sim, 0.5, 1.25)).toEqual([0.5, 1.25]);
    const [x] = drag(sim, 4, 1.25);
    expect(x).toBe(4);
  });

  it('is not pulled into a side gap it is only passing', () => {
    const sim = openBoard(
      3,
      6,
      [{ x: 0, y: 0, w: 1, h: 1 }],
      [
        { x: 1, y: 0, w: 1, h: 3 },
        { x: 1, y: 4, w: 1, h: 2 },
      ],
    );
    sim.grab(0);
    expect(drag(sim, 0.2, 5)).toEqual([0, 5]);
  });

  it('does not jitter under a still finger', () => {
    const sim = openBoard(
      5,
      5,
      [{ x: 0, y: 0, w: 1, h: 1 }],
      [
        { x: 1, y: 1, w: 1, h: 1 },
        { x: 3, y: 1, w: 1, h: 1 },
        { x: 1, y: 3, w: 3, h: 1 },
      ],
    );
    for (let i = 0; i < 400; i++) {
      const x = ((i * 37) % 61) / 12;
      const y = ((i * 53) % 59) / 12;
      sim.grab(0);
      const first = drag(sim, x, y);
      expect(drag(sim, x, y)).toEqual(first);
      sim.release();
    }
  });

  it('never overlaps anything and always snaps to a free, reachable cell', () => {
    const sim = openBoard(
      6,
      6,
      [
        { x: 0, y: 0, w: 2, h: 1 },
        { x: 3, y: 0, w: 1, h: 2 },
        { x: 0, y: 3, w: 2, h: 2 },
        { x: 5, y: 5, w: 1, h: 1 },
      ],
      [
        { x: 2, y: 2, w: 1, h: 1 },
        { x: 4, y: 4, w: 1, h: 1 },
      ],
    );
    let r = 7;
    const next = (): number => (r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 2 ** 32;
    for (let i = 0; i < 600; i++) {
      const b = Math.floor(next() * 4);
      const { w, h } = sim.level.blocks[b];
      const allowed = new Set(reachable(sim, b).map((m) => `${m.x},${m.y}`));
      allowed.add(`${sim.blockX[b]},${sim.blockY[b]}`);
      sim.grab(b);
      for (let k = 0; k < 4; k++) {
        sim.dragTo((next() * 10 - 2) * U, (next() * 12 - 2) * U);
        const cx = Math.floor(sim.heldX / U);
        const cy = Math.floor(sim.heldY / U);
        const cw = Math.ceil(sim.heldX / U) + w - cx;
        const ch = Math.ceil(sim.heldY / U) + h - cy;
        expect(sim.isFree(cx, cy, cw, ch, b)).toBe(true);
      }
      sim.release();
      expect(sim.isFree(sim.blockX[b], sim.blockY[b], w, h, b)).toBe(true);
      expect(allowed.has(`${sim.blockX[b]},${sim.blockY[b]}`)).toBe(true);
    }
  });

  it('holds only one block at a time', () => {
    const sim = openBoard(4, 4, [
      { x: 0, y: 0, w: 1, h: 1 },
      { x: 2, y: 2, w: 1, h: 1 },
    ]);
    expect(sim.grab(0)).toBe(true);
    expect(sim.grab(1)).toBe(false);
  });
});
