import { Mulberry32, StateHash } from '@sodthis/sim-core';
import {
  BUILD,
  type Build,
  CHANCE,
  CROP,
  CROPS,
  type Crop,
  GENTLE_DAYS,
  GRAN_MONEY,
  GRAN_SEEDS,
  HOURS,
  HOUSES,
  type HouseStats,
  LAND,
  SKY,
  PER_IDEA,
  PRICE_HIGH,
  PRICE_LOW,
  REACH,
  RECOVER,
  SHELTER,
  SILO,
  SILO_MORE,
  START_MONEY,
  START_SEEDS,
  STORM_EACH,
  HOME,
  PLOT,
  PLOTS,
  T,
  TALL,
  UPGRADE,
  UPGRADES,
  type Upgrade,
  WAGE,
  WATER,
  WEATHERS,
  type Weather,
  WIDE,
  YARD,
} from './data';
import { besideEdge, EDGES, edgesRound } from './edges';
import { LESSONS, type Lesson, VALLEY_LESSON } from './lessons';
import {
  ANIMAL,
  ANIMALS,
  type Animal,
  GOOD,
  GOODS,
  type Good,
  goodAt,
  OFFERS,
  ORDER_PAYS,
  type Order,
  type Place,
  RECIPES,
  isPlace,
  SPAN,
} from './yard';
import {
  DEPOT_SILOS,
  DRONE_IDEAS,
  DRONE_JOBS,
  DRONE_KEEP,
  DRONE_MORE,
  DRONE_PRICE,
  DRONE_SEEDS,
  DRONES_MOST,
  DUTIES,
  type Duty,
  isCrop,
  LAND_PRICES,
  LIE,
  NATURE,
  type Nature,
  type Plan,
  PLANS,
  SEED_DAYS,
} from './valley';
import { Space, type SpaceAct, type SpaceSnapshot } from './space';
import { World, type WorldAct, type WorldSnapshot } from './world';

/** Everything a player does. The same seed and commands always give the same farm. */
export type Command =
  | { do: 'till' | 'water' | 'harvest' | 'clear'; at: number }
  /** Cuts down the hedges round a tile, and leaves what is in it. */
  | { do: 'prune'; at: number }
  | { do: 'plant'; at: number; crop: Crop }
  /** `at` is tiles, but for hedges it is the lines between them: see edges.ts. */
  | { do: 'build'; build: Build; at: number[] }
  | { do: 'undo' }
  | { do: 'sell'; good: Good }
  | { do: 'hold'; good: Good; on: boolean }
  /** Sets a factory's recipe, as an index into RECIPES, or -1 to let the foreman choose. */
  | { do: 'make'; at: number; recipe: number }
  | { do: 'land'; plot: number }
  /** What drones grow on a plot. */
  | { do: 'plan'; plot: number; plan: Plan }
  /** Buys one, for the fields. */
  | { do: 'drone' }
  /** Moves one to other work. */
  | { do: 'duty'; from: Duty; to: Duty }
  /** Sets a silo aside for one good, or for anything if null. */
  | { do: 'label'; at: number; good: Good | null }
  | { do: 'buy'; at: number; animal: Animal; count: number }
  /** Knocks down a factory or paddock, for half of what it and its animals cost. */
  | { do: 'demolish'; at: number }
  | { do: 'take'; order: number }
  /** Leaves a lesson undone, and unpaid. */
  | { do: 'skip' }
  | { do: 'learn'; what: Upgrade }
  /** Move into the next farmhouse. */
  | { do: 'house' }
  /** One hour of farmhands' work. */
  | { do: 'hour' }
  | { do: 'day' }
  /** Anything on the world map. */
  | ({ do: 'world' } & WorldAct)
  /** Leaves the world for the stars. */
  | { do: 'up' }
  | ({ do: 'space' } & SpaceAct);

/** For drawing and sound only. The sim never reads these. */
export type Happening =
  | { is: 'tilled' | 'watered' | 'cleared'; at: number }
  | { is: 'planted'; at: number; crop: Crop; hand: number }
  | { is: 'harvested'; at: number; crop: Crop; count: number; hand: number }
  | { is: 'built'; at: number[]; build: Build }
  | { is: 'undone' }
  | { is: 'sold'; good: Good; count: number; money: number }
  | { is: 'made'; at: number; good: Good }
  | { is: 'bought'; at: number; animal: Animal }
  | { is: 'fed'; at: number; animal: Animal; good: Good; count: number; hungry: number }
  | { is: 'filled'; good: Good; count: number; money: number }
  | { is: 'late'; good: Good }
  | { is: 'learnt'; what: Upgrade }
  | { is: 'dawn'; weather: Weather }
  | { is: 'storm' | 'frost'; lost: number; saved: number }
  | { is: 'gran' }
  | { is: 'lesson'; job: string; money: number }
  | { is: 'land'; plot: number }
  | { is: 'drone' }
  | { is: 'moved'; at: number; house: number };

/** What the drones did in a day. Only for showing: it is not saved, and the rules never read it. */
export interface Report {
  /** Jobs done, and jobs they had no time for. */
  did: number;
  left: number;
  /** Dollars of seed sown, and how much of that had to be bought. */
  seed: number;
  bought: number;
  /** Crops left standing for want of room. */
  full: number;
}
const blank = (): Report => ({ did: 0, left: 0, seed: 0, bought: 0, full: 0 });

interface Ahead {
  weather: Weather;
  /** How far each price is pushed. */
  push: number[];
}

/** What is saved. Plain JSON. */
export interface Snapshot {
  owned: number[];
  tile: number[];
  crop: number[];
  age: number[];
  dry: number[];
  can: number[];
  memory: number[];
  under: number[];
  holds: number[];
  /** The lines that have a hedge. */
  hedges: number[];
  day: number;
  hour: number;
  jobs: number;
  money: number;
  ideas: number;
  crumbs: number;
  seeds: number;
  phase: number;
  house: number;
  houseAt: number;
  weather: Weather;
  stock: number[];
  hold: boolean[];
  price: number[];
  ahead: Ahead[];
  level: number[];
  hands: { x: number; y: number }[];
  earned: number;
  rescued: number;
  lesson: number;
  lessonDone: number;
  places: Place[];
  orders: Order[];
  filled: number;
  drones: number[];
  plans: number[];
  seedStore: number;
  /** Null until the fourth phase. */
  world: WorldSnapshot | null;
  space: SpaceSnapshot | null;
  rng: number;
}

/** How far ahead weather and prices are decided. The almanac shows some of it. */
const AHEAD = 3;
const SIDES = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
] as const;

const LEVEL_AT = Object.fromEntries(UPGRADES.map((u, i) => [u, i])) as Record<Upgrade, number>;

/** In place of a farmhand's number. Drones do too much to announce it all. */
const DRONE = -2;

export class Farm {
  readonly tall = TALL;
  /** 1 for each plot that is yours, left to right and top to bottom. */
  readonly owned = new Uint8Array(PLOTS);
  readonly tile = new Uint8Array(WIDE * TALL);
  /** Which crop, as an index into CROPS. */
  readonly crop = new Uint8Array(WIDE * TALL);
  /** Days grown. */
  readonly age = new Uint8Array(WIDE * TALL);
  /** 1 if it has gone a day without water. */
  readonly dry = new Uint8Array(WIDE * TALL);
  /** 1 if watered by hand today. */
  readonly can = new Uint8Array(WIDE * TALL);
  /** 1 more than the crop last sown here, for farmhands to sow again. */
  readonly memory = new Uint8Array(WIDE * TALL);
  /** 1 where a pipe runs under a road. */
  readonly under = new Uint8Array(WIDE * TALL);
  /** What a silo is set aside for: 0 for anything, or 1 more than the good's number. */
  readonly holds = new Uint8Array(WIDE * TALL);
  /** 1 for each line between tiles that has a hedge. */
  readonly hedges = new Uint8Array(EDGES);

  day = 1;
  hour = 0;
  jobs = 0;
  money = START_MONEY;
  ideas = 0;
  /** Dollars of sales not yet turned into an idea. */
  crumbs = 0;
  seeds = START_SEEDS;
  phase = 1;
  /** Which farmhouse, as an index into HOUSES, and its top left tile. It covers two by two. */
  house = 0;
  houseAt = 0;
  weather: Weather = 'clear';
  /** How many of each of GOODS, whether to keep them overnight, and how high the price is. */
  stock: number[] = GOODS.map(() => 0);
  hold: boolean[] = GOODS.map(() => false);
  price: number[] = GOODS.map(() => 1);
  ahead: Ahead[] = [];
  level: number[] = UPGRADES.map(() => 0);
  hands: { x: number; y: number }[] = [];
  earned = 0;
  rescued = 0;
  /** Which of LESSONS is next, and how much of it has been done. */
  lesson = 0;
  lessonDone = 0;
  places: Place[] = [];
  orders: Order[] = [];
  /** Orders filled so far. */
  filled = 0;

  /** How many drones on each of DUTIES. */
  drones: number[] = DUTIES.map(() => 0);
  /** What drones grow on each plot, as an index into PLANS. */
  plans: number[] = LIE.map(() => 0);
  /** Dollars of seed the drones have put by. */
  seedStore = 0;

