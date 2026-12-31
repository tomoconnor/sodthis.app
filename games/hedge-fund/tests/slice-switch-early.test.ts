import { expect, it } from 'vitest';
import { SLICE } from './fixtures/slice';
import { replay } from '../src/sim/replay';

const EASY = 4;
const HEDGED = 12;

it.each([0, 5, 10, 15])('the two-lane level is won by moving to the hedged lane after %i seconds', (wait) => {
  expect(
    replay(SLICE, [
      [1, EASY],
      [wait * 30 + 1, HEDGED],
    ]).status,
  ).toBe('won');
});
