import { expect, it } from 'vitest';
import { LEVELS } from '../src/levels';

it('ships ten levels with distinct ids', () => {
  expect(LEVELS).toHaveLength(10);
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(10);
});