  /** Today so far, and yesterday. */
  today = blank();
  yesterday: Report | null = null;
  /** From the fourth phase on. */
  world: World | null = null;
  /** The stars, once the world has been left. */
  space: Space | null = null;
  happened: Happening[] = [];
  /** Goes up whenever a tile looks different, so that drawings can be kept until then. */
  version = 0;
  private readonly rng: Mulberry32;
  /** The last thing built, and any lesson it finished, for undo. */
  private last: {
    at: number[];
    edges: number[];
    build: Build;
    price: number;
    lesson: number;
    next: number;
    paid: number;
  } | null = null;
  private reachMap: Uint8Array | null = null;
  private wetMap: Uint8Array | null = null;
  private pipeMap: Uint8Array | null = null;
  private lee: Uint8Array | null = null;

  constructor(seed: number) {
    this.rng = new Mulberry32(seed);
    this.tile.fill(T.wild);
    for (const plot of HOME) this.open(plot);
    const mid = this.cell(WIDE >> 1, TALL >> 1);
    for (let i = -2; i <= 2; i++) this.tile[mid + i] = T.road;
    this.tile[mid - WIDE - 2] = T.silo;
    this.houseAt = mid - 2 * WIDE + 1;
    for (const at of this.homeTiles) this.tile[at] = T.house;
    while (this.ahead.length < AHEAD) this.lookAhead();
  }

  /** Makes a plot part of the farm. */
  private open(plot: number): void {
    this.owned[plot] = 1;
    for (const at of plotTiles(plot)) this.tile[at] = T.grass;
  }
  natureAt(at: number): Nature {
    return LIE[plotOf(at)];
  }
  get plotCount(): number {
    return this.owned.reduce((n, on) => n + on, 0);
  }
  get droneCount(): number {
    return this.drones.reduce((n, d) => n + d, 0);
  }
  get dronePrice(): number {
    return DRONE_PRICE + DRONE_MORE * this.droneCount;
  }
  /** Jobs a day for all the drones in the fields. */
  get droneJobs(): number {
    return (this.drones[0] * DRONE_JOBS * (2 + this.has('rotors'))) / 2;
  }
  landPrice(plot: number): number {
    const next = LAND_PRICES[Math.min(this.plotCount - HOME.length, LAND_PRICES.length - 1)];
    return Math.round((next * NATURE[LIE[plot]].dearer) / 100) * 100;
  }
  owns(x: number, y: number): boolean {
    return x >= 0 && x < WIDE && y >= 0 && y < TALL && this.owned[plotOf(this.cell(x, y))] === 1;
  }
  /** The smallest box round everything owned. The far edges are not included. */
  get bounds(): { x0: number; y0: number; x1: number; y1: number } {
    const b = { x0: WIDE, y0: TALL, x1: 0, y1: 0 };
    this.owned.forEach((on, plot) => {
      if (!on) return;
      const [x, y] = plotCorner(plot);
      b.x0 = Math.min(b.x0, x);
      b.y0 = Math.min(b.y0, y);
      b.x1 = Math.max(b.x1, x + PLOT);
      b.y1 = Math.max(b.y1, y + PLOT);
    });
    return b;
  }

  cell(x: number, y: number): number {
    return y * WIDE + x;
  }
  get size(): number {
    return WIDE * this.tall;
  }
  has(what: Upgrade): number {
    return this.level[LEVEL_AT[what]];
  }
  knows(crop: Crop): boolean {
    return crop === 'wheat' || this.has(crop) > 0;
  }
  get home(): HouseStats {
    return HOUSES[this.house];
  }
  get homeTiles(): number[] {
    return [0, 1, WIDE, WIDE + 1].map((d) => this.houseAt + d);
  }
  get jobsADay(): number {
    return this.home.jobs;
  }
  get jobsLeft(): number {
    return Math.max(0, this.jobsADay - this.jobs);
  }
  daysFor(crop: Crop): number {
    return Math.max(1, CROP[crop].days - this.has('compost'));
  }
  cropAt(at: number): Crop | null {
    return this.tile[at] === T.crop ? CROPS[this.crop[at]] : null;
  }
  ripe(at: number): boolean {
    const crop = this.cropAt(at);
    return crop !== null && this.age[at] >= this.daysFor(crop);
  }
  /** What picking this now would give. */
  gives(at: number): number {
    const crop = this.cropAt(at);
    if (!crop) return 0;
    const more = this.has('soil') + (this.natureAt(at) === 'rich' ? 1 : 0);
    return (this.dry[at] ? CROP[crop].gives : CROP[crop].wetGives) + more;
  }
  priceOf(good: Good): number {
    return Math.max(1, Math.round(GOOD[good].price * this.home.fame * this.price[goodAt(good)]));
  }
  /** What a price would be some days from now, if nothing were sold until then. */
  priceIn(good: Good, days: number): number {
    const i = goodAt(good);
    let p = this.price[i];
    for (let d = 0; d < days; d++) p = drift(p, this.ahead[d].push[i]);
    return Math.max(1, Math.round(GOOD[good].price * this.home.fame * p));
  }
  /** Dollars for selling this many now. A big sale brings its own price down as it goes. */
  worth(good: Good, count: number): number {
    const { price } = GOOD[good];
    const glut = this.glutOf(good);
    const p = this.price[goodAt(good)];
    const after = Math.max(PRICE_LOW, p - count * glut);
    return Math.max(count, Math.round(count * price * this.home.fame * ((p + after) / 2)));
  }

  /** How far selling one pushes its price down. */
  private glutOf(good: Good): number {
    return GOOD[good].glut * [1, 0.8, 0.64, 0.5][this.has('export')];
  }
  get stored(): number {
    let n = 0;
    for (const s of this.stock) n += s;
    return n;
  }

  // Factories, paddocks and orders.

  placeAt(at: number): Place | null {
    const x = at % WIDE;
    const y = Math.floor(at / WIDE);
    return (
      this.places.find((p) => {
        const dx = x - (p.at % WIDE);
        const dy = y - Math.floor(p.at / WIDE);
        return dx >= 0 && dy >= 0 && dx < SPAN[p.kind] && dy < SPAN[p.kind];
      }) ?? null
    );
  }
  /** Whether it touches a road. Nothing gets in or out otherwise. */
  joined(p: Place): boolean {
    let on = this.joins.get(p);
    if (on === undefined) {
      on = block(p.at, SPAN[p.kind]).some((at) => this.byRoad(at));
      this.joins.set(p, on);
    }
    return on;
  }
  private joins = new WeakMap<Place, boolean>();
  knowsRecipe(i: number): boolean {
    const { makes, needs } = RECIPES[i];
    const taught = { cake: 'baking', jumper: 'knitting', pizza: 'pizza' } as const;
    if (makes in taught) return this.has(taught[makes as keyof typeof taught]) > 0;
    return needs.every(([g]) => this.gets(g));
  }
  knowsAnimal(a: Animal): boolean {
    return a === 'hens' || this.has(a) > 0;
  }
  /** Whether a crop or animal that gives this is known. */
  private gets(g: Good): boolean {
    if (CROPS.includes(g as Crop)) return this.knows(g as Crop);
    return ANIMALS.some((a) => ANIMAL[a].gives[0] === g && this.knowsAnimal(a));
  }
  /** Batches a day for one factory. */
  get batches(): number {
    return HOURS + 3 * this.has('machines');
  }
  canMake(p: Place): boolean {
    return this.supplied(p) && this.fits(p.makes);
  }
  private supplied(p: Place): boolean {
    return p.makes >= 0 && this.joined(p) && RECIPES[p.makes].needs.every(([g, n]) => this.spare(g) >= n);
  }
  /** How many of a good the orders in hand are waiting for. */
  ordered(good: Good): number {
    const i = goodAt(good);
    return this.orders.reduce((n, o) => n + (o.taken && o.good === i ? o.count : 0), 0);
  }
  /** What the animals will eat of a good tonight. */
  appetite(good: Good): number {
    if (!this.mouths) {
      this.mouths = GOODS.map(() => 0);
      for (const p of this.places) {
        const eats = p.count > 0 && this.joined(p) ? ANIMAL[ANIMALS[p.animal]].eats : null;
        if (eats) this.mouths[goodAt(eats[0])] += eats[1] * p.count;
      }
    }
    return this.mouths[goodAt(good)];
  }
  private mouths: number[] | null = null;
  /** What factories may use: orders and tonight's feed come first. */
  private spare(good: Good): number {
    return Math.max(0, this.stock[goodAt(good)] - this.ordered(good) - this.appetite(good));
  }
  /** What a factory is going without because it is being saved for an order, or for the animals. */
  waitsFor(p: Place): Good | null {
    if (p.makes < 0) return null;
    const short = RECIPES[p.makes].needs.find(([g, n]) => this.spare(g) < n && this.ordered(g) + this.appetite(g) > 0);
    return short ? short[0] : null;
  }
  /** Whether a good is bought and sold here yet. */
  trades(good: Good): boolean {
    const i = goodAt(good);
    return (
      (CROPS.includes(good as Crop) && this.knows(good as Crop)) ||
      this.stock[i] > 0 ||
      this.orders.some((o) => o.taken && o.good === i) ||
      this.places.some(
        (p) =>
          (p.makes >= 0 && RECIPES[p.makes].makes === good) ||
          (p.animal >= 0 && ANIMAL[ANIMALS[p.animal]].gives[0] === good),
      )
    );
  }
  /** How many of each good to keep back tonight, for factories, animals and orders. */
  needed(): number[] {
    const out = GOODS.map(() => 0);
    for (const p of this.places) {
      if (!this.joined(p)) continue;
      if (p.makes >= 0) for (const [g, n] of RECIPES[p.makes].needs) out[goodAt(g)] += n * this.batches;
      const eats = p.animal >= 0 ? ANIMAL[ANIMALS[p.animal]].eats : null;
      if (eats) out[goodAt(eats[0])] += eats[1] * p.count;
    }
    for (const o of this.orders) if (o.taken) out[o.good] += o.count;
    return out;
  }

