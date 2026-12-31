import { loadLevel } from '../../src/content/loader';
import slice from './slice.json';

/** The one-area test build that the owner played and approved. Kept so the feel tests go on measuring the same thing. */
export const SLICE = loadLevel(slice);
