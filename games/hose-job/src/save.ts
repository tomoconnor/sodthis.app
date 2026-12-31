import { SaveSlot, type Store } from '@sodthis/save';

export interface Save {
  /** Ids of levels won. */
  won: string[];
  /** Id of the level last opened. */
  last: string;
  muted: boolean;
  /** null follows the device setting. */
  reducedMotion: boolean | null;
}

/** Progress and settings. If storage is blocked, full or corrupt, the game carries on in memory. */
export class SaveFile {
  readonly data: Save = { won: [], last: '', muted: false, reducedMotion: null };
  private readonly slot: SaveSlot;

  constructor(store: () => Store) {
    this.slot = new SaveSlot('hose-job', 'hose-job-v1', store);
    const r = this.slot.read();
    if (Array.isArray(r.won)) this.data.won = r.won.filter((v): v is string => typeof v === 'string');
    if (typeof r.last === 'string') this.data.last = r.last;
    if (typeof r.muted === 'boolean') this.data.muted = r.muted;
    if (typeof r.reducedMotion === 'boolean') this.data.reducedMotion = r.reducedMotion;
  }

  set(change: Partial<Save>): void {
    Object.assign(this.data, change);
    this.slot.write(this.data);
  }

  win(id: string): void {
    if (!this.data.won.includes(id)) this.set({ won: [...this.data.won, id] });
  }
}
