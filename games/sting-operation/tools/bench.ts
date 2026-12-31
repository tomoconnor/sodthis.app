/**
 * Times a tick with 300 wasps, 40 defences, 500 shots and a room full of steam. Run with `npm run bench`, which bundles first: under Vitest,
 * instrumentation makes the sim look slower.
 */
import { loadLevel } from '../src/content/loader';
import { type ItemKind, ITEMS, PLAIN, Sim, type WaspKind } from '../src/sim';

const TARGET_MS = 4;
const KINDS = Object.keys(ITEMS) as ItemKind[];
const WASPS: readonly WaspKind[] = ['worker', 'worker', 'drunk', 'hornet', 'scout', 'worker', 'queen'];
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
  story: 'A test.',
  seed: 1,
  map,
  cake: [34, 36],
  nests: [[20, 1]],
  spots,
  items: KINDS,
  crumbs: 100000,
  bonus: 0,
  waves: [[{ wasp: 'worker', nest: 0, count: 1, after: 100000000, every: 1 }]],
});
const sim = new Sim(level);
spots.forEach((_, i) => {
  sim.step([{ do: 'place', item: KINDS[i % KINDS.length], spot: i }]);
  sim.step([{ do: 'turn', spot: i, way: (i * 3) % 8 }]);
});
sim.step([{ do: 'wave' }]);
const times: number[] = [];
let shots = 0;
let steamy = 0;
for (let t = 0; t < 6000; t++) {
  // Keep every number topped up, and no slice lost for good.
  while (sim.wasps.length < 300) {
    const c = (sim.tick * 7919 + sim.wasps.length * 104729) % sim.room.cells;
    if (sim.room.open(c)) sim.addWasp(WASPS[sim.tick % WASPS.length], { x: sim.room.x(c), y: sim.room.y(c) });
    else sim.addWasp('worker', level.nests[0]);
  }
  while (sim.shots.count < 500)
    sim.shots.fire(
      3 + ((sim.tick * 31 + sim.shots.count * 17) % 34),
      3 + ((sim.shots.count * 13) % 34),
      0.15,
      0.1,
      40,
      { ...PLAIN, damage: 0.01, over: 1 },
    );
  // Kettles alone would leave most of this big room clear.
  if (t % 20 === 0) for (let i = 0; i < 12; i++) sim.steam.add({ x: 4 + i * 2.7, y: 8 + ((t / 20 + i) % 9) * 3 }, 1.5);
  for (const s of sim.slices) if (s.is === 'stolen') Object.assign(s, { is: 'cake', ...level.cake });
  const at = performance.now();
  sim.step();
  const ms = performance.now() - at;
  if (t >= 600) {
    times.push(ms);
    shots += sim.shots.count;
    if (t % 100 === 0) steamy += sim.steam.thick.filter((v) => v > 0.05).length;
  }
}
times.sort((a, b) => a - b);
const at = (p: number) => times[Math.floor(times.length * p)];
console.log(
  `${times.length} ticks, 300 wasps, ${sim.placed.size} defences, ${Math.round(shots / times.length)} shots, ${W} x ${H} cells, ${Math.round(steamy / (times.length / 100))} of them steamy`,
);
console.log(
  `p50 ${at(0.5).toFixed(3)} ms, p99 ${at(0.99).toFixed(3)} ms, max ${times[times.length - 1].toFixed(3)} ms`,
);
console.log(at(0.99) < TARGET_MS ? `p99 is under the ${TARGET_MS} ms target.` : `MISSED the ${TARGET_MS} ms target.`);
if (at(0.99) >= TARGET_MS) process.exitCode = 1;
