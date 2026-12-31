import type { Level } from '../sim/level';
import { parseLevel } from './loader';

const files = import.meta.glob<unknown>('./data/*.json', { eager: true, import: 'default' });

/** In play order, which is file-name order. */
export const LEVELS: readonly Level[] = Object.keys(files)
  .sort()
  .map((k) => parseLevel(files[k]));
