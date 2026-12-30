import { describe, expect, it } from 'vitest';
import { applyMove, GRAINS_PER_CELL as G, UNITS_PER_CELL as U } from '../src/sim';
import { CELL, census, count, makeSim } from './helpers';

/**
 * One clay block that takes nearly everything from the left tray, and a second
 * tray holding `strays` clay grains it has no way to reach.
 */
const setup = (strays: number, extraBlock = false) =>
  makeSim({
    cols: 4,
    rows: 4,
    trays: [
      { x: 0, y: 0, w: 2, h: 1, sand: [{ color: 'clay', x: 0, y: 0, w: 2, h: 1 }] },
      { x: 3, y: 0, w: 1, h: 1, sand: [{ color: 'clay', x: 0, y: 1 - 1 / G, w: strays / G, h: 1 / G }] },
    ],
    walls: [{ x: 2, y: 0, w: 1, h: 4 }],
    blocks: [
      { color: 'clay', x: 0, y: 3, w: 2, h: 1 },
      ...(extraBlock ? [{ color: 'clay', x: 3, y: 3, w: 1, h: 1 }] : []),
    ],
  });

describe('the sweep rule', () => {
  it('is off by default: every grain has to be collected', () => {
    const sim = setup(10);
    applyMove(sim, { block: 0, x: 0, y: 1 });
    sim.settle();
    expect(sim.isWon()).toBe(false);
    expect(count(sim, 1, 1)).toBe(10);
  });

  it('brings in the last strays from any tray and conserves every grain', () => {
    const sim = setup(10);
    sim.sweeping = true;
    const start = census(sim);
    let swept = 0;
    applyMove(sim, { block: 0, x: 0, y: 1 });
    while (sim.step({ onSweep: () => swept++ })) expect(census(sim)).toEqual(start);
    expect(swept).toBeGreaterThanOrEqual(10);
    expect(sim.isWon()).toBe(true);
    expect(sim.popped[1]).toBe(2 * CELL + 10);
  });

  it('waits until the block is nearly full', () => {
    const sim = setup(10);
    sim.sweeping = true;
    expect(sim.isSettled()).toBe(true);
    expect(sim.fill[0]).toBe(0);
  });

  it('waits until it is the last block of its colour', () => {
    const sim = setup(10, true);
    sim.sweeping = true;
    applyMove(sim, { block: 0, x: 0, y: 2 });
    sim.settle();
    expect(count(sim, 1, 1)).toBe(10);
  });

  it('pauses while the block is held', () => {
    const sim = setup(10);
    applyMove(sim, { block: 0, x: 0, y: 1 });
    sim.settle();
    sim.grab(0);
    sim.sweeping = true;
    for (let i = 0; i < 200; i++) sim.step();
    expect(count(sim, 1, 1)).toBe(10);
    sim.dragTo(0, 2 * U);
    sim.release();
    sim.settle();
    expect(sim.isWon()).toBe(true);
  });

  it('can be switched on for a position already stuck on strays, and survives undo', () => {
    const sim = setup(10);
    applyMove(sim, { block: 0, x: 0, y: 1 });
    sim.settle();
    const stuck = sim.snapshot();
    sim.sweeping = true;
    expect(sim.isSettled()).toBe(false);
    sim.settle();
    expect(sim.isWon()).toBe(true);
    sim.restore(stuck);
    expect(sim.isSettled()).toBe(false);
  });
});
