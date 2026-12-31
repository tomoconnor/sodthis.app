/**
 * Which things are worth buying? The adaptive bot plays with random likes and dislikes, and this compares the games in
 * which it spent a lot on each thing with those in which it did not. `npm run tastes [-- level ids] [--tries=20]`
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS } from '../src/content';
import { type ItemKind, ITEMS, type Level } from '../src/sim';
import { adaptive, play, type Result, type Taste } from './bots';

interface Game {
  readonly taste: Taste;
  readonly score: number;
  readonly spent: Partial<Record<ItemKind, number>>;
}
const flags = process.argv.slice(2);
const tries = Number(flags.find((f) => f.startsWith('--tries='))?.slice(8) ?? 20);
const names = flags.filter((f) => !f.startsWith('--'));
const KINDS = Object.keys(ITEMS) as ItemKind[];

/** 0 to 1 for how far it got, then 1 to 2 for how much cake was left. */
const score = (level: Level, r: Result): number => (r.won ? 1 + r.left / 8 : (r.wave - 1) / level.waves.length);

if (process.send) {
  const level = LEVELS.find((l) => l.id === names[0])!;
  let n = level.seed * 7919;
  // Good enough for picking tastes, and the same every time.
  const random = (): number => {
    n = (Math.imul(n, 1103515245) + 12345) & 0x7fffffff;
    return (n >>> 8) / 0x7fffff;
  };
  const games: Game[] = [];
  for (let i = 0; i < tries; i++) {
    const taste: Taste = {};
    for (const k of level.items) taste[k] = Number((0.2 * 40 ** random()).toFixed(2));
    const r = play(level, adaptive(taste), level.seed + i);
    const spent: Partial<Record<ItemKind, number>> = {};
    for (const k of level.items)
      spent[k] = (r.bought[k] ?? 0) * ITEMS[k].price + (r.upgraded[k] ?? 0) * ITEMS[k].steps[1].price;
    games.push({ taste, score: score(level, r), spent });
  }
  process.send(games);
} else {
  const ids = LEVELS.map((l) => l.id).filter((id) => names.length === 0 || names.includes(id));
  const results = new Map<string, Game[]>();
  const queue = [...ids];
  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism() - 3) }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        const name = id;
        await new Promise<void>((done) => {
          const child = fork(process.argv[1], [name, `--tries=${tries}`]);
          child.on('message', (m) => results.set(name, m as Game[]));
          child.on('exit', () => done());
        });
      }
    }),
  );
  const mean = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / (l.length || 1);
  console.log('Score with a lot spent on it, less score with little. Above 0 is worth buying.\n');
  console.log(`${''.padEnd(11)}${ids.map((i) => i.padStart(8)).join('')}    mean   share`);
  for (const k of KINDS) {
    const gains: number[] = [];
    const shares: number[] = [];
    const cells = ids.map((id) => {
      const games = [...results.get(id)!].filter((g) => g.spent[k] !== undefined);
      if (games.length === 0) return ''.padStart(8);
      const share = (g: Game): number => (g.spent[k] ?? 0) / mean([Object.values(g.spent).reduce((a, b) => a + b, 1)]);
      if (games.filter((g) => share(g) > 0.02).length < 4) return '-'.padStart(8);
      games.sort((a, b) => share(b) - share(a));
      const third = Math.ceil(games.length / 3);
      const gain = mean(games.slice(0, third).map((g) => g.score)) - mean(games.slice(-third).map((g) => g.score));
      gains.push(gain);
      shares.push(mean(games.map(share)));
      return gain.toFixed(2).padStart(8);
    });
    console.log(
      `${k.padEnd(11)}${cells.join('')}${mean(gains).toFixed(2).padStart(8)}${(mean(shares) * 100).toFixed(0).padStart(7)}%`,
    );
  }
  console.log(
    `\n${'mean score'.padEnd(11)}${ids
      .map((i) =>
        mean(results.get(i)!.map((g) => g.score))
          .toFixed(2)
          .padStart(8),
      )
      .join('')}`,
  );
  console.log(
    `${'best score'.padEnd(11)}${ids
      .map((i) =>
        Math.max(...results.get(i)!.map((g) => g.score))
          .toFixed(2)
          .padStart(8),
      )
      .join('')}`,
  );
}
