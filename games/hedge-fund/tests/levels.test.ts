import { expect, it } from 'vitest';
import { LEVELS } from '../src/levels';

it('ships thirty levels with distinct ids', () => {
  expect(LEVELS).toHaveLength(30);
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(30);
});
