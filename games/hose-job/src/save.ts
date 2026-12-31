export interface Save {
  /** Ids of levels won. */
  won: string[];
  /** Id of the level last opened. */
  last: string;
  muted: boolean;
  /** null follows the device setting. */
  reducedMotion: boolean | null;
}

const KEY = 'hose-job-v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Progress and settings. If storage is blocked, full or corrupt, the game carries on in memory. */
export class SaveFile {
  readonly data: Save = { won: [], last: '', muted: false, reducedMotion: null };

  constructor(private readonly store: () => Store) {
    try {
      const raw: unknown = JSON.parse(this.store().getItem(KEY) ?? '{}');
      if (typeof raw !== 'object' || raw === null) return;
      const r = raw as Partial<Record<keyof Save, unknown>>;
      if (Array.isArray(r.won)) this.data.won = r.won.filter((v): v is string => typeof v === 'string');
      if (typeof r.last === 'string') this.data.last = r.last;
      if (typeof r.muted === 'boolean') this.data.muted = r.muted;
      if (typeof r.reducedMotion === 'boolean') this.data.reducedMotion = r.reducedMotion;
    } catch {
      // Keep the defaults.
    }
  }

  set(change: Partial<Save>): void {
    Object.assign(this.data, change);
    try {
      this.store().setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Progress lasts until the page closes.
    }
  }

  win(id: string): void {
    if (!this.data.won.includes(id)) this.set({ won: [...this.data.won, id] });
  }
}
