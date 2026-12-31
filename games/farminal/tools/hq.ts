import type { Farm } from '../src/sim';
import { fresh, play, STYLES } from './bot';

/** A farm that a bot has just brought to Headquarters, for trying the third phase. */
export function hq(): Farm {
  const farm = fresh(1);
  play(farm, STYLES[0], 400, undefined, 3);
  farm.happened = [];
  return farm;
}