  get siloSize(): number {
    return SILO + SILO_MORE * this.has('silos');
  }
  get room(): number {
    return this.silos().reduce((a, b) => a + b, 0) * this.siloSize;
  }
  /** Silos in use, by what they are set aside for. The first are for anything. */
  private silos(): number[] {
    if (!this.siloMap) {
      this.siloMap = [0, ...GOODS.map(() => 0)];
      for (let i = 0; i < this.size; i++) if (this.tile[i] === T.silo && this.byRoad(i)) this.siloMap[this.holds[i]]++;
      for (const p of this.places) if (p.kind === 'depot' && this.joined(p)) this.siloMap[0] += DEPOT_SILOS;
    }
    return this.siloMap;
  }
  private siloMap: number[] | null = null;
  /** Room set aside for one good. */
  roomOwn(good: Good): number {
    return this.silos()[goodAt(good) + 1] * this.siloSize;
  }
  /** Room for anything. */
  get roomShared(): number {
    return this.silos()[0] * this.siloSize;
  }
  /** How much is in the shared silos: whatever does not fit in a good's own. */
  get spilled(): number {
    const silos = this.silos();
    const { siloSize } = this;
    let n = 0;
    for (let i = 0; i < GOODS.length; i++) n += Math.max(0, this.stock[i] - silos[i + 1] * siloSize);
    return n;
  }
  /** How many more of a good would fit. */
  roomFor(good: Good): number {
    return Math.max(0, this.roomOwn(good) - this.stock[goodAt(good)]) + Math.max(0, this.roomShared - this.spilled);
  }
  /** Whether there is somewhere to put what a recipe makes, once what goes in has gone. */
  private fits(recipe: number): boolean {
    const { makes, needs } = RECIPES[recipe];
    const before = this.spilled;
    for (const [g, n] of needs) this.stock[goodAt(g)] -= n;
    this.stock[goodAt(makes)]++;
    const after = this.spilled;
    this.stock[goodAt(makes)]--;
    for (const [g, n] of needs) this.stock[goodAt(g)] += n;
    return after <= Math.max(before, this.roomShared);
  }
  /** Whether a factory has all it needs but nowhere to put what it makes. */
  jammed(p: Place): boolean {
    return this.supplied(p) && !this.fits(p.makes);
  }
  /** What is kept back every night: what is needed, or a good's own silos full if that is more. */
  kept(): number[] {
    return this.needed().map((n, i) => Math.max(n, this.roomOwn(GOODS[i])));
  }

  byRoad(at: number): boolean {
    const x = at % WIDE;
    const y = (at - x) / WIDE;
    return SIDES.some(([dx, dy]) => this.is(x + dx, y + dy, T.road));
  }
  private is(x: number, y: number, t: number): boolean {
    return x >= 0 && x < WIDE && y >= 0 && y < this.tall && this.tile[this.cell(x, y)] === t;
  }

  get reachRadius(): number {
    return REACH + this.has('boots');
  }
  /** 1 wherever a road is near enough to work. */
  reach(): Uint8Array {
    if (!this.reachMap) {
      const from = new Uint8Array(this.size);
      for (let i = 0; i < from.length; i++) if (this.tile[i] === T.road) from[i] = 1;
      this.reachMap = spread(from, this.tall, this.reachRadius);
    }
    return this.reachMap;
  }
  /** 1 for wells, and pipes that join up with one. */
  flowing(): Uint8Array {
    if (!this.pipeMap) {
      const on = new Uint8Array(this.size);
      const queue: number[] = [];
      for (let i = 0; i < on.length; i++)
        if (this.tile[i] === T.well) {
          on[i] = 1;
          queue.push(i);
        }
      for (let q = 0; q < queue.length; q++) {
        const x = queue[q] % WIDE;
        const y = (queue[q] - x) / WIDE;
        for (const [dx, dy] of SIDES) {
          const next = this.cell(x + dx, y + dy);
          const pipe = this.is(x + dx, y + dy, T.pipe) || (this.is(x + dx, y + dy, T.road) && this.under[next] === 1);
          if (!pipe || on[next]) continue;
          on[next] = 1;
          queue.push(next);
        }
      }
      this.pipeMap = on;
    }
    return this.pipeMap;
  }
  get waterRadius(): number {
    return WATER + 2 * this.has('spray');
  }
  /** 1 wherever wells and pipes reach, and beside the river. */
  piped(): Uint8Array {
    if (!this.wetMap) {
      this.wetMap = spread(this.flowing(), this.tall, this.waterRadius);
      for (let i = 0; i < this.size; i++)
        if (this.tile[i] !== T.wild && this.natureAt(i) === 'river') this.wetMap[i] = 1;
    }
    return this.wetMap;
  }

  /** 1 wherever a hedge keeps off storms and frost. */
  sheltered(): Uint8Array {
    if (!this.lee) {
      this.lee = this.shelterWith([]);
      for (let i = 0; i < this.size; i++) if (this.natureAt(i) === 'calm') this.lee[i] = 1;
    }
    return this.lee;
  }
  /** What would be sheltered with these lines hedged as well. */
  shelterWith(more: readonly number[]): Uint8Array {
    const from = new Uint8Array(this.size);
    const mark = (id: number): void => {
      for (const at of besideEdge(id, this.tall)) from[at] = 1;
    };
    for (let id = 0; id < EDGES; id++) if (this.hedges[id]) mark(id);
    more.forEach(mark);
    return spread(from, this.tall, SHELTER - 1);
  }
  /** Whether a hedge could grow here: on the farm, not there already, and not through the middle of a building. */
  canHedge(id: number): boolean {
    if (!Number.isInteger(id) || id < 0 || id >= EDGES || this.hedges[id]) return false;
    const beside = besideEdge(id, this.tall);
    if (beside.every((at) => this.tile[at] === T.wild)) return false;
    if (beside.length < 2) return true;
    const [a, b] = beside;
    if (this.tile[a] === T.house && this.tile[b] === T.house) return false;
    const place = this.placeAt(a);
    return !place || place !== this.placeAt(b);
  }
  /** Hedges on the four sides of a tile. */
  hedgesOf(at: number): number[] {
    return edgesRound(at, at).filter((id) => this.hedges[id]);
  }

  priceNext(what: Upgrade): number | null {
    if (UPGRADE[what].yard && this.phase < 2) return null;
    if (UPGRADE[what].valley && this.phase < 3) return null;
    return UPGRADE[what].prices[this.has(what)] ?? null;
  }

