import { SaveSlot, type Store } from '@sodthis/save';

export interface Saved {
  /** Ids of levels that have been won. */
  done: string[];
  /** Id of the level last opened. */
  last: string;
  muted: boolean;
  symbols: boolean;
  sweep: boolean;
}

const slot = (store: () => Store): SaveSlot => new SaveSlot('silt', 'silt.v1', store);

/** Never throws. Anything missing or malformed falls back to its default. */
export function load(store: () => Store = () => localStorage): Saved {
  const o = slot(store).read();
  return {
    done: Array.isArray(o.done) ? o.done.filter((id): id is string => typeof id === 'string') : [],
    last: typeof o.last === 'string' ? o.last : '',
    muted: o.muted === true,
    symbols: o.symbols === true,
    sweep: o.sweep === true,
  };
}

/** Never throws. In private modes and when full, progress just lasts for the visit. */
export function save(saved: Saved, store: () => Store = () => localStorage): void {
  slot(store).write(saved);
}
