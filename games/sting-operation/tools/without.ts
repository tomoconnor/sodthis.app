/**
 * Can the levels be won without any one thing? The adaptive bot plays with each item off the shelf in turn. An item that
 * cannot be missed is too strong, or the level leans on it. `npm run without [-- level ids] [--seeds=4]`
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS } from '../src/content';
import { type ItemKind, ITEMS } from '../src/sim';
import { adaptive, play } from './bots';

const flags = process.argv.slice(2);
const seeds = Number(flags.find((f) => f.startsWith('--seeds='))?.slice(8) ?? 4);
const names = flags.filter((f) => !f.startsWith('--'));
const KINDS = Object.keys(ITEMS) as ItemKind[];

if (process.send) {
  const level = LEVELS.find((l) => l.id === names[0])!;
  const wins: Partial<Record<ItemKind, number>> = {};
  for (const k of level.items) {
    const items = level.items.filter((i) => i !== k);
    let won = 0;
    for (let i = 0; i < seeds; i++) if (play({ ...level, items }, adaptive(), level.seed + i * 101).won) won++;
    wins[k] = won;
  }
  process.send(wins);
} else {
  const ids = LEVELS.map((l) => l.id).filter((id, i) => (names.length === 0 ? i >= 4 : names.includes(id)));
  const results = new Map<string, Partial<Record<ItemKind, number>>>();
  const queue = [...ids];
  await Promise.all(
    Array.from({ length: Math.max(1, availableParallelism() - 3) }, async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        const name = id;
        await new Promise<void>((done, fail) => {
          const child = fork(process.argv[1], [name, `--seeds=${seeds}`]);
          child.on('message', (m) => results.set(name, m as Partial<Record<ItemKind, number>>));
          child.on('exit', (code) => (code === 0 ? done() : fail(new Error(`${name} failed`))));
        });
      }
    }),
  );
  console.log(`Wins out of ${seeds} for the adaptive bot with one thing off sale.\n`);
  console.log(`${''.padEnd(11)}${ids.map((i) => i.padStart(8)).join('')}`);
  for (const k of KINDS)
    console.log(`${k.padEnd(11)}${ids.map((id) => String(results.get(id)![k] ?? '').padStart(8)).join('')}`);
}
