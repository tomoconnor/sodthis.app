/**
 * Every bot plays every level with several seeds, one process per level. `npm run balance`, or `npm run balance -- oven
 * roof` for some of them, or with `--seeds=3`. Bots show that a level can be won or lost. They do not show it is fun.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS } from '../src/content';
import { type ItemKind, ITEMS } from '../src/sim';
import { BOTS, play, type Result } from './bots';

type Short = Omit<Result, 'recording' | 'hash'>;
const flags = process.argv.slice(2);
const seeds = Number(flags.find((f) => f.startsWith('--seeds='))?.slice(8) ?? 6);
const names = flags.filter((f) => !f.startsWith('--'));

if (process.send) {
  const level = LEVELS.find((l) => l.id === names[0])!;
  const out: Record<string, Short[]> = {};
  for (const [name, bot] of Object.entries(BOTS))
    out[name] = Array.from({ length: seeds }, (_, i) => {
      const { recording: _r, hash: _h, ...rest } = play(level, bot(), level.seed + i * 101);
      return rest;
    });
  process.send(out);
} else {
  const ids = LEVELS.map((l) => l.id).filter((id) => names.length === 0 || names.includes(id));
  const results = new Map<string, Record<string, Short[]>>();
  const queue = [...ids];
  const worker = async (): Promise<void> => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      const name = id;
      await new Promise<void>((done, fail) => {
        const child = fork(process.argv[1], [name, `--seeds=${seeds}`]);
        child.on('message', (m) => results.set(name, m as Record<string, Short[]>));
        child.on('exit', (code) => (code === 0 ? done() : fail(new Error(`${name} failed`))));
      });
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 3) }, worker));

  const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / (list.length || 1);
  console.log(`Wins out of ${seeds}, then mean slices left (or the wave it lost in).`);
  console.log(
    `${''.padEnd(12)}${Object.keys(BOTS)
      .map((b) => b.padStart(15))
      .join('')}   minutes  spare`,
  );
  for (const id of ids) {
    const r = results.get(id)!;
    const cells = Object.values(r).map((runs) => {
      const wins = runs.filter((x) => x.won);
      const tail =
        wins.length * 2 >= runs.length
          ? `${mean(wins.map((x) => x.left)).toFixed(1)} left`
          : `wave ${mean(runs.filter((x) => !x.won).map((x) => x.wave)).toFixed(1)}`;
      return `${wins.length}, ${tail}`.padStart(15);
    });
    const best = r.adaptive;
    console.log(
      `${String(LEVELS.findIndex((l) => l.id === id) + 1).padStart(2)} ${id.padEnd(9)}${cells.join('')}${mean(
        best.map((x) => x.seconds / 60),
      )
        .toFixed(1)
        .padStart(10)}${mean(best.map((x) => x.spare))
        .toFixed(0)
        .padStart(7)}`,
    );
  }
  console.log('\nWhat the adaptive bot bought, upgraded and killed with, a game, where it was on sale:');
  for (const kind of Object.keys(ITEMS) as ItemKind[]) {
    const games = LEVELS.filter((l) => ids.includes(l.id) && l.items.includes(kind)).flatMap(
      (l) => results.get(l.id)!.adaptive,
    );
    const sum = (f: (r: Short) => number | undefined): string =>
      mean(games.map((g) => f(g) ?? 0))
        .toFixed(1)
        .padStart(6);
    console.log(
      `${kind.padEnd(11)}${sum((g) => g.bought[kind])}${sum((g) => g.upgraded[kind])}${sum((g) => g.kills[kind])}`,
    );
  }
  console.log('\nBots show that a level can be won or lost. They do not show that it is fun.');
}
