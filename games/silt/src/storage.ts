const KEY = 'silt.v1';

export interface Saved {
  /** Ids of levels that have been won. */
  done: string[];
  /** Id of the level last opened. */
  last: string;
  muted: boolean;
  symbols: boolean;
  sweep: boolean;
}

const DEFAULTS: Saved = { done: [], last: '', muted: false, symbols: false, sweep: false };

/** Never throws. Anything missing or malformed falls back to its default. */
export function load(storage: () => Storage = () => localStorage): Saved {
  try {
    const raw: unknown = JSON.parse(storage().getItem(KEY) ?? '{}');
    if (typeof raw !== 'object' || raw === null) return { ...DEFAULTS, done: [] };
    const o = raw as Record<string, unknown>;
    return {
      done: Array.isArray(o.done) ? o.done.filter((id): id is string => typeof id === 'string') : [],
      last: typeof o.last === 'string' ? o.last : '',
      muted: o.muted === true,
      symbols: o.symbols === true,
      sweep: o.sweep === true,
    };
  } catch {
    return { ...DEFAULTS, done: [] };
  }
}

/** Never throws. In private modes and when full, progress just lasts for the visit. */
export function save(saved: Saved, storage: () => Storage = () => localStorage): void {
  try {
    storage().setItem(KEY, JSON.stringify(saved));
  } catch {
    // Nothing useful to do.
  }
}
