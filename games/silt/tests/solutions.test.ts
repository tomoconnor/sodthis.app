import { describe, expect, it } from 'vitest';
import { applyMove, Sim } from '../src/sim';
import { levelFiles, loadLevel, loadSolutions, MODES } from '../tools/files';

describe.each(levelFiles())('%s', (file) => {
  const level = loadLevel(file);

  it('starts with nothing already draining', () => {
    const sim = new Sim(level);
    sim.settle();
    expect(sim.fill.every((f) => f === 0)).toBe(true);
  });

  it.each(MODES)('has a saved solution that wins under the %s rule', (mode) => {
    const moves = loadSolutions(level.id)[mode];
    expect(moves).toBeDefined();
    const sim = new Sim(level);
    sim.sweeping = mode === 'sweep';
    expect(sim.settle()).toBe(true);
    for (const move of moves!) {
      expect(sim.isWon()).toBe(false);
      expect(applyMove(sim, move)).toBe(true);
      expect(sim.settle()).toBe(true);
    }
    expect(sim.isWon()).toBe(true);
    expect(sim.sand.every((s) => s.every((g) => g === 0))).toBe(true);
  });
});

it('ships ten levels with unique ids', () => {
  const ids = levelFiles().map((f) => loadLevel(f).id);
  expect(new Set(ids).size).toBe(10);
});
