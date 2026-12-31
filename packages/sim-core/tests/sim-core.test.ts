import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Mulberry32, StateHash } from '../src';

// Saved solutions and replays depend on these exact values. If one changes, the code is wrong, not the test.
it('draws the same numbers as ever', () => {
  const rng = new Mulberry32(1);
  expect([rng.uint32(), rng.uint32(), rng.uint32()]).toEqual([2693262067, 11749833, 2265367787]);
});

it('hashes to the same value as ever', () => {
  const h = new StateHash();
  h.word(-1);
  h.words([1, 2, 3]);
  h.numbers([0.5, -0, 7], 2);
  expect(h.digest()).toBe('839d7953');
});

it('uses no clock, DOM or engine-dependent maths', () => {
  const dir = new URL('../src/', import.meta.url);
  for (const f of readdirSync(dir)) {
    expect(readFileSync(new URL(f, dir), 'utf8'), f).not.toMatch(
      /\b(Date|performance|window|document)\b|Math\.(random|sin|cos|tan|atan2?|pow|exp|log|hypot|cbrt)/,
    );
  }
});
