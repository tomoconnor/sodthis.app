import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { replay, type InputLog } from '../src/sim/replay';
import { novices, play } from '../tools/bots';
import { expectBalanced } from './helpers';

/** Every level has a recorded input, made by `npm run balance`, that still wins. */
export function testReplays(from: number, to: number): void {
  it.each(LEVELS.slice(from, to).map((l) => [l.id, l] as const))('%s: the recorded input wins', (id, level) => {
    const log = JSON.parse(readFileSync(new URL(`./replays/${id}.json`, import.meta.url), 'utf8')) as InputLog;
    const sim = replay(level, log);
    expect(sim.status).toBe('won');
    expect(sim.health).toBeGreaterThan(0);
    expectBalanced(sim);
  });
}

export function testCentreLoses(from: number, to: number): void {
  it.each(LEVELS.slice(from, to).map((l) => [l.id, l] as const))('%s: staying in the centre loses', (_, level) => {
    expect(replay(level, [[1, level.field.width / 2]]).status).toBe('lost');
  });
}

/** The difficulty check: first-time players with ordinary bad habits must win. If this fails, ease the level. */
export function testNovicesWin(index: number): void {
  const level = LEVELS[index];
  it.each(novices(level).map((n) => [n.name, n.bot] as const))(
    `${level.id}: a novice who is or does "%s" wins`,
    (_, bot) => {
      const result = play(level, bot());
      expect(result.won).toBe(true);
      expect(result.health).toBeGreaterThan(0.5);
    },
  );
}
