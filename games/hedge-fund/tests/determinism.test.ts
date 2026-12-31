import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SLICE } from './fixtures/slice';
import { replay, type InputLog } from '../src/sim/replay';
import { Sim } from '../src/sim/sim';

const LOG: InputLog = [
  [1, 4],
  [90, 12],
  [200, 5.5],
  [333, 14.25],
  [500, 11],
];

describe('determinism', () => {
  it('gives the same hash for the same seed and inputs', () => {
    for (const ticks of [1, 100, 450]) {
      expect(replay(SLICE, LOG, {}, ticks).hash()).toBe(replay(SLICE, LOG, {}, ticks).hash());
    }
  });

  it('does not depend on another sim running alongside', () => {
    const a = new Sim(SLICE);
    const b = new Sim(SLICE);
    for (let t = 0; t < 200; t++) {
      a.step();
      if (t % 3 === 0) b.step();
    }
    while (b.tick < a.tick) b.step();
    expect(a.hash()).toBe(b.hash());
  });

  it('gives a different hash for another seed or other inputs', () => {
    const base = replay(SLICE, LOG, {}, 300).hash();
    expect(replay({ ...SLICE, seed: 8 }, LOG, {}, 300).hash()).not.toBe(base);
    expect(
      replay(
        SLICE,
        [
          [1, 4],
          [91, 12],
        ],
        {},
        300,
      ).hash(),
    ).not.toBe(base);
  });

  it('uses no clock, DOM, renderer, or engine-dependent maths in src/sim', () => {
    const banned =
      /\b(Date|performance|window|document|three)\b|Math\.(random|sin|cos|tan|atan2?|pow|exp|log|hypot|cbrt)|\*\*/;
    const dir = new URL('../src/sim/', import.meta.url);
    for (const f of readdirSync(dir)) {
      const code = readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
      expect(code.match(banned)?.[0], f).toBeUndefined();
    }
  });
});
