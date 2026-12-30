import { describe, expect, it } from 'vitest';
import { History, Sim, UNITS_PER_CELL as U } from '../src/sim';
import { parseLevel } from '../src/levels/loader';
import mixed from './fixtures/mixed.json';
import { makeSim } from './helpers';

const level = parseLevel(mixed);

function move(sim: Sim, history: History, block: number, x: number, y: number): boolean {
  history.grab(block);
  sim.dragTo(x * U, y * U);
  return history.release();
}

describe('undo', () => {
  it('restores the full state from before each move, even mid-pour', () => {
    const sim = new Sim(level);
    const history = new History(sim);
    sim.settle();
    const hashes = [sim.hash()];
    expect(move(sim, history, 0, 0, 3)).toBe(true);
    for (let i = 0; i < 30; i++) sim.step();
    expect(sim.fill[0]).toBeGreaterThan(0);
    hashes.push(sim.hash());
    expect(move(sim, history, 2, 3, 3)).toBe(true);
    sim.settle();

    expect(history.undo()).toBe(true);
    expect(sim.hash()).toBe(hashes[1]);
    expect(history.undo()).toBe(true);
    expect(sim.hash()).toBe(hashes[0]);
    expect(history.undo()).toBe(false);
  });

  it('replays identically after an undo', () => {
    const sim = new Sim(level);
    const history = new History(sim);
    sim.settle();
    move(sim, history, 0, 0, 3);
    sim.settle();
    const after = sim.hash();
    history.undo();
    move(sim, history, 0, 0, 3);
    sim.settle();
    expect(sim.hash()).toBe(after);
  });

  it('brings back a popped block', () => {
    const popper = makeSim({
      cols: 2,
      rows: 3,
      trays: [{ x: 0, y: 0, w: 2, h: 1, sand: [{ color: 'clay', x: 0, y: 0, w: 2, h: 1 }] }],
      blocks: [{ color: 'clay', x: 0, y: 2, w: 2, h: 1 }],
    });
    const history = new History(popper);
    const before = popper.hash();
    move(popper, history, 0, 0, 1);
    popper.settle();
    expect(popper.isWon()).toBe(true);
    history.undo();
    expect(popper.alive[0]).toBe(1);
    expect(popper.hash()).toBe(before);
  });

  it('can undo a restart, including one made mid-drag', () => {
    const sim = new Sim(level);
    const start = sim.snapshot();
    const fresh = sim.hash();
    const history = new History(sim);
    history.restart(start);
    expect(history.canUndo).toBe(false);
    move(sim, history, 0, 0, 3);
    sim.settle();
    const played = sim.hash();
    history.grab(2);
    sim.dragTo(3 * U, 3 * U);
    history.restart(start);
    expect(sim.hash()).toBe(fresh);
    expect(history.undo()).toBe(true);
    expect(sim.hash()).toBe(played);
  });

  it('ignores a block that is put back, and refuses to run mid-drag', () => {
    const sim = new Sim(level);
    const history = new History(sim);
    expect(move(sim, history, 0, 0.2, 5.2)).toBe(false);
    expect(history.canUndo).toBe(false);
    move(sim, history, 0, 0, 4);
    history.grab(0);
    expect(history.undo()).toBe(false);
    history.release();
    expect(history.undo()).toBe(true);
  });
});
