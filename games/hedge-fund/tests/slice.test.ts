import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { replay } from '../src/sim/replay';

const EASY = 4;
const HEDGED = 12;

describe('the two-lane level', () => {
  it('is lost by only feeding the open lane', () => {
    expect(replay(LEVELS[0], [[1, EASY]]).status).toBe('lost');
  });
  it('is won by cutting through early', () => {
    const sim = replay(LEVELS[0], [[1, EASY], [240, HEDGED]]);
    expect(sim.status).toBe('won');
    expect(sim.health).toBeGreaterThan(0);
  });
  it('is lost by cutting through too late', () => {
    expect(replay(LEVELS[0], [[1, EASY], [540, HEDGED]]).status).toBe('lost');
  });
});
