import slice from './data/slice.json';
import { loadLevel } from './loader';

export const LEVEL = loadLevel(slice);
