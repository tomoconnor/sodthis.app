/**
 * Times one sim tick with 50,000 gems on the ground and a full blade. Run with `npm run bench`,
 * which bundles first: under Vitest, instrumentation makes the sim look slower.
 */
import { Sim } from '../src/sim';
import { DOZER, level } from '../tests/helpers';

const TARGET_MS = 5;
const TICKS = 6000;
const sim = new Sim(
  level(150, 150, { dozer: { ...DOZER, width: 15, height: 7, power: 2000, plates: 4 }, start: { x: 75, z: 75 } }),
);
// A bed over the whole floor, so the blade is never short of gems.
const { field } = sim;
let gems = 0;
for (let c = 0; gems < 50000; c = (c + 1) % field.total.length) {
  if (field.solid[c] || field.pit[c] || field.ground[c] > 0) continue;
  field.put(c, c % 3, 1);
  gems++;
}

const samples: number[] = [];
let load = 0;
let full = 0;
let active = 0;
for (let k = 0; k < TICKS; k++) {
  // Wide loops that keep crossing fresh ground, replacing what is sold.
  const a = k / 200;
  const input = { x: Math.round(64 * Math.sin(a)), z: Math.round(64 * Math.cos(a * 0.7)) };
  const sold = field.sold.reduce((s, n) => s + n, 0);
  const t = performance.now();
  sim.step(input);
  const ms = performance.now() - t;
  for (let i = field.sold.reduce((s, n) => s + n, 0) - sold; i > 0; i--)
    field.put(30 * sim.level.w + 30 + (i % 60), 0, 1);
  if (k < 500) continue; // JIT warm-up
  samples.push(ms);
  load += sim.load;
  if (sim.load > 300) full++;
  active += field.activeCount;
}
samples.sort((a, b) => a - b);
const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
const at = (p: number): string => samples[Math.floor(samples.length * p)].toFixed(3);
console.log(
  `${samples.length} ticks, ${field.remaining().reduce((a, b) => a + b, 0)} gems on ${sim.level.w} x ${sim.level.h} cells`,
);
console.log(
  `average weight on the blade ${Math.round(load / samples.length)}, over 300 on ${Math.round((100 * full) / samples.length)}% of ticks, ` +
    `${Math.round(active / samples.length)} cells active`,
);
console.log(`mean ${mean.toFixed(3)} ms, p50 ${at(0.5)}, p95 ${at(0.95)}, p99 ${at(0.99)}, max ${at(0.9999)}`);
const pass = Number(at(0.99)) < TARGET_MS;
console.log(pass ? `p99 is under the ${TARGET_MS} ms target.` : `MISSED the ${TARGET_MS} ms target.`);
if (!pass) process.exitCode = 1;
