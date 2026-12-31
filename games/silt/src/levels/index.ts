import type { LevelDef } from '../sim';
import { parseLevel } from './loader';

const files = import.meta.glob<unknown>('./*.json', { eager: true, import: 'default' });

/** Every shipped level, in file name order. */
export const LEVELS: readonly LevelDef[] = Object.keys(files)
  .sort()
  .map((name) => parseLevel(files[name]));
