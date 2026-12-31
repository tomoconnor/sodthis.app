/** An endless run, as it stood at the start of a round. */
export interface EndlessRun {
  seed: number;
  round: number;
  /** Fraction of full health. */
  health: number;
  killed: number;
}

export interface Save {
  /** Ids of levels won. */
  won: string[];
  muted: boolean;
  /** null follows the device setting. */
  reducedMotion: boolean | null;
  /** Most endless rounds cleared in one run. */
  bestRounds: number;
  run: EndlessRun | null;
}

function parseRun(v: unknown): EndlessRun | null {
  if (typeof v !== 'object' || v === null) return null;
  const { seed, round, health, killed } = v as Partial<Record<keyof EndlessRun, unknown>>;
  const whole = (n: unknown, min: number): n is number => Number.isSafeInteger(n) && (n as number) >= min;
  if (!whole(seed, 0) || !whole(round, 1) || !whole(killed, 0)) return null;
  if (typeof health !== 'number' || !(health > 0 && health <= 1)) return null;
  return { seed, round, health, killed };
}

const KEY = 'hedge-fund-v1';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Progress and settings. If storage is blocked, full or corrupt, the game carries on in memory. */
export class SaveFile {
  readonly data: Save = { won: [], muted: false, reducedMotion: null, bestRounds: 0, run: null };

  constructor(private readonly store: () => Store) {
    try {
      const raw: unknown = JSON.parse(this.store().getItem(KEY) ?? '{}');
      if (typeof raw !== 'object' || raw === null) return;
      const r = raw as Partial<Record<keyof Save, unknown>>;
      if (Array.isArray(r.won)) this.data.won = r.won.filter((v): v is string => typeof v === 'string');
      if (typeof r.muted === 'boolean') this.data.muted = r.muted;
      if (typeof r.reducedMotion === 'boolean') this.data.reducedMotion = r.reducedMotion;
      if (Number.isSafeInteger(r.bestRounds)) this.data.bestRounds = Math.max(0, r.bestRounds as number);
      this.data.run = parseRun(r.run);
    } catch {
      // Keep the defaults.
    }
  }

  write(): void {
    try {
      this.store().setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Progress lasts until the page closes.
    }
  }

  win(id: string): void {
    if (!this.data.won.includes(id)) this.data.won.push(id);
    this.write();
  }
}
