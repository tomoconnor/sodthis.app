import type { Level } from '../sim';
import bay from './data/bay.json';
import cold from './data/cold.json';
import fuse from './data/fuse.json';
import gallery from './data/gallery.json';
import oven from './data/oven.json';
import pantry from './data/pantry.json';
import proving from './data/proving.json';
import queen from './data/queen.json';
import roof from './data/roof.json';
import slice from './data/slice.json';
import staff from './data/staff.json';
import step from './data/step.json';
import { loadLevel } from './loader';

/** In the order they are played. */
export const LEVELS: readonly Level[] = [
  step,
  slice,
  pantry,
  cold,
  oven,
  proving,
  staff,
  fuse,
  gallery,
  bay,
  roof,
  queen,
].map(loadLevel);