  /** Why a command would do nothing, in words for the player, or null if it would work. */
  refusal(c: Command): string | null {
    switch (c.do) {
      case 'till':
      case 'plant':
      case 'water':
      case 'harvest': {
        if (!this.inside(c.at)) return 'That is not your land.';
        const t = this.tile[c.at];
        if (c.do === 'till' && t !== T.grass) return 'Only grass can be tilled.';
        if (c.do === 'plant' && t !== T.soil) return 'Seeds need tilled soil.';
        if (c.do === 'water' && t !== T.crop) return 'Nothing is growing there.';
        if (c.do === 'water' && this.ripe(c.at)) return 'That is ready to pick.';
        if (c.do === 'water' && this.can[c.at]) return 'Already watered today.';
        if (c.do === 'harvest' && !this.ripe(c.at)) return 'Not ready yet.';
        if (!this.reach()[c.at]) return 'Too far from a road.';
        if (this.jobsLeft === 0) return 'Too dark to work.';
        if (c.do === 'plant') {
          if (!this.knows(c.crop)) return 'You do not know how to grow that.';
          if (!this.affordsSeed(c.crop)) return `Seeds cost $${CROP[c.crop].seed}.`;
        }
        if (c.do === 'harvest') {
          const picked = CROPS[this.crop[c.at]];
          if (this.gives(c.at) > this.roomFor(picked))
            return this.stored < this.room
              ? `No room for ${CROP[picked].name.toLowerCase()}. Other silos are set aside.`
              : 'The silos are full.';
        }
        return null;
      }
      case 'clear': {
        if (!this.inside(c.at)) return 'That is not your land.';
        if (this.tile[c.at] === T.house) return 'You live there.';
        if (this.placeAt(c.at)) return 'Tap it to knock it down.';
        return this.tile[c.at] === T.grass && this.hedgesOf(c.at).length === 0 ? 'Nothing to clear.' : null;
      }
      case 'prune':
        return this.inside(c.at) && this.hedgesOf(c.at).length > 0 ? null : 'There is no hedge.';
      case 'build': {
        if (c.build === 'hedge') {
          if (c.at.length === 0 || new Set(c.at).size !== c.at.length) return 'Nowhere to grow.';
          if (!c.at.every((id) => this.canHedge(id))) return 'Something is in the way.';
          return this.money < c.at.length * BUILD.hedge.price ? 'Not enough money.' : null;
        }
        const big = isPlace(c.build);
        if (big && this.phase < (c.build === 'depot' ? 3 : 2)) return 'There is no room for that yet.';
        if (big && c.at.length !== 1) return 'One at a time.';
        const all = this.covers(c.build, c.at);
        const free = all.filter((i) => this.canBuildOn(i, c.build));
        if (free.length === 0 || new Set(all).size !== all.length) return 'Needs empty land.';
        if (free.length < all.length) return 'Something is in the way.';
        if (big && this.cutsHedge(c.at[0], SPAN[c.build as keyof typeof SPAN])) return 'A hedge is in the way.';
        if (this.money < c.at.length * BUILD[c.build].price) return 'Not enough money.';
        return null;
      }
      case 'undo':
        if (!this.last) return 'Nothing to undo.';
        return this.money + this.last.price < this.last.paid ? 'Too late: the money is spent.' : null;
      case 'sell':
        return this.stock[goodAt(c.good)] > 0 ? null : 'Nothing to sell.';
      case 'hold':
        return null;
      case 'label':
        if (!this.inside(c.at) || this.tile[c.at] !== T.silo) return 'That is not a silo.';
        return c.good === null || this.trades(c.good) ? null : 'You do not have any of those yet.';
      case 'make': {
        if (this.placeAt(c.at)?.kind !== 'factory') return 'That is not a factory.';
        if (c.recipe === -1) return this.has('foreman') ? null : 'You need a foreman for that.';
        return RECIPES[c.recipe] && this.knowsRecipe(c.recipe) ? null : 'You do not know how to make that.';
      }
      case 'buy': {
        const p = this.placeAt(c.at);
        if (p?.kind !== 'paddock') return 'They need a paddock.';
        if (!this.knowsAnimal(c.animal)) return 'You do not know how to keep those.';
        if (p.count > 0 && ANIMALS[p.animal] !== c.animal) return 'One kind of animal to a paddock.';
        if (!Number.isInteger(c.count) || c.count < 1 || p.count + c.count > ANIMAL[c.animal].fits) return 'No room.';
        return this.money < ANIMAL[c.animal].price * c.count ? 'Not enough money.' : null;
      }
      case 'skip':
        return this.lessonNow ? null : 'There is nothing to skip.';
      case 'demolish':
        return this.placeAt(c.at) ? null : 'Nothing to knock down.';
      case 'take': {
        const o = this.orders[c.order];
        if (!o || o.taken) return 'That order has gone.';
        const busy = this.orders.filter((x) => x.taken).length;
        return busy >= this.home.orders ? 'You have enough orders to be getting on with.' : null;
      }
      case 'learn': {
        const price = this.priceNext(c.what);
        if (price === null) return 'You know all of that.';
        if (c.what === 'hand' && this.hands.length >= this.home.beds) return 'Needs a bigger house.';
        return this.ideas < price ? `Needs ${price} ideas.` : null;
      }
      case 'house': {
        const next = HOUSES[this.house + 1];
        if (!next) return 'There is nothing bigger.';
        if (this.house + 1 === SKY && this.plotCount < PLOTS) return 'You must own the whole valley first.';
        return this.money < next.price ? `Needs $${next.price.toLocaleString('en-GB')}.` : null;
      }
      case 'land': {
        if (this.phase < 3) return 'You have enough land for now.';
        if (!LIE[c.plot]) return 'That is not for sale.';
        if (this.owned[c.plot]) return 'That is yours already.';
        const [x, y] = plotCorner(c.plot);
        const beside = [
          [x - 1, y],
          [x + PLOT, y],
          [x, y - 1],
          [x, y + PLOT],
        ].some(([a, b]) => this.owns(a, b));
        if (!beside) return 'It must touch land you own.';
        const price = this.landPrice(c.plot);
        return this.money < price ? `Needs $${price.toLocaleString('en-GB')}.` : null;
      }
      case 'plan':
        if (this.phase < 3 || this.droneCount === 0) return 'You need a drone first.';
        if (!this.owned[c.plot]) return 'That is not your land.';
        if (!PLANS.includes(c.plan)) return 'Drones cannot grow that.';
        if (isCrop(c.plan) && !this.knows(c.plan)) return `You have not learnt to grow ${c.plan}.`;
        return c.plan === 'best' && !this.has('broker') ? 'You need a broker for that.' : null;
      case 'drone':
        if (this.phase < 3) return 'Nobody sells those round here.';
        if (this.droneCount >= DRONES_MOST) return 'That is as many as the sky will hold.';
        return this.money < this.dronePrice ? `Needs $${this.dronePrice.toLocaleString('en-GB')}.` : null;
      case 'duty':
        if (c.from === c.to || !DUTIES.includes(c.from) || !DUTIES.includes(c.to))
          return 'They are doing that already.';
        return this.drones[DUTIES.indexOf(c.from)] > 0 ? null : 'There are none to move.';
      case 'up':
        return this.phase === 5 ? null : 'There is still land down here.';
      case 'space':
        return this.space ? this.space.refusal(c) : 'There is still land down here.';
      case 'world':
        return this.world ? this.world.refusal(c) : 'There is a farm to run first.';
      case 'hour':
        return this.hour < HOURS ? null : 'The day is over.';
      case 'day':
        return null;
    }
  }

  /** Every tile a building would cover. Empty if it hangs over the edge. */
  covers(build: Build, at: readonly number[]): number[] {
    if (!isPlace(build)) return [...at];
    const n = SPAN[build];
    return at.flatMap((i) => (i % WIDE > WIDE - n || i + (n - 1) * WIDE >= this.size ? [] : block(i, n)));
  }
  /** Empty land will take anything. Roads and pipes will also go one over the other. */
  canBuildOn(at: number, build?: Build): boolean {
    if (!this.inside(at)) return false;
    const t = this.tile[at];
    if (build === 'pipe' && t === T.road) return this.under[at] === 0;
    return t === T.grass || t === T.soil || (build === 'road' && t === T.pipe);
  }
  /** Whether a hedge runs through the middle of a square this big. */
  private cutsHedge(at: number, n: number): boolean {
    const tiles = new Set(block(at, n));
    return [...tiles].some((i) => this.hedgesOf(i).some((id) => besideEdge(id, this.tall).every((b) => tiles.has(b))));
  }
  get canUndo(): boolean {
    return this.last !== null;
  }
  private inside(at: number): boolean {
    return Number.isInteger(at) && at >= 0 && at < this.size && this.tile[at] !== T.wild;
  }
  private affordsSeed(crop: Crop): boolean {
    return (crop === 'wheat' && this.seeds > 0) || this.money >= CROP[crop].seed;
  }

  get lessonNow(): Lesson | null {
    return LESSONS[this.lesson] ?? null;
  }
  /** How far the lesson has got, up to its goal. */
  get lessonCount(): number {
    const l = this.lessonNow;
    if (!l) return 0;
    if ('done' in l.count) return Math.min(l.goal, this.lessonDone);
    const all = (test: (i: number) => boolean): number => {
      let n = 0;
      for (let i = 0; i < this.size; i++) if (test(i)) n++;
      return n;
    };
    const counts = {
      corn: () => this.has('corn'),
      house: () => this.house,
      hands: () => this.hands.length,
      silos: () => all((i) => this.tile[i] === T.silo && this.byRoad(i)),
      wells: () => all((i) => this.tile[i] === T.well),
      pipes: () => all((i) => (this.tile[i] === T.pipe || this.under[i] === 1) && this.flowing()[i] === 1),
      piped: () => all((i) => this.tile[i] === T.crop && this.piped()[i] === 1),
      hedges: () => this.hedges.reduce((n, on) => n + on, 0),
      apples: () => all((i) => this.cropAt(i) === 'apples'),
      factories: () => this.places.filter((p) => p.kind === 'factory' && this.joined(p)).length,
      making: () => this.places.filter((p) => p.makes >= 0 && this.joined(p)).length,
      paddocks: () => this.places.filter((p) => p.kind === 'paddock' && this.joined(p)).length,
      animals: () => this.places.reduce((n, p) => n + p.count, 0),
      drones: () => this.droneCount,
      thinkers: () => this.drones[2],
      plots: () => this.plotCount,
      plans: () => this.plans.filter((plan) => plan > 0).length,
      depots: () => this.places.filter((p) => p.kind === 'depot' && this.joined(p)).length,
      filled: () => this.filled,
      fancy: () => this.places.filter((p) => p.makes >= FANCY).length,
    };
    return Math.min(l.goal, counts[l.count.have]());
  }
  /** Pays for a finished lesson, and moves on past any already done. */
  private study(c: Command): void {
    const l = this.lessonNow;
    if (l && 'done' in l.count && l.count.done === c.do) this.lessonDone++;
    if (this.phase >= 3 && this.lesson < VALLEY_LESSON) {
      this.lesson = VALLEY_LESSON;
      this.lessonDone = 0;
    }
    for (let now = this.lessonNow; now && this.lessonCount >= now.goal; now = this.lessonNow) {
      this.lesson++;
      this.lessonDone = 0;
      this.money += now.pays;
      if (c.do === 'build' && this.last) {
        this.last.next = this.lesson;
        this.last.paid += now.pays;
      }
      this.happened.push({ is: 'lesson', job: now.job, money: now.pays });
    }
  }

