import type { LevelDef } from '../sim';
import hatchback from './01-hatchback.json';
import { loadLevel } from './loader';

export const LEVELS: readonly LevelDef[] = [hatchback].map(loadLevel);
