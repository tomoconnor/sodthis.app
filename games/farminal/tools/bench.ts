import { ANIMAL, DUTIES, Farm, type Plan, PLANS, PLOT, plotCorner, T, UPGRADE, UPGRADES, WIDE } from '../src/sim';

/** One day on a full farm: every plot, 50 factories, 100 animals and 20 drones in the fields. */
const farm = new Farm(1);
farm.phase = 3;
farm.house = 7;
farm.money = 1e9;
farm.ideas = 1e9;
for (const what of UPGRADES)
  while (farm.priceNext(what) !== null && farm.has(what) < UPGRADE[what].prices.length)
    if (!farm.run({ do: 'learn', what })) break;
for (let round = 0; round < 4; round++) for (let plot = 0; plot < 16; plot++) farm.run({ do: 'land', plot });
for (let plot = 0; plot < 16; plot++) {
  const [x, y] = plotCorner(plot);
  farm.run({ do: 'build', build: 'road', at: Array.from({ length: PLOT }, (_, i) => (y + 12) * WIDE + x + i) });
}
let factories = 0;
let animals = 0;
let depots = 0;
for (let at = 0; at < farm.size; at++) {
  if (depots < 20 && farm.run({ do: 'build', build: 'depot', at: [at] })) {
    if (farm.joined(farm.places.at(-1)!)) depots++;
    else farm.run({ do: 'undo' });
  } else if (factories < 50 && farm.run({ do: 'build', build: 'factory', at: [at] })) {
    if (farm.joined(farm.places.at(-1)!)) farm.run({ do: 'make', at, recipe: factories++ % 6 });
    else farm.run({ do: 'undo' });
  } else if (animals < 100 && farm.run({ do: 'build', build: 'paddock', at: [at] })) {
    if (!farm.joined(farm.places.at(-1)!)) farm.run({ do: 'undo' });
    else if (farm.run({ do: 'buy', at, animal: 'hens', count: ANIMAL.hens.fits })) animals += ANIMAL.hens.fits;
  }
}
for (let i = 0; i < 26; i++) farm.run({ do: 'drone' });
for (let i = 0; i < 6; i++) farm.run({ do: 'duty', from: DUTIES[0], to: DUTIES[1 + (i % 2)] });
const plans: Plan[] = PLANS.filter((p) => p !== 'none');
for (let plot = 0; plot < 16; plot++) farm.run({ do: 'plan', plot, plan: plans[plot % plans.length] });
const times: number[] = [];
for (let d = 0; d < 400; d++) {
  farm.happened = [];
  const from = performance.now();
  farm.run({ do: 'day' });
  // The first few days are the browser warming up, and the fields filling.
  if (d >= 50) times.push(performance.now() - from);
}
times.sort((a, b) => a - b);
const at = (share: number): string => times[Math.floor(share * (times.length - 1))].toFixed(2);
console.log(
  `${farm.plotCount} plots, ${factories} factories, ${animals} animals, ${farm.droneCount} drones, ${farm.hands.length} farmhands, ${farm.tile.filter((t) => t === T.crop).length} crops`,
);
console.log(`A day takes ${at(0.5)} ms, and ${at(0.99)} ms at worst in a hundred. The target is under 4.`);
