import { SaveSlot, type Store } from '@sodthis/save';
import {
  VALLEY_LESSON,
  DUTIES,
  edge,
  Farm,
  GOODS,
  HOME,
  LESSONS,
  PLOTS,
  type Snapshot,
  T,
  TALL,
  UPGRADES,
  WIDE,
  World,
  LAND_SQUARES,
  OUTBREAKS,
  UNION,
} from './sim';

/** Raise this when a snapshot's fields change, and teach `load` about the old ones. */
const VERSION = 11;

export interface Settings {
  /** Panels made small, to show more of the farm. */
  smallTop: boolean;
  smallDock: boolean;
  muted: boolean;
  /** null follows the device setting. */
  still: boolean | null;
  /** Hints already given. */
  told: string[];
}

const LOST = 'sodthis:farminal:lost';

/** The farm in a save, brought up to this version, or undefined. */
function upToDate(r: Record<string, unknown>): unknown {
  if (r.version === VERSION) return r.farm;
  if (typeof r.version !== 'number' || !STEPS[r.version - 1]) return undefined;
  return STEPS.slice(r.version - 1).reduce((farm, step) => step(farm), r.farm);
}
function readable(farm: unknown): Farm | null {
  if (!farm) return null;
  try {
    return Farm.restore(farm as Snapshot);
  } catch {
    return null;
  }
}

/** The farm and the settings. If storage is blocked, full or corrupt, the game carries on in memory. */
export class Saves {
  readonly settings: Settings = { smallTop: false, smallDock: false, muted: false, still: null, told: [] };
  /** True if there was a farm that could not be read. */
  lost = false;
  private farm: unknown;
  private readonly slot: SaveSlot;

  constructor(private readonly store: () => Store = () => localStorage) {
    this.slot = new SaveSlot('farminal', null, store);
    const r = this.slot.read();
    const s = (typeof r.settings === 'object' && r.settings !== null ? r.settings : {}) as Record<string, unknown>;
    if (typeof s.muted === 'boolean') this.settings.muted = s.muted;
    if (typeof s.smallTop === 'boolean') this.settings.smallTop = s.smallTop;
    if (typeof s.smallDock === 'boolean') this.settings.smallDock = s.smallDock;
    if (typeof s.still === 'boolean') this.settings.still = s.still;
    if (Array.isArray(s.told)) this.settings.told = s.told.filter((v): v is string => typeof v === 'string');
    this.farm = upToDate(r);
    // Set aside a farm that cannot be read before anything is written over it: a later fix may bring it back.
    if (r.farm && !readable(this.farm)) {
      this.lost = true;
      this.farm = undefined;
      try {
        if (!store().getItem(LOST)) store().setItem(LOST, JSON.stringify(r));
      } catch {
        // Nowhere to put it.
      }
    }
  }
  /** A farm that was set aside, if it can be read now. */
  found(): Farm | null {
    try {
      return readable(upToDate(JSON.parse(this.store().getItem(LOST) || '{}')));
    } catch {
      return null;
    }
  }
  /** Once it has been brought back. */
  forget(): void {
    try {
      this.store().setItem(LOST, '');
    } catch {
      // It will only be offered again.
    }
  }

