import { SaveSlot, type Store } from '@sodthis/save';
import { SLICES } from './sim';

export interface Settings {
  muted: boolean;
  /** null follows the device. */
  still: boolean | null;
  /** Plain shapes for wasps. */
  simple: boolean;
  danger: boolean;
  smell: boolean;
}

/** Settings, and the most slices ever left on each level. */
export class Saves {
  readonly settings: Settings;
  readonly best: Record<string, number> = {};
  private readonly slot: SaveSlot;

  constructor(store: () => Store = () => localStorage) {
    this.slot = new SaveSlot('sting-operation', null, store);
    const { settings, best } = this.slot.read();
    const s = (typeof settings === 'object' && settings !== null ? settings : {}) as Record<string, unknown>;
    this.settings = {
      muted: s.muted === true,
      still: typeof s.still === 'boolean' ? s.still : null,
      simple: s.simple === true,
      danger: s.danger !== false,
      smell: s.smell === true,
    };
    if (typeof best === 'object' && best !== null)
      for (const [id, n] of Object.entries(best)) if (Number.isInteger(n) && n >= 1 && n <= SLICES) this.best[id] = n;
  }

  /** Whether a level can be played: the first, any already won, and the one after a win. */
  open(ids: readonly string[], i: number): boolean {
    return i === 0 || ids[i] in this.best || ids[i - 1] in this.best;
  }

  /** Returns true if it beats what was there. */
  won(id: string, left: number): boolean {
    if (left <= (this.best[id] ?? 0)) return false;
    this.best[id] = left;
    this.write();
    return true;
  }

  write(): void {
    this.slot.write({ settings: this.settings, best: this.best });
  }
}