  /** Does it, or does nothing and returns false. */
  run(c: Command): boolean {
    if (this.refusal(c) !== null) return false;
    this.act(c);
    if (c.do !== 'undo') this.study(c);
    return true;
  }
  private act(c: Command): void {
    switch (c.do) {
      case 'till':
        this.set(c.at, T.soil);
        this.jobs++;
        this.happened.push({ is: 'tilled', at: c.at });
        break;
      case 'plant':
        this.sow(c.at, c.crop, -1);
        this.jobs++;
        break;
      case 'water':
        this.can[c.at] = 1;
        this.version++;
        this.jobs++;
        this.happened.push({ is: 'watered', at: c.at });
        break;
      case 'harvest':
        this.pick(c.at, -1);
        this.jobs++;
        break;
      case 'clear':
        // The top thing first: a road before the pipe under it, and hedges once the tile is bare.
        if (this.tile[c.at] === T.grass) this.prune(c.at);
        else this.set(c.at, this.tile[c.at] === T.road && this.under[c.at] ? T.pipe : T.grass);
        this.memory[c.at] = 0;
        this.last = null;
        this.happened.push({ is: 'cleared', at: c.at });
        break;
      case 'prune':
        this.prune(c.at);
        this.last = null;
        this.happened.push({ is: 'cleared', at: c.at });
        break;
      case 'build': {
        const price = c.at.length * BUILD[c.build].price;
        this.last = {
          at: [...c.at],
          edges: [],
          build: c.build,
          price,
          lesson: this.lesson,
          next: this.lesson,
          paid: 0,
        };
        this.money -= price;
        if (c.build === 'hedge') {
          this.last.at = [];
          this.last.edges = [...c.at];
          for (const id of c.at) this.hedges[id] = 1;
          this.lee = null;
          this.version++;
          this.happened.push({ is: 'built', at: c.at.flatMap((id) => besideEdge(id, this.tall)), build: c.build });
          break;
        }
        const all = this.covers(c.build, c.at);
        this.last.at = all;
        this.soils = all.map((i) => [this.tile[i], this.memory[i], this.under[i]]);
        this.building = true;
        for (const i of all) {
          const t = this.tile[i];
          const both = (c.build === 'road' && t === T.pipe) || (c.build === 'pipe' && t === T.road);
          this.set(i, both ? T.road : T[c.build]);
          this.under[i] = Number(both);
        }
        this.building = false;
        if (isPlace(c.build))
          this.places.push({ kind: c.build, at: c.at[0], makes: -1, auto: false, animal: -1, count: 0 });
        this.happened.push({ is: 'built', at: [...c.at], build: c.build });
        break;
      }
      case 'undo': {
        const { last } = this;
        if (!last) break;
        if (isPlace(last.build)) this.places.pop();
        last.at.forEach((i, n) => {
          this.set(i, this.soils[n][0]);
          this.memory[i] = this.soils[n][1];
          this.under[i] = this.soils[n][2];
        });
        for (const id of last.edges) this.hedges[id] = 0;
        this.lee = null;
        this.money += last.price;
        if (last.next > last.lesson && this.lesson === last.next) {
          this.lesson = last.lesson;
          this.lessonDone = 0;
          this.money -= last.paid;
        }
        this.last = null;
        this.happened.push({ is: 'undone' });
        break;
      }
      case 'sell':
        this.sell(goodAt(c.good), this.stock[goodAt(c.good)]);
        break;
      case 'hold':
        this.hold[goodAt(c.good)] = c.on;
        break;
      case 'label':
        this.holds[c.at] = c.good === null ? 0 : goodAt(c.good) + 1;
        this.siloMap = null;
        this.last = null;
        this.version++;
        break;
      case 'make': {
        const p = this.placeAt(c.at)!;
        p.auto = c.recipe === -1;
        if (p.auto) this.choose(p);
        else p.makes = c.recipe;
        this.last = null;
        this.version++;
        break;
      }
      case 'buy': {
        const p = this.placeAt(c.at)!;
        p.animal = ANIMALS.indexOf(c.animal);
        p.count += c.count;
        this.mouths = null;
        this.money -= ANIMAL[c.animal].price * c.count;
        this.last = null;
        this.version++;
        this.happened.push({ is: 'bought', at: p.at, animal: c.animal });
        break;
      }
      case 'demolish': {
        const p = this.placeAt(c.at)!;
        const animals = p.animal >= 0 ? ANIMAL[ANIMALS[p.animal]].price * p.count : 0;
        this.money += Math.floor((BUILD[p.kind].price + animals) / 2);
        this.places.splice(this.places.indexOf(p), 1);
        for (const at of block(p.at, SPAN[p.kind])) {
          this.set(at, T.grass);
          this.memory[at] = 0;
        }
        this.last = null;
        this.happened.push({ is: 'cleared', at: p.at });
        break;
      }
      case 'skip':
        this.lesson++;
        this.lessonDone = 0;
        this.last = null;
        break;
      case 'take':
        this.orders[c.order].taken = true;
        this.fill();
        break;
      case 'learn': {
        this.ideas -= this.priceNext(c.what)!;
        this.level[UPGRADES.indexOf(c.what)]++;
        if (c.what === 'hand') this.hands.push({ x: WIDE >> 1, y: TALL >> 1 });
        this.redraw();
        this.happened.push({ is: 'learnt', what: c.what });
        break;
      }
      case 'house':
        this.house++;
        this.money -= this.home.price;
        if (this.house === YARD) this.phase = 2;
        if (this.house === LAND) this.phase = 3;
        if (this.house === SKY) {
          this.phase = 4;
          this.world = new World();
        }
        this.version++;
        this.happened.push({ is: 'moved', at: this.houseAt, house: this.house });
        break;
      case 'land':
        this.money -= this.landPrice(c.plot);
        this.open(c.plot);
        this.last = null;
        this.redraw();
        this.happened.push({ is: 'land', plot: c.plot });
        break;
      case 'plan':
        this.plans[c.plot] = PLANS.indexOf(c.plan);
        this.version++;
        break;
      case 'drone':
        this.money -= this.dronePrice;
        this.drones[0]++;
        this.happened.push({ is: 'drone' });
        break;
      case 'duty':
        this.drones[DUTIES.indexOf(c.from)]--;
        this.drones[DUTIES.indexOf(c.to)]++;
        break;
      case 'up':
        this.phase = 6;
        this.space = new Space();
        break;
      case 'space':
        this.space?.run(c);
        if (this.space?.whole) this.phase = 7;
        break;
      case 'world':
        this.world?.run(c);
        if (this.world?.whole && this.phase < 5) this.phase = 5;
        break;
      case 'hour':
        this.workHour();
        break;
      case 'day':
        this.nextDay();
        break;
    }
  }
  /** What was under the last thing built, for undo. */
  private soils: number[][] = [];

  private prune(at: number): void {
    for (const id of this.hedgesOf(at)) this.hedges[id] = 0;
    this.lee = null;
    this.version++;
  }

  /** Forgets every map worked out from the tiles. */
  private redraw(): void {
    this.version++;
    this.siloMap = null;
    this.reachMap = this.wetMap = this.pipeMap = this.lee = null;
    this.joins = new WeakMap();
    this.mouths = null;
  }
  private building = false;
  private set(at: number, t: number): void {
    this.tile[at] = t;
    this.crop[at] = this.age[at] = this.dry[at] = this.can[at] = this.under[at] = this.holds[at] = 0;
    this.redraw();
    // Undo must put back exactly what was there, so any later change to the same tiles ends it.
    if (this.last?.at.includes(at) && !this.building) this.last = null;
  }

  private sow(at: number, crop: Crop, hand: number): void {
    if (crop === 'wheat' && this.seeds > 0 && hand !== DRONE) this.seeds--;
    else this.money -= CROP[crop].seed;
    this.tile[at] = T.crop;
    this.crop[at] = CROPS.indexOf(crop);
    this.age[at] = this.dry[at] = this.can[at] = 0;
    this.memory[at] = this.crop[at] + 1;
    this.version++;
    if (hand !== DRONE) this.happened.push({ is: 'planted', at, crop, hand });
  }

