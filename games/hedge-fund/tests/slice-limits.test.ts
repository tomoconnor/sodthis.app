import { expect, it } from 'vitest';
import { SLICE } from './fixtures/slice';
import { replay } from '../src/sim/replay';

const EASY = 4;
const HEDGED = 12;

it('the two-lane level is lost by only feeding the open lane', () => {
  expect(replay(SLICE, [[1, EASY]]).status).toBe('lost');
});

it('the two-lane level is lost by cutting through far too late', () => {
  expect(
    replay(SLICE, [
      [1, EASY],
      [50 * 30, HEDGED],
    ]).status,
  ).toBe('lost');
});

it('the two-lane level is won by an unsteady hand', () => {
  const log = Array.from({ length: 1800 }, (_, i) => [i + 1, i < 150 ? EASY : HEDGED + ((i % 60) - 30) / 10] as const);
  expect(replay(SLICE, log).status).toBe('won');
});
