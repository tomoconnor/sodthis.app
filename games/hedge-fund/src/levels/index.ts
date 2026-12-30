import type { Level } from '../sim/level';
import { parseLevel } from './loader';
import slice from './slice.json';

export const LEVELS: readonly Level[] = [slice].map(parseLevel);
