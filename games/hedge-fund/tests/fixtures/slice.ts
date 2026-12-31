import { parseLevel } from '../../src/levels/loader';
import json from './slice.json';

/** The approved first playable level, frozen: sim tests must not shift when shipped levels are retuned. */
export const SLICE = parseLevel(json);
