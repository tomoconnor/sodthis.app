import { expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { replay } from '../src/sim/replay';

it.each([8.3, 10, 14, 15.25])('the two-lane level does not need precise aim: x = %f wins', (x) => {
  expect(replay(LEVELS[0], [[90, x]]).status).toBe('won');
});
