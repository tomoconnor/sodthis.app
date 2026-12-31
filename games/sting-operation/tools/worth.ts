/**
 * Is a thing worth its price? The adaptive bot starts either with one of it, on the best spot and with its basic
 * upgrade, or with the same crumbs. Waves are made harder than in the game, so that there is room to do better.
 * `npm run worth [-- level ids] [--seeds=4]`
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS } from '../src/content';
import { type ItemKind, ITEMS, type Level } from '../src/sim';
import { adaptive, type Bot, bestSpot, play, type Result } from './bots';

const HARDER = 1.35;
const flags = process.argv.slice(2);
const seeds = Number(flags.find((f) => f.startsWith('--seeds='))?.slice(8) ?? 4);
const names = flags.filter((f) => !f.startsWith('--'));
const KINDS = Object.keys(ITEMS) as ItemKind[];

/** Slices left, with waves survived counting for a little when it loses. */
const score = (level: Level, r: Result): number => (r.won ? 2 + r.left : (2 * (r.wave - 1)) / level.waves.length);
const mean = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / (l.length || 1);

if (process.send) {
  const found = LEVELS.find((l) => l.id === names[0])!;
  const out: Partial<Record<ItemKind, number>> = {};
  for (const kind of found.items) {
    const gift = ITEMS[kind].price + ITEMS[kind].steps[0].price;
    const level: Level = {
      ...found,
      crumbs: found.crumbs + gift,
      waves: found.waves.map((w) =>
        w.map((g) => (g.wasp === 'queen' ? g : { ...g, count: Math.round(g.count * HARDER) })),
      ),
    };
    const given = (): Bot => {
      const rest = adaptive();
      let spot = -1;
      return (sim, give) => {
        if (spot < 0) give({ do: 'place', item: kind, spot: (spot = bestSpot(sim, kind)) });
        else if (sim.placed.get(spot)?.tier === 0 && sim.wave === 0 && give({ do: 'upgrade', spot, to: 1 })) return;
        else rest(sim, give);
      };
    };
    const run = (bot: () => Bot): number =>
      mean(Array.from({ length: seeds }, (_, i) => score(level, play(level, bot(), level.seed + i * 37))));
    out[kind] = run(given) - run(adaptive);
  }
  process.send(out);
} else {
  const ids = LEVELS.slice(3)
    .map((l) => l.id)
    .filter((id) => names.length === 0 || names.includes(id));
  const results = new Map<string, Partial<Record<ItemKind, number>>>();
  const queue = [...ids];
  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism() - 2) }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        const name = id;
        await new Promise<void>((done) => {
          const child = fork(process.argv[1], [name, `--seeds=${seeds}`]);
          child.on('message', (m) => results.set(name, m as Partial<Record<ItemKind, number>>));
          child.on('exit', () => done());
        });
      }
    }),
  );
  console.log('Slices gained by starting with one of it, rather than with what it costs.\n');
  console.log(`${''.padEnd(11)}${ids.map((i) => i.padStart(8)).join('')}    mean`);
  for (const k of KINDS) {
    const row = ids.map((id) => results.get(id)?.[k]);
    const known = row.filter((v) => v !== undefined);
    console.log(
      `${k.padEnd(11)}${row.map((v) => (v === undefined ? '' : v.toFixed(1)).padStart(8)).join('')}${mean(known).toFixed(1).padStart(8)}`,
    );
  }
}