  private pick(at: number, hand: number): void {
    const i = this.crop[at];
    const crop = CROPS[i];
    const count = this.gives(at);
    this.stock[i] += count;
    const { again } = CROP[crop];
    if (again > 0) {
      this.age[at] = this.daysFor(crop) - Math.min(this.daysFor(crop), Math.max(1, again - this.has('compost')));
      this.dry[at] = 0;
    } else {
      this.tile[at] = T.soil;
      this.crop[at] = this.age[at] = this.dry[at] = this.can[at] = 0;
    }
    this.version++;
    if (hand !== DRONE) this.happened.push({ is: 'harvested', at, crop, count, hand });
  }

  private sell(i: number, count: number): void {
    if (count <= 0) return;
    const good = GOODS[i];
    const money = this.worth(good, count);
    this.stock[i] -= count;
    this.price[i] = Math.max(PRICE_LOW, this.price[i] - count * this.glutOf(good));
    this.earn(money);
    this.happened.push({ is: 'sold', good, count, money });
  }
  private earn(money: number): void {
    this.money += money;
    this.earned += money;
    // By now selling has taught all it can. Only drones have ideas.
    if (this.phase >= 3) return;
    this.crumbs += money;
    const ideas = Math.floor(this.crumbs / PER_IDEA);
    this.crumbs -= ideas * PER_IDEA;
    this.ideas += ideas;
  }

  /** One hour in every factory. Faster machines fit in an extra batch now and then. */
  private workFactories(): void {
    const speed = 4 + this.has('machines');
    const batches = Math.floor((this.hour * speed) / 4) - Math.floor(((this.hour - 1) * speed) / 4);
    for (const p of this.places) {
      if (p.kind !== 'factory') continue;
      for (let n = 0; n < batches && this.canMake(p); n++) {
        const { makes, needs } = RECIPES[p.makes];
        for (const [g, k] of needs) this.stock[goodAt(g)] -= k;
        this.stock[goodAt(makes)]++;
        this.happened.push({ is: 'made', at: p.at, good: makes });
      }
    }
  }
  /** The foreman's choice: whatever adds most, of the things there is enough for. */
  private choose(p: Place): void {
    let best = p.makes;
    let most = 0;
    RECIPES.forEach(({ makes, needs }, i) => {
      if (!this.knowsRecipe(i) || !this.fits(i)) return;
      let batches = this.batches;
      let adds = this.priceOf(makes);
      for (const [g, n] of needs) {
        batches = Math.min(batches, Math.floor(this.spare(g) / n));
        adds -= this.priceOf(g) * n;
      }
      // Others making the same will bring its price down.
      const same = this.places.filter((o) => o !== p && o.makes === i).length;
      const gain = (adds * batches) / (1 + same);
      if (gain <= most) return;
      most = gain;
      best = i;
    });
    p.makes = best;
  }
  /** Animals eat, then give. One that goes hungry gives nothing that day, and is cross about it. */
  private feed(): void {
    for (const p of this.places) {
      if (p.count === 0 || !this.joined(p)) continue;
      const { eats, gives } = ANIMAL[ANIMALS[p.animal]];
      let fed = p.count;
      if (eats) fed = Math.min(fed, Math.floor(this.stock[goodAt(eats[0])] / eats[1]));
      if (eats) this.stock[goodAt(eats[0])] -= fed * eats[1];
      const count = Math.min(fed * gives[1], this.roomFor(gives[0]));
      this.stock[goodAt(gives[0])] += count;
      this.happened.push({
        is: 'fed',
        at: p.at,
        animal: ANIMALS[p.animal],
        good: gives[0],
        count,
        hungry: p.count - fed,
      });
    }
  }

  /** Sends off any order there is enough for. */
  private fill(): void {
    for (const o of [...this.orders]) {
      if (!o.taken || this.stock[o.good] < o.count) continue;
      this.stock[o.good] -= o.count;
      this.earn(o.pays);
      this.filled++;
      this.orders.splice(this.orders.indexOf(o), 1);
      this.happened.push({ is: 'filled', good: GOODS[o.good], count: o.count, money: o.pays });
    }
  }
  /** Old orders lapse, at no cost but the chance. New ones come in every other day or so. */
  private post(): void {
    if (this.phase < 2) return;
    for (const o of [...this.orders]) {
      if (this.day <= o.until) continue;
      if (o.taken) this.happened.push({ is: 'late', good: GOODS[o.good] });
      this.orders.splice(this.orders.indexOf(o), 1);
    }
    if (this.orders.filter((o) => !o.taken).length >= OFFERS || this.fraction() > 0.6) return;
    const could = GOODS.filter((g) => {
      const recipe = RECIPES.findIndex((r) => r.makes === g);
      return recipe >= 0 ? this.knowsRecipe(recipe) : this.gets(g);
    });
    const good = could[this.below(could.length)];
    const { price } = GOOD[good];
    // Bigger farms get bigger orders.
    const size = 500 + Math.floor(Math.min(this.earned, 300_000) / 80);
    const count = Math.max(4, Math.min(80, Math.floor((size * (0.7 + 0.6 * this.fraction())) / price)));
    const pays = Math.round((count * price * this.home.fame * ORDER_PAYS) / 10) * 10;
    this.orders.push({ good: goodAt(good), count, pays, until: this.day + 5 + this.below(4), taken: false });
  }

  /** Each farmhand walks to the nearest thing to pick, or failing that the nearest patch to sow again. */
  private workHour(): void {
    this.hour++;
    for (let n = 0; n <= this.has('tractor'); n++) this.workHands();
    this.workDrones();
    this.workFactories();
    this.fill();
  }
  /** Picks, then sows, then tills, on every plot that has a plan. */
  private workDrones(): void {
    const { today } = this;
    let budget =
      Math.floor((this.droneJobs * this.hour) / HOURS) - Math.floor((this.droneJobs * (this.hour - 1)) / HOURS);
    const plots = [...this.plans.keys()].filter((plot) => this.plans[plot] > 0 && this.owned[plot]);
    if (plots.length === 0) return;
    // What there was no time for is only counted at the end of the day.
    const last = this.hour === HOURS;
    const grown = CROPS.map((c) => this.daysFor(c));
    const wet = this.piped();
    const best = this.plans.some((plan) => PLANS[plan] === 'best') ? [this.bestCrop(false), this.bestCrop(true)] : [];
    const wants = (plot: number, at: number): Crop | null => {
      const plan = PLANS[this.plans[plot]];
      const crop = isCrop(plan) ? plan : best[wet[at]];
      return CROP[crop].thirsty && !wet[at] ? null : crop;
    };
    // Room of their own, and the room that all share, kept up to date by hand because this is asked so often.
    const own = CROPS.map((c, i) => Math.max(0, this.roomOwn(c) - this.stock[i]));
    let shared = Math.max(0, this.roomShared - this.spilled);
    let left = 0;
    for (const plot of plots)
      for (const at of PLOT_TILES[plot]) {
        const i = this.crop[at];
        if (this.tile[at] !== T.crop || this.age[at] < grown[i]) continue;
        const count = this.gives(at);
        if (count > own[i] + shared) {
          if (last) today.full++;
          continue;
        }
        if (budget <= 0) {
          if (!last) return;
          left++;
          continue;
        }
        this.pick(at, DRONE);
        const kept = Math.min(own[i], count);
        own[i] -= kept;
        shared -= count - kept;
        // A tree that is no longer wanted comes out once it is picked.
        if (this.tile[at] === T.crop && wants(plot, at) !== CROPS[i]) this.lose(at);
        budget--;
        today.did++;
      }
    for (const from of [T.soil, T.grass])
      for (const plot of plots)
        for (const at of PLOT_TILES[plot]) {
          if (this.tile[at] !== from) continue;
          const crop = wants(plot, at);
          if (!crop) continue;
          const { seed } = CROP[crop];
          if (budget <= 0) {
            if (!last) return;
            left++;
            continue;
          }
          if (from === T.grass) this.tile[at] = T.soil;
          else {
            const bought = Math.max(0, seed - this.seedStore);
            if (this.money < bought + DRONE_KEEP) continue;
            this.seedStore -= seed - bought;
            // Sowing charges for the seed, so give back what was in store.
            this.money += seed - bought;
            today.seed += seed;
            today.bought += bought;
            this.sow(at, crop, DRONE);
          }
          budget--;
          today.did++;
          this.version++;
        }
    if (last) today.left = left;
  }
  /** Whatever pays most for each day it takes. */
  private bestCrop(wet: boolean): Crop {
    const pays = (c: Crop): number => {
      const { days, gives, wetGives, seed, again, thirsty } = CROP[c];
      if (thirsty && !wet) return -1;
      return ((wet ? wetGives : gives) * this.priceOf(c) - (again > 0 ? 0 : seed)) / (again || days);
    };
    return CROPS.filter((c) => this.knows(c)).reduce((a, b) => (pays(b) > pays(a) ? b : a));
  }
  /** At night: seeds for tomorrow, and ideas. */
  private restDrones(): void {
    const [, seeds, ideas] = this.drones;
    if (seeds > 0)
      this.seedStore = Math.max(
        this.seedStore,
        Math.min(this.seedStore + seeds * DRONE_SEEDS, SEED_DAYS * seeds * DRONE_SEEDS),
      );
    this.ideas += ideas * DRONE_IDEAS;
    this.yesterday = this.droneCount > 0 ? this.today : null;
    this.today = blank();
  }
  /** The agent takes what is as good as filled. */
  private deal(): void {
    if (!this.has('agent')) return;
    this.orders.forEach((o, order) => {
      if (!o.taken && this.stock[o.good] * 2 >= o.count && !this.refusal({ do: 'take', order })) o.taken = true;
    });
  }
  private workHands(): void {
    if (this.hands.length === 0) return;
    const reach = this.reach();
    // Doing a job never makes one somewhere else, so one look at the farm will do for all of them.
    const jobs: number[] = [];
    const gives: number[] = [];
    const most = CROPS.map((c) => this.roomFor(c));
    for (let at = 0; at < this.size; at++) {
      if (!reach[at]) continue;
      const t = this.tile[at];
      if (t !== T.crop && !(t === T.soil && this.memory[at] > 0)) continue;
      if (t === T.crop && !this.ripe(at)) continue;
      const count = this.gives(at);
      // Room only ever shrinks while they work.
      if (t === T.crop && count > most[this.crop[at]]) continue;
      jobs.push(at);
      gives.push(count);
    }
    this.hands.forEach((hand, n) => {
      if (this.money < WAGE) return;
      const room = CROPS.map((c) => this.roomFor(c));
      let best = -1;
      let near = Number.POSITIVE_INFINITY;
      for (let k = 0; k < jobs.length; k++) {
        const at = jobs[k];
        const crop = this.tile[at] === T.crop;
        const x = at % WIDE;
        const y = (at - x) / WIDE;
        const d = Math.abs(x - hand.x) + Math.abs(y - hand.y) + (crop ? 0 : 6);
        // Most are too far away to be worth a closer look.
        if (d >= near) continue;
        if (crop) {
          if (gives[k] > room[this.crop[at]] || !this.ripe(at)) continue;
        } else {
          const again = CROPS[this.memory[at] - 1];
          if (!(again === 'wheat' && this.seeds > 0) && this.money < CROP[again].seed + WAGE) continue;
        }
        near = d;
        best = at;
      }
      if (best < 0) return;
      this.money -= WAGE;
      hand.x = best % WIDE;
      hand.y = (best - hand.x) / WIDE;
      if (this.tile[best] === T.crop) this.pick(best, n);
      else this.sow(best, CROPS[this.memory[best] - 1], n);
    });
  }

