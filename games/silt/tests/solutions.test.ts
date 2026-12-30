import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyMove, Sim, type Move } from '../src/sim';
import { parseLevel } from '../src/levels/loader';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const files = readdirSync(new URL('../src/levels/', import.meta.url)).filter((f) => f.endsWith('.json'));

describe('every shipped level', () => {
  it.each(files)('%s has a saved solution that wins', (file) => {
    const level = parseLevel(read(`../src/levels/${file}`));
    const { moves } = read(`../solutions/${level.id}.json`) as { moves: Move[] };
    const sim = new Sim(level);
    expect(sim.settle()).toBe(true);
    for (const move of moves) {
      expect(sim.isWon()).toBe(false);
      expect(applyMove(sim, move)).toBe(true);
      expect(sim.settle()).toBe(true);
    }
    expect(sim.isWon()).toBe(true);
  });
});
