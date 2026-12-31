import { SaveSlot, type Store } from '@sodthis/save';
import { Sim, type Level, type Snapshot } from './sim';

export interface Loaded {
  readonly sim: Sim;
  readonly muted: boolean;
  /** There was a game to carry on with. */
  readonly resumed: boolean;
  /** There was one, but it is damaged or from another version of the game. */
  readonly lost: boolean;
}

/** The whole game under one key, so that it carries on exactly where it stopped. */
export class Saves {
  private readonly slot: SaveSlot;

  constructor(
    private readonly level: Level,
    store: () => Store = () => localStorage,
  ) {
    this.slot = new SaveSlot('bulldosh', null, store);
  }

  load(): Loaded {
    const { sim: saved, muted } = this.slot.read();
    const rest = { muted: muted === true };
    if (saved === undefined || saved === null)
      return { sim: new Sim(this.level), ...rest, resumed: false, lost: false };
    try {
      // `restore` checks everything, whatever type it turns out to be.
      const sim = Sim.restore(this.level, saved as Snapshot);
      return { sim, ...rest, resumed: sim.tick > 0, lost: false };
    } catch {
      return { sim: new Sim(this.level), ...rest, resumed: false, lost: true };
    }
  }

  write(sim: Sim, muted: boolean): void {
    this.slot.write({ sim: sim.snapshot(), muted });
  }
}
