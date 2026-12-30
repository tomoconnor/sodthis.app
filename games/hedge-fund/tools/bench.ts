/**
 * Times one sim tick with about 6,000 agents. Run with `npm run bench`, which
 * bundles first: under Vitest, module instrumentation makes the sim look ~3x slower.
 */
import { busySim } from '../tests/busy';

const TARGET_MS = 6;
const samples: number[] = [];
let agents = 0;
let sim = busySim();
for (let k = 0; k < 2200; k++) {
  if (sim.blue.count + sim.red.count < 5900) sim = busySim();
  const before = sim.blue.count + sim.red.count;
  const t = performance.now();
  sim.step();
  const ms = performance.now() - t;
  if (k < 200) continue; // JIT warm-up
  samples.push(ms);
  agents += before;
}
samples.sort((a, b) => a - b);
const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
const at = (p: number) => samples[Math.floor(samples.length * p)].toFixed(2);
console.log(`${samples.length} ticks, ${Math.round(agents / samples.length)} agents on average`);
console.log(`mean ${mean.toFixed(2)} ms, p50 ${at(0.5)}, p95 ${at(0.95)}, p99 ${at(0.99)}, max ${at(0.9999)}`);
console.log(mean < TARGET_MS ? `Under the ${TARGET_MS} ms target.` : `MISSED the ${TARGET_MS} ms target.`);
if (mean >= TARGET_MS) process.exitCode = 1;
