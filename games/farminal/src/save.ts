import { SaveSlot, type Store } from '@sodthis/save';
import { edgesRound, Farm, GOODS, LESSONS, type Snapshot, START_TALL, T, UPGRADES, WIDE } from './sim';

/** Raise this when a snapshot's fields change, and teach `load` about the old ones. */
const VERSION = 6;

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
    else if (typeof r.version === 'number' && STEPS[r.version - 1])
      this.farm = STEPS.slice(r.version - 1).reduce((farm, step) => step(farm), r.farm as unknown);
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

/** Version 1 had no farmhouse. Finds somewhere to put one, and gives back what the changed upgrades cost. */
function fromFirst(old: unknown): unknown {
  try {
    const s = structuredClone(old) as Omit<Snapshot, 'house'> & { house?: number };
    const clear = (at: number): boolean => [T.grass, T.soil, T.crop].some((t) => t === s.tile[at]);
    const square = (at: number): number[] => [at, at + 1, at + WIDE, at + WIDE + 1];
    const mid = (START_TALL >> 1) * WIDE + (WIDE >> 1);
    const far = (at: number): number =>
      Math.abs((at % WIDE) - (mid % WIDE)) + Math.abs(Math.floor(at / WIDE) - Math.floor(mid / WIDE));
    const spots = s.tile
      .map((_, at) => at)
      .filter((at) => at % WIDE < WIDE - 1 && at < WIDE * (s.tall - 1))
      .sort((a, b) => far(a) - far(b));
    s.houseAt = spots.find((at) => square(at).every(clear)) ?? 0;
    for (const at of square(s.houseAt)) {
      s.tile[at] = T.house;
      s.crop[at] = s.age[at] = s.dry[at] = s.can[at] = s.memory[at] = 0;
    }
    s.house = 0;
    const [early] = s.level.splice(6, 1);
    s.ideas += [0, 45, 155, 385][early] + (s.phase > 1 ? 1500 : 0);
    s.phase = 1;
    s.jobs = Math.min(s.jobs, 48);
    s.lesson = LESSONS.findIndex((l) => 'have' in l.count && l.count.have === 'house');
    s.lessonDone = 0;
    return s;
  } catch {
    return { broken: true };
  }
}

/** Version 2 had only crops, and no factories, animals or orders. */
function fromSecond(old: unknown): unknown {
  try {
    const s = structuredClone(old) as Snapshot;
    const fill = <V>(list: V[], length: number, v: V): V[] => [...list, ...Array(length - list.length).fill(v)];
    s.stock = fill(s.stock, GOODS.length, 0);
    s.hold = fill(s.hold, GOODS.length, false);
    s.price = fill(s.price, GOODS.length, 1);
    for (const a of s.ahead) a.push = fill(a.push, GOODS.length, 0);
    s.level = fill(s.level, UPGRADES.length, 0);
    s.places = [];
    s.orders = [];
    s.filled = 0;
    return s;
  } catch {
    return { broken: true };
  }
}

/** In version 3 a hedge filled a tile. Now it grows round the outside of that tile, which is free again. */
function fromThird(old: unknown): unknown {
  try {
    const s = structuredClone(old) as Snapshot;
    const lines = new Set<number>();
    s.tile.forEach((t, at) => {
      if (t !== 8) return;
      s.tile[at] = T.grass;
      for (const id of edgesRound(at, at)) lines.add(id);
    });
    s.hedges = [...lines];
    s.under = s.tile.map(() => 0);
    return s;
  } catch {
    return { broken: true };
  }
}

/** Version 4 let everyone drag to till and water. Now both are ideas to buy. */
function fromFourth(old: unknown): unknown {
  try {
    const s = structuredClone(old) as Snapshot;
    s.level = UPGRADES.map((_, i) => s.level[i] ?? 0);
    return s;
  } catch {
    return { broken: true };
  }
}

/** In version 5 every silo held anything. */
function fromFifth(old: unknown): unknown {
  try {
    const s = structuredClone(old) as Snapshot;
    s.holds = s.tile.map(() => 0);
    return s;
  } catch {
    return { broken: true };
  }
}

/** Each brings a farm one version on, from the first. */
const STEPS: readonly ((old: unknown) => unknown)[] = [fromFirst, fromSecond, fromThird, fromFourth, fromFifth];
