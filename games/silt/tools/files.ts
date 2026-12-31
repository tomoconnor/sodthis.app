import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseLevel } from '../src/levels/loader';
import type { LevelDef, Move } from '../src/sim';

const LEVELS = new URL('../src/levels/', import.meta.url);
const SOLUTIONS = new URL('../solutions/', import.meta.url);

export const MODES = ['exact', 'sweep'] as const;
export type Mode = (typeof MODES)[number];
export type Solutions = Partial<Record<Mode, Move[]>>;

const read = (url: URL | string): unknown => JSON.parse(readFileSync(url, 'utf8'));

export const levelFiles = (): string[] =>
  readdirSync(LEVELS)
    .filter((f) => f.endsWith('.json'))
    .sort();

/** Loads a shipped level by file name, or any level by path. */
export function loadLevel(file: string): LevelDef {
  return parseLevel(read(levelFiles().includes(file) ? new URL(file, LEVELS) : file));
}

export function loadSolutions(id: string): Solutions {
  try {
    return read(new URL(`${id}.json`, SOLUTIONS)) as Solutions;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

export function saveSolutions(id: string, solutions: Solutions): void {
  const line = (m: Move): string => `    { "block": ${m.block}, "x": ${m.x}, "y": ${m.y} }`;
  const parts = MODES.flatMap((mode) => {
    const moves = solutions[mode];
    return moves ? [`  "${mode}": [\n${moves.map(line).join(',\n')}\n  ]`] : [];
  });
  writeFileSync(new URL(`${id}.json`, SOLUTIONS), `{\n${parts.join(',\n')}\n}\n`);
}
