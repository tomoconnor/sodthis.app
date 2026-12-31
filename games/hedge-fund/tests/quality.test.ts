import { expect, it } from 'vitest';
import { Quality } from '../src/render/quality';

const run = (q: Quality, fps: number, seconds: number) => {
  for (let i = 0; i < fps * seconds; i++) q.frame(1 / fps);
};

it('drops when frames are slow, never below the last step', () => {
  const q = new Quality();
  run(q, 60, 10);
  expect(q.level).toBe(0);
  run(q, 25, 3);
  expect(q.level).toBeGreaterThan(0);
  run(q, 25, 60);
  expect(q.level).toBe(Quality.STEPS.length - 1);
});

it('ignores a single stall and recovers when fast again', () => {
  const q = new Quality();
  q.frame(2);
  expect(q.level).toBe(0);
  run(q, 25, 2);
  const low = q.level;
  run(q, 60, 25);
  expect(q.level).toBeLessThan(low);
});
