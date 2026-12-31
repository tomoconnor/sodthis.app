import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Shot } from '../src/sim';

interface Solution {
  readonly level: string;
  readonly shots: Shot[];
}

const pathOf = (id: string): string => `solutions/${id}.json`;

/** The saved solution, or null. Run from the project folder. */
export function readSolution(id: string): Shot[] | null {
  if (!existsSync(pathOf(id))) return null;
  return (JSON.parse(readFileSync(pathOf(id), 'utf8')) as Solution).shots;
}

export function writeSolution(id: string, shots: Shot[]): void {
  writeFileSync(pathOf(id), `${JSON.stringify({ level: id, shots })}\n`);
}
