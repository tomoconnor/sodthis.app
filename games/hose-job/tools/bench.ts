/**
 * Times one sim tick with 200 balls and flowing water. Run with `npm run bench`,
 * which bundles first: under Vitest, instrumentation makes the sim look slower.
 */
import { BALL_SPEED, aimVelocity, FULL } from '../src/sim';
import { busySim } from '../tests/busy';

const TARGET_MS = 4;
const BALLS = 200;
const samples: number[] = [];
let balls = 0;
let flowing = 0;

/** Keeps the load up: replaces spent balls and puts drained water back in the tank. */
function topUp(sim: ReturnType<typeof busySim>, k: number): void {
  while (sim.balls.length < BALLS) {
    const { x, y } = sim.level.launcher;
    sim.addBall({
      x,
      y,
      px: x,
      py: y,
      ...aimVelocity(((k * 37 + sim.balls.length * 91) % 800) - 400),
      age: 0,
      inside: -1,
      splitBy: 0,
    });
  }
  const { vol, w } = sim.water;
  for (let i = w * 6; i < w * 12 && sim.water.drained >= FULL; i++) {
    if (vol[i] !== 0 || sim.water.solid[i]) continue;
    vol[i] = FULL;
    sim.water.drained -= FULL;
    sim.water.wake();
  }
}

const sim = busySim();
for (let k = 0; k < 6000; k++) {
  topUp(sim, k);
  const t = performance.now();
  sim.step();
  const ms = performance.now() - t;
  if (k < 500) continue; // JIT warm-up
  samples.push(ms);
  balls += Math.min(BALLS, sim.balls.length);
  if (sim.water.active) flowing++;
}
samples.sort((a, b) => a - b);
const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
const at = (p: number) => samples[Math.floor(samples.length * p)].toFixed(3);
console.log(
  `${samples.length} ticks, ${Math.round(balls / samples.length)} balls on average at ${BALL_SPEED} bricks/tick`,
);
console.log(
  `water flowing on ${((100 * flowing) / samples.length).toFixed(0)}% of ticks, ${sim.water.w} x ${sim.water.h} cells`,
);
console.log(`mean ${mean.toFixed(3)} ms, p50 ${at(0.5)}, p95 ${at(0.95)}, p99 ${at(0.99)}, max ${at(0.9999)}`);
const pass = Number(at(0.99)) < TARGET_MS;
console.log(pass ? `p99 is under the ${TARGET_MS} ms target.` : `MISSED the ${TARGET_MS} ms target.`);
if (!pass) process.exitCode = 1;
