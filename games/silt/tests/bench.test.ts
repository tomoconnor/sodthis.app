import { expect, it } from 'vitest';
import { GRAINS_PER_CELL as G, Sim } from '../src/sim';

it('ticks 10,000 moving grains in under 4 ms', () => {
  // 10,000 grains scattered through an 8 x 8 cell tray, so nearly all are falling.
  const size = 8 * G;
  const sand = new Uint8Array(size * size);
  let r = 5;
  for (let placed = 0; placed < 10_000; ) {
    r = (Math.imul(r, 1664525) + 1013904223) >>> 0;
    const at = Math.floor((r / 2 ** 32) * sand.length);
    if (sand[at]) continue;
    sand[at] = 1 + (placed++ % 4);
  }
  const level = {
    id: 'bench',
    name: 'Bench',
    tier: 'easy' as const,
    seed: 1,
    cols: 8,
    rows: 9,
    walls: new Uint8Array(72),
    trays: [{ x: 0, y: 0, w: 8, h: 8, sand }],
    blocks: [{ color: 1, x: 0, y: 8, w: 8, h: 1, capacity: 2500 }],
  };
  const times: number[] = [];
  for (let run = 0; run < 40; run++) {
    const sim = new Sim(level);
    for (let t = 0; t < 50; t++) {
      const start = performance.now();
      sim.step();
      times.push(performance.now() - start);
    }
    expect(sim.isSettled()).toBe(false);
  }
  const mean = times.reduce((a, b) => a + b) / times.length;
  const p99 = times.sort((a, b) => a - b)[Math.floor(times.length * 0.99)];
  console.log(`sim tick, 10,000 grains: mean ${mean.toFixed(3)} ms, p99 ${p99.toFixed(3)} ms`);
  expect(mean).toBeLessThan(4);
});
