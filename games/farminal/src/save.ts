import { SaveSlot, type Store } from '@sodthis/save';
import { Farm } from './sim';

/** Raise this when a snapshot's fields change, and teach `load` about the old ones. */
const VERSION = 1;

export interface Settings {
  muted: boolean;
  /** null follows the device setting. */
  still: boolean | null;
  /** Hints already given. */
  told: string[];
}

/** The farm and the settings. If storage is blocked, full or corrupt, the game carries on in memory. */
export class Saves {
  readonly settings: Settings = { muted: false, still: null, told: [] };
  /** True if there was a farm that could not be read. */
  lost = false;
  private farm: unknown;
  private readonly slot: SaveSlot;

  constructor(store: () => Store = () => localStorage) {
    this.slot = new SaveSlot('farminal', null, store);
    const r = this.slot.read();
    const s = (typeof r.settings === 'object' && r.settings !== null ? r.settings : {}) as Record<string, unknown>;
    if (typeof s.muted === 'boolean') this.settings.muted = s.muted;
    if (typeof s.still === 'boolean') this.settings.still = s.still;
    if (Array.isArray(s.told)) this.settings.told = s.told.filter((v): v is string => typeof v === 'string');
    if (r.version === VERSION) this.farm = r.farm;
    else if (r.farm) this.lost = true;
  }

  load(): Farm | null {
    if (!this.farm) return null;
    try {
      return Farm.restore(this.farm as ReturnType<Farm['snapshot']>);
    } catch {
      this.lost = true;
      return null;
    }
  }

  write(farm: Farm): void {
    this.farm = farm.snapshot();
    this.flush();
  }
  /** Settings only. */
  flush(): void {
    this.slot.write({ version: VERSION, settings: this.settings, farm: this.farm });
  }
}