  private nextDay(): void {
    while (this.hour < HOURS) this.workHour();
    this.feed();
    this.restDrones();
    this.fill();
    const keep = this.kept();
    for (let i = 0; i < GOODS.length; i++) if (!this.hold[i]) this.sell(i, this.stock[i] - keep[i]);

    const next = this.ahead.shift()!;
    this.lookAhead();
    this.weather = next.weather;
    this.day++;
    this.happened.push({ is: 'dawn', weather: this.weather });
    this.grow();
    if (this.weather === 'storm') this.storm();
    if (this.weather === 'frost') this.frost();
    for (let i = 0; i < GOODS.length; i++) this.price[i] = drift(this.price[i], next.push[i]);

    this.hour = this.jobs = 0;
    this.can.fill(0);
    this.last = null;
    this.version++;
    for (const p of this.places) if (p.auto) this.choose(p);
    this.post();
    this.deal();
    this.gran();
  }

  private grow(): void {
    const piped = this.piped();
    const rain = this.weather === 'rain' || this.weather === 'storm';
    const drought = this.weather === 'drought';
    for (let i = 0; i < this.size; i++) {
      if (this.tile[i] !== T.crop) continue;
      const crop = CROPS[this.crop[i]];
      if (this.age[i] >= this.daysFor(crop)) continue;
      const wet = rain || this.can[i] === 1 || (piped[i] === 1 && (!drought || this.natureAt(i) === 'river'));
      if (!wet) this.dry[i] = 1;
      if (wet || !CROP[crop].thirsty) this.age[i]++;
      // Trees only grow when wet, so a dry day costs them time and not fruit.
      if (CROP[crop].thirsty) this.dry[i] = 0;
    }
  }

  /** Flattens a few patches: more of them on a bigger farm. */
  private storm(): void {
    const lee = this.sheltered();
    let crops = 0;
    for (let i = 0; i < this.size; i++) if (this.tile[i] === T.crop) crops++;
    let lost = 0;
    let saved = 0;
    const { x0, y0, x1, y1 } = this.bounds;
    for (let n = 0; n <= crops / STORM_EACH; n++) {
      const cx = x0 + this.below(x1 - x0);
      const cy = y0 + this.below(y1 - y0);
      for (let y = Math.max(0, cy - 2); y <= Math.min(this.tall - 1, cy + 2); y++)
        for (let x = Math.max(0, cx - 2); x <= Math.min(WIDE - 1, cx + 2); x++) {
          const at = this.cell(x, y);
          if (this.tile[at] !== T.crop) continue;
          if (lee[at]) saved++;
          else {
            this.lose(at);
            lost++;
          }
        }
    }
    this.happened.push({ is: 'storm', lost, saved });
  }

  /** Kills everything without shelter but trees, which only lose their fruit. */
  private frost(): void {
    const lee = this.sheltered();
    let lost = 0;
    let saved = 0;
    for (let i = 0; i < this.size; i++) {
      if (this.tile[i] !== T.crop) continue;
      if (lee[i]) {
        saved++;
        continue;
      }
      if (CROP[CROPS[this.crop[i]]].again > 0) this.age[i] = Math.min(this.age[i], 1);
      else this.lose(i);
      lost++;
    }
    this.happened.push({ is: 'frost', lost, saved });
  }

  private lose(at: number): void {
    this.tile[at] = T.soil;
    this.crop[at] = this.age[at] = this.dry[at] = this.can[at] = 0;
  }

  /** If there is no way left to earn anything, Gran steps in. */
  private gran(): void {
    if (this.stored > 0) return;
    let growing = false;
    let road = false;
    for (let i = 0; i < this.size; i++) {
      if (this.tile[i] === T.crop && this.reach()[i]) growing = true;
      if (this.tile[i] === T.road) road = true;
    }
    const store = this.room > 0 ? 0 : BUILD.silo.price + (road ? 0 : BUILD.road.price);
    const sow = growing || this.seeds > 0 ? 0 : CROP.wheat.seed;
    if (this.money >= store + sow) return;
    this.money = Math.max(0, this.money) + GRAN_MONEY;
    this.seeds += GRAN_SEEDS;
    this.rescued++;
    this.happened.push({ is: 'gran' });
  }

  private lookAhead(): void {
    const day = this.day + this.ahead.length + 1;
    const r = this.fraction();
    let weather: Weather = 'clear';
    const { frost, storm, drought, rain } = CHANCE;
    if (r < frost) weather = 'frost';
    else if (r < frost + storm) weather = 'storm';
    else if (r < frost + storm + drought) weather = 'drought';
    else if (r < frost + storm + drought + rain) weather = 'rain';
    if (day <= GENTLE_DAYS && weather !== 'rain') weather = 'clear';
    this.ahead.push({ weather, push: GOODS.map(() => (this.fraction() - 0.5) * 0.36) });
  }
  private fraction(): number {
    return this.rng.uint32() / 0x100000000;
  }
  private below(n: number): number {
    return Math.floor(this.fraction() * n);
  }

  snapshot(): Snapshot {
    const cut = (a: Uint8Array): number[] => Array.from(a.subarray(0, this.size));
    return {
      owned: [...this.owned],
      tile: cut(this.tile),
      crop: cut(this.crop),
      age: cut(this.age),
      dry: cut(this.dry),
      can: cut(this.can),
      memory: cut(this.memory),
      under: cut(this.under),
      holds: cut(this.holds),
      hedges: [...this.hedges.keys()].filter((id) => this.hedges[id]),
      day: this.day,
      hour: this.hour,
      jobs: this.jobs,
      money: this.money,
      ideas: this.ideas,
      crumbs: this.crumbs,
      seeds: this.seeds,
      phase: this.phase,
      house: this.house,
      houseAt: this.houseAt,
      weather: this.weather,
      stock: [...this.stock],
      hold: [...this.hold],
      price: [...this.price],
      ahead: this.ahead.map((a) => ({ weather: a.weather, push: [...a.push] })),
      level: [...this.level],
      hands: this.hands.map((h) => ({ ...h })),
      earned: this.earned,
      rescued: this.rescued,
      lesson: this.lesson,
      lessonDone: this.lessonDone,
      places: this.places.map((p) => ({ ...p })),
      orders: this.orders.map((o) => ({ ...o })),
      filled: this.filled,
      drones: [...this.drones],
      plans: [...this.plans],
      seedStore: this.seedStore,
      world: this.world?.snapshot() ?? null,
      space: this.space?.snapshot() ?? null,
      rng: this.rng.state,
    };
  }

