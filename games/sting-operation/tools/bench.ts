/**
 * Times a tick with 300 wasps, 40 defences and 500 shots. Run with `npm run bench`, which bundles first: under Vitest,
 * instrumentation makes the sim look slower. Steam is not built yet, so the full target is still to be checked.
 */
import { loadLevel } from '../src/content/loader';
import { Sim } from '../src/sim';

const TARGET_MS = 4;
const W = 40;
const H = 40;
const map = Array.from({ length: H }, (_, y) =>
  Array.from({ length: W }, (_, x) => {
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) return '#';
    return y === 20 && x % 8 < 3 ? '#' : '.';
  }).join(''),
);
const spots = Array.from({ length: 40 }, (_, i) => [2 + (i % 10) * 3, [4, 10, 26, 32][Math.floor(i / 10)]]);
const level = loadLevel({
  id: 'bench',
  name: 'Bench',
  seed: 1,
  map,
  cake: [34, 36],
  nests: [[20, 1]],
  spots,
  items: ['icing', 'newspaper', 'jar', 'candle'],
  crumbs: 100000,
  bonus: 0,
  waves: [[{ wasp: 'worker', nest: 0, count: 1, after: 100000000, every: 1 }]],
});
const sim = new Sim(level);
spots.forEach((_, i) => {
  sim.step([
    { do: 'place', item: i % 8 === 7 ? 'candle' : i % 8 === 6 ? 'jar' : i % 4 === 1 ? 'newspaper' : 'icing', spot: i },
  ]);
});
sim.step([{ do: 'wave' }]);
const times: number[] = [];
let shots = 0;
for (let t = 0; t < 6000; t++) {
  // Keep every number topped up, and no slice lost for good.
  while (sim.wasps.length < 300) {
    const c = (sim.tick * 7919 + sim.wasps.length * 104729) % sim.room.cells;
    if (sim.room.open(c)) sim.addWasp('worker', { x: sim.room.x(c), y: sim.room.y(c) });
    else sim.addWasp('worker', level.nests[0]);
  }
  while (sim.shots.count < 500)
    sim.shots.fire(
      3 + ((sim.tick * 31 + sim.shots.count * 17) % 34),
      3 + ((sim.shots.count * 13) % 34),
      0.15,
      0.1,
      40,
      { damage: 0.01, push: 0, bounce: 0, over: 1, from: 0 },
    );
  for (const s of sim.slices) if (s.is === 'stolen') Object.assign(s, { is: 'cake', ...level.cake });
  const at = performance.now();
  sim.step();
  const ms = performance.now() - at;
  if (t >= 600) {
    times.push(ms);
    shots += sim.shots.count;
  }
}
times.sort((a, b) => a - b);
const at = (p: number) => times[Math.floor(times.length * p)];
console.log(
  `${times.length} ticks, 300 wasps, ${sim.placed.size} defences, ${Math.round(shots / times.length)} shots, ${W} x ${H} cells`,
);
console.log(
  `p50 ${at(0.5).toFixed(3)} ms, p99 ${at(0.99).toFixed(3)} ms, max ${times[times.length - 1].toFixed(3)} ms`,
);
console.log(at(0.99) < TARGET_MS ? `p99 is under the ${TARGET_MS} ms target.` : `MISSED the ${TARGET_MS} ms target.`);
if (at(0.99) >= TARGET_MS) process.exitCode = 1;
