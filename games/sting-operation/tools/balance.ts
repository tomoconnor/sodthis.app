/** Every bot plays the level with several seeds. `npm run balance` */
import { LEVEL } from '../src/content';
import { BOTS, play } from './bots';

const SEEDS = 8;
for (const [name, bot] of Object.entries(BOTS)) {
  const runs = Array.from({ length: SEEDS }, (_, i) => play(LEVEL, bot(), LEVEL.seed + i));
  const wins = runs.filter((r) => r.won);
  const mean = (f: (r: (typeof runs)[number]) => number) => (runs.reduce((a, r) => a + f(r), 0) / SEEDS).toFixed(1);
  const items = ['icing', 'newspaper', 'jar', 'candle'] as const;
  console.log(
    `${name.padEnd(10)} won ${wins.length}/${SEEDS}, slices left ${runs.map((r) => r.left).join(' ')}, reached wave ${mean((r) => r.wave)}, ` +
      `${mean((r) => r.seconds)} s, grabs ${mean((r) => r.grabbed)}, rescues ${mean((r) => r.rescued)}, bought ${items.map((k) => `${k} ${mean((r) => r.bought[k] ?? 0)}`).join(', ')}`,
  );
}
console.log('Bots show that a level can be won or lost. They do not show that it is fun.');