  /** Throws if the snapshot could not have come from this game. Undo is not kept. */
  static restore(s: Snapshot): Farm {
    const farm = new Farm(0);
    const whole = (v: unknown, min: number, max: number): number => {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Error('Bad save');
      return v;
    };
    const list = <V>(v: V[], length: number, check: (v: V) => boolean): V[] => {
      if (!Array.isArray(v) || v.length !== length || !v.every(check)) throw new Error('Bad save');
      return v;
    };
    const real = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v);
    const most = Number.MAX_SAFE_INTEGER;
    farm.owned.set(list(s.owned, PLOTS, (v) => whole(v, 0, 1) >= 0));
    if (HOME.some((plot) => !farm.owned[plot])) throw new Error('Bad save');
    const maps = [
      ['tile', T.depot],
      ['crop', CROPS.length - 1],
      ['age', 250],
      ['dry', 1],
      ['can', 1],
      ['memory', CROPS.length],
      ['under', 1],
      ['holds', GOODS.length],
    ] as const;
    for (const [name, max] of maps) farm[name].set(list(s[name], farm.size, (v) => whole(v, 0, max) >= 0));
    if (farm.tile.some((t, i) => (t === T.wild) === (farm.owned[plotOf(i)] === 1))) throw new Error('Bad save');
    if (farm.tile.some((t, i) => t === 8 || (farm.under[i] && t !== T.road) || (farm.holds[i] && t !== T.silo)))
      throw new Error('Bad save');
    if (!Array.isArray(s.hedges)) throw new Error('Bad save');
    for (const id of s.hedges) {
      if (besideEdge(whole(id, 0, EDGES - 1), farm.tall).every((at) => farm.tile[at] === T.wild))
        throw new Error('Bad save');
      farm.hedges[id] = 1;
    }
    farm.day = whole(s.day, 1, most);
    farm.hour = whole(s.hour, 0, HOURS);
    farm.jobs = whole(s.jobs, 0, 1000);
    farm.money = whole(s.money, -most, most);
    farm.ideas = whole(s.ideas, 0, most);
    farm.crumbs = whole(s.crumbs, 0, PER_IDEA - 1);
    farm.seeds = whole(s.seeds, 0, most);
    farm.phase = whole(s.phase, 1, 7);
    farm.house = whole(s.house, 0, HOUSES.length - 1);
    farm.houseAt = whole(s.houseAt, 0, farm.size - WIDE - 2);
    const walls = farm.homeTiles.every((at) => farm.tile[at] === T.house);
    if (!walls || farm.tile.filter((t) => t === T.house).length !== 4) throw new Error('Bad save');
    const weather = (w: unknown): boolean => WEATHERS.includes(w as Weather);
    if (!weather(s.weather)) throw new Error('Bad save');
    farm.weather = s.weather;
    farm.stock = [...list(s.stock, GOODS.length, (v) => whole(v, 0, most) >= 0)];
    farm.hold = [...list(s.hold, GOODS.length, (v) => typeof v === 'boolean')];
    farm.price = [...list(s.price, GOODS.length, (v) => real(v) && v >= PRICE_LOW && v <= PRICE_HIGH)];
    farm.ahead = list(s.ahead, AHEAD, (a) => weather(a.weather) && list(a.push, GOODS.length, real).length > 0).map(
      (a) => ({ weather: a.weather, push: [...a.push] }),
    );
    farm.level = [...list(s.level, UPGRADES.length, () => true)].map((v, i) =>
      whole(v, 0, UPGRADE[UPGRADES[i]].prices.length),
    );
    farm.hands = list(s.hands, farm.has('hand'), () => true).map((h) => ({
      x: whole(h.x, 0, WIDE - 1),
      y: whole(h.y, 0, farm.tall - 1),
    }));
    farm.earned = whole(s.earned, 0, most);
    farm.rescued = whole(s.rescued, 0, most);
    farm.lesson = whole(s.lesson, 0, LESSONS.length);
    farm.lessonDone = whole(s.lessonDone, 0, 1000);
    farm.filled = whole(s.filled, 0, most);
    farm.drones = [...list(s.drones, DUTIES.length, (v) => whole(v, 0, DRONES_MOST) >= 0)];
    farm.plans = [...list(s.plans, PLOTS, (v) => whole(v, 0, PLANS.length - 1) >= 0)];
    farm.seedStore = whole(s.seedStore, 0, most);
    if (s.phase >= 4 !== (s.world !== null)) throw new Error('Bad save');
    farm.world = s.world && World.restore(s.world);
    if (s.phase >= 6 !== (s.space !== null)) throw new Error('Bad save');
    farm.space = s.space && Space.restore(s.space);
    if (!Array.isArray(s.places) || !Array.isArray(s.orders)) throw new Error('Bad save');
    let covered = 0;
    farm.places = s.places.map((p) => {
      if (!isPlace(p.kind)) throw new Error('Bad save');
      const tiles = farm.covers(p.kind, [whole(p.at, 0, farm.size - 1)]);
      if (tiles.length === 0 || tiles.some((at) => farm.tile[at] !== T[p.kind])) throw new Error('Bad save');
      covered += tiles.length;
      const animal = whole(p.animal, -1, ANIMALS.length - 1);
      return {
        kind: p.kind,
        at: p.at,
        makes: whole(p.makes, -1, RECIPES.length - 1),
        auto: p.auto === true,
        animal,
        count: whole(p.count, 0, animal < 0 ? 0 : ANIMAL[ANIMALS[animal]].fits),
      };
    });
    if (farm.tile.filter((t) => t === T.factory || t === T.paddock || t === T.depot).length !== covered)
      throw new Error('Bad save');
    farm.orders = s.orders.map((o) => ({
      good: whole(o.good, 0, GOODS.length - 1),
      count: whole(o.count, 1, 1000),
      pays: whole(o.pays, 0, most),
      until: whole(o.until, 0, most),
      taken: o.taken === true,
    }));
    farm.rng.state = whole(s.rng, 0, 0xffffffff);
    farm.version++;
    return farm;
  }

  hash(): string {
    const h = new StateHash();
    const n = this.size;
    for (const a of [this.tile, this.crop, this.age, this.dry, this.can, this.memory, this.under, this.holds])
      h.words(a.subarray(0, n));
    h.words([...this.hedges.keys()].filter((id) => this.hedges[id]));
    h.words(this.owned);
    h.numbers([this.day, this.hour, this.jobs, this.money, this.ideas, this.crumbs, this.seeds, this.phase]);
    h.numbers([this.house, this.houseAt, this.lesson, this.lessonDone]);
    h.word(WEATHERS.indexOf(this.weather));
    h.numbers(this.stock);
    h.numbers(this.price);
    h.words(this.hold.map(Number));
    h.words(this.level);
    for (const a of this.ahead) {
      h.word(WEATHERS.indexOf(a.weather));
      h.numbers(a.push);
    }
    for (const p of this.hands) h.words([p.x, p.y]);
    for (const p of this.places)
      h.numbers([
        ['factory', 'paddock', 'depot'].indexOf(p.kind) + 1,
        p.at,
        p.makes,
        Number(p.auto),
        p.animal,
        p.count,
      ]);
    for (const o of this.orders) h.numbers([o.good, o.count, o.pays, o.until, Number(o.taken)]);
    h.words(this.drones);
    h.words(this.plans);
    this.world?.hash(h);
    this.space?.hash(h);
    h.numbers([this.seedStore, this.filled, this.earned, this.rescued, this.rng.state]);
    return h.digest();
  }
}

/** From here on, recipes use what other factories made. */
const FANCY = RECIPES.findIndex((r) => r.makes === 'cake');

/** The tiles of a square with its top left corner at `at`. */
export const block = (at: number, n: number): number[] =>
  Array.from({ length: n * n }, (_, i) => at + (i % n) + Math.floor(i / n) * WIDE);

const drift = (p: number, push: number): number =>
  Math.min(PRICE_HIGH, Math.max(PRICE_LOW, p + push + (1 - p) * RECOVER));

/** Marks everything within `radius` of a 1, counting diagonals as one step. */
function spread(from: Uint8Array, tall: number, radius: number): Uint8Array {
  const along = new Uint8Array(from.length);
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < WIDE; x++) {
      if (!from[y * WIDE + x]) continue;
      along.fill(1, y * WIDE + Math.max(0, x - radius), y * WIDE + Math.min(WIDE - 1, x + radius) + 1);
    }
  const out = new Uint8Array(from.length);
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < WIDE; x++) {
      if (!along[y * WIDE + x]) continue;
      for (let ny = Math.max(0, y - radius); ny <= Math.min(tall - 1, y + radius); ny++) out[ny * WIDE + x] = 1;
    }
  return out;
}

export const plotOf = (at: number): number =>
  Math.floor(Math.floor(at / WIDE) / PLOT) * (WIDE / PLOT) + Math.floor((at % WIDE) / PLOT);
/** Its top left tile, across and down. */
export const plotCorner = (plot: number): [number, number] => [
  (plot % (WIDE / PLOT)) * PLOT,
  Math.floor(plot / (WIDE / PLOT)) * PLOT,
];
export function plotTiles(plot: number): number[] {
  const [x, y] = plotCorner(plot);
  return block(y * WIDE + x, PLOT);
}

const PLOT_TILES = Array.from({ length: PLOTS }, (_, plot) => plotTiles(plot));