  load(): Farm | null {
    return readable(this.farm);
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

/** Up to version 6 the farm was this many tiles across and down. */
const OLD = 30;

/** Version 1 had no farmhouse. Finds somewhere to put one, and gives back what the changed upgrades cost. */
function fromFirst(old: unknown): unknown {
  try {
    const s = structuredClone(old) as Omit<Snapshot, 'house'> & { house?: number };
    const clear = (at: number): boolean => [T.grass, T.soil, T.crop].some((t) => t === s.tile[at]);
    const square = (at: number): number[] => [at, at + 1, at + OLD, at + OLD + 1];
    const mid = (OLD >> 1) * OLD + (OLD >> 1);
    const far = (at: number): number =>
      Math.abs((at % OLD) - (mid % OLD)) + Math.abs(Math.floor(at / OLD) - Math.floor(mid / OLD));
    const spots = s.tile
      .map((_, at) => at)
      .filter((at) => at % OLD < OLD - 1 && at < OLD * (OLD - 1))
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
      // Its top, bottom, left and right, as that version numbered them.
      const corner = Math.floor(at / OLD) * (OLD + 1) + (at % OLD);
      for (const id of [2 * corner, 2 * (corner + OLD + 1), 2 * corner + 1, 2 * (corner + 1) + 1]) lines.add(id);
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

/** Up to version 6 the farm was all there was. Now it is the middle of a bigger valley. */
function fromSixth(old: unknown): unknown {
  try {
    const { tall, ...s } = structuredClone(old) as Snapshot & { tall?: number };
    const inset = (WIDE - OLD) / 2;
    const moved = (at: number): number => (Math.floor(at / OLD) + inset) * WIDE + (at % OLD) + inset;
    const spread = (list: number[], empty: number): number[] => {
      const out = Array<number>(WIDE * TALL).fill(empty);
      list.forEach((v, at) => {
        out[moved(at)] = v;
      });
      return out;
    };
    for (const map of ['crop', 'age', 'dry', 'can', 'memory', 'under', 'holds'] as const) s[map] = spread(s[map], 0);
    s.tile = spread(s.tile, T.wild);
    s.hedges = s.hedges.map((id) => {
      const corner = Math.floor(id / 2);
      return edge((corner % (OLD + 1)) + inset, Math.floor(corner / (OLD + 1)) + inset, id % 2 === 1);
    });
    s.houseAt = moved(s.houseAt);
    for (const p of s.places) p.at = moved(p.at);
    for (const h of s.hands) {
      h.x += inset;
      h.y += inset;
    }
    s.owned = Array.from({ length: PLOTS }, (_, plot) => Number(HOME.some((home) => home === plot)));
    return s;
  } catch {
    return { broken: true };
  }
}

/** Version 7 had no drones, and no land for sale. */
function fromSeventh(old: unknown): unknown {
  try {
    const s = structuredClone(old) as Snapshot;
    s.level = UPGRADES.map((_, i) => s.level[i] ?? 0);
    s.drones = DUTIES.map(() => 0);
    s.plans = s.owned.map(() => 0);
    s.seedStore = 0;
    if (s.phase >= 3) s.lesson = Math.max(s.lesson, VALLEY_LESSON);
    return s;
  } catch {
    return { broken: true };
  }
}

/** Version 8 stopped when the tower was built. The world begins there. */
function fromEighth(old: unknown): unknown {
  const s = old as Snapshot;
  return { ...s, world: s.phase >= 4 ? new World().snapshot() : null };
}

/** Version 9 had no blight, and stopped when the world was farmed. What that much land has already escaped is let off. */
function fromNinth(old: unknown): unknown {
  const s = old as Snapshot;
  if (!s.world) return s;
  const count = s.world.farmed.reduce((n, on) => n + on, 0);
  const none = (): number[] => s.world!.uses.map(() => 0);
  const world = {
    ...s.world,
    ...{ blight: none(), burnt: none(), safe: none(), burning: [] },
    outbreaks: OUTBREAKS.filter((n) => count >= n).length,
    raises: UNION.filter((n) => count >= n).length,
  };
  return { ...s, world, phase: count === LAND_SQUARES ? 5 : 4 };
}

/** Version 10 had nothing after the false ending. */
const fromTenth = (old: unknown): unknown => ({ ...(old as Snapshot), space: null });

/** Each brings a farm one version on, from the first. */
const STEPS: readonly ((old: unknown) => unknown)[] = [
  fromFirst,
  fromSecond,
  fromThird,
  fromFourth,
  fromFifth,
  fromSixth,
  fromSeventh,
  fromEighth,
  fromNinth,
  fromTenth,
];
