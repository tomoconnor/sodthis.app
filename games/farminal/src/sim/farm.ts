import { Mulberry32, StateHash } from '@sodthis/sim-core';
import {
  BUILD,
  type Build,
  CROP,
  CROPS,
  type Crop,
  EARLY_JOBS,
  GENTLE_DAYS,
  GLUT,
  GRAN_MONEY,
  GRAN_SEEDS,
  HOURS,
  JOBS,
  MAX_TALL,
  NEXT_STEP,
  PER_IDEA,
  PRICE_HIGH,
  PRICE_LOW,
  REACH,
  RECOVER,
  SILO,
  SILO_MORE,
  START_MONEY,
  START_SEEDS,
  START_TALL,
  T,
  UPGRADE,
  UPGRADES,
  type Upgrade,
  WAGE,
  WATER,
  WEATHERS,
  type Weather,
  WIDE,
} from './data';

/** Everything a player does. The same seed and commands always give the same farm. */
export type Command =
  | { do: 'till' | 'water' | 'harvest' | 'clear'; at: number }
  | { do: 'plant'; at: number; crop: Crop }
  | { do: 'build'; build: Build; at: number[] }
  | { do: 'undo' }
  | { do: 'sell'; crop: Crop }
  | { do: 'hold'; crop: Crop; on: boolean }
  | { do: 'learn'; what: Upgrade }
  | { do: 'step' }
  /** One hour of farmhands' work. */
  | { do: 'hour' }
  | { do: 'day' };

/** For drawing and sound only. The sim never reads these. */
export type Happening =
  | { is: 'tilled' | 'watered' | 'cleared'; at: number }
  | { is: 'planted'; at: number; crop: Crop; hand: number }
  | { is: 'harvested'; at: number; crop: Crop; count: number; hand: number }
  | { is: 'built'; at: number[]; build: Build }
  | { is: 'undone' }
  | { is: 'sold'; crop: Crop; count: number; money: number }
  | { is: 'learnt'; what: Upgrade }
  | { is: 'dawn'; weather: Weather }
  | { is: 'storm'; at: number; lost: number }
  | { is: 'frost'; lost: number }
  | { is: 'gran' }
  | { is: 'moved' };

interface Ahead {
  weather: Weather;
  /** How far each price is pushed. */
  push: number[];
}

/** What is saved. Plain JSON. */
export interface Snapshot {
  tall: number;
  tile: number[];
  crop: number[];
  age: number[];
  dry: number[];
  can: number[];
  memory: number[];
  day: number;
  hour: number;
  jobs: number;
  money: number;
  ideas: number;
  crumbs: number;
  seeds: number;
  phase: number;
  weather: Weather;
  stock: number[];
  hold: boolean[];
  price: number[];
  ahead: Ahead[];
  level: number[];
  hands: { x: number; y: number }[];
  earned: number;
  rescued: number;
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

export class Farm {
  tall = START_TALL;
  readonly tile = new Uint8Array(WIDE * MAX_TALL);
  /** Which crop, as an index into CROPS. */
  readonly crop = new Uint8Array(WIDE * MAX_TALL);
  /** Days grown. */
  readonly age = new Uint8Array(WIDE * MAX_TALL);
  /** 1 if it has gone a day without water. */
  readonly dry = new Uint8Array(WIDE * MAX_TALL);
  /** 1 if watered by hand today. */
  readonly can = new Uint8Array(WIDE * MAX_TALL);
  /** 1 more than the crop last sown here, for farmhands to sow again. */
  readonly memory = new Uint8Array(WIDE * MAX_TALL);

  day = 1;
  hour = 0;
  jobs = 0;
  money = START_MONEY;
  ideas = 0;
  /** Dollars of sales not yet turned into an idea. */
  crumbs = 0;
  seeds = START_SEEDS;
  phase = 1;
  weather: Weather = 'clear';
  stock = [0, 0, 0, 0];
  hold = [false, false, false, false];
  price = [1, 1, 1, 1];
  ahead: Ahead[] = [];
  level: number[] = UPGRADES.map(() => 0);
  hands: { x: number; y: number }[] = [];
  earned = 0;
  rescued = 0;

  happened: Happening[] = [];
  /** Goes up whenever a tile looks different, so that drawings can be kept until then. */
  version = 0;
  private readonly rng: Mulberry32;
  private last: { at: number[]; build: Build; price: number } | null = null;
  private reachMap: Uint8Array | null = null;
  private wetMap: Uint8Array | null = null;
  private pipeMap: Uint8Array | null = null;

  constructor(seed: number) {
    this.rng = new Mulberry32(seed);
    const mid = this.cell(WIDE >> 1, START_TALL >> 1);
    for (let i = -2; i <= 2; i++) this.tile[mid + i] = T.road;
    this.tile[mid - WIDE - 2] = T.silo;
    while (this.ahead.length < AHEAD) this.lookAhead();
  }

  cell(x: number, y: number): number {
    return y * WIDE + x;
  }
  get size(): number {
    return WIDE * this.tall;
  }
  has(what: Upgrade): number {
    return this.level[UPGRADES.indexOf(what)];
  }
  knows(crop: Crop): boolean {
    return crop === 'wheat' || this.has(crop) > 0;
  }
  get jobsADay(): number {
    return JOBS + EARLY_JOBS * this.has('early');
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
    return this.dry[at] ? CROP[crop].gives : CROP[crop].wetGives;
  }
  priceOf(crop: Crop): number {
    return Math.max(1, Math.round(CROP[crop].price * this.price[CROPS.indexOf(crop)]));
  }
  /** What a price would be some days from now, if nothing were sold until then. */
  priceIn(crop: Crop, days: number): number {
    const i = CROPS.indexOf(crop);
    let p = this.price[i];
    for (let d = 0; d < days; d++) p = drift(p, this.ahead[d].push[i]);
    return Math.max(1, Math.round(CROP[crop].price * p));
  }
  /** Dollars for selling this many now. A big sale brings its own price down as it goes. */
  worth(crop: Crop, count: number): number {
    const p = this.price[CROPS.indexOf(crop)];
    const after = Math.max(PRICE_LOW, p - count * GLUT);
    return Math.max(count, Math.round(count * CROP[crop].price * ((p + after) / 2)));
  }

  get stored(): number {
    return this.stock[0] + this.stock[1] + this.stock[2] + this.stock[3];
  }
  get siloSize(): number {
    return SILO + SILO_MORE * this.has('silos');
  }
  get room(): number {
    let silos = 0;
    for (let i = 0; i < this.size; i++) if (this.tile[i] === T.silo && this.byRoad(i)) silos++;
    return silos * this.siloSize;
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
          if (!this.is(x + dx, y + dy, T.pipe) || on[next]) continue;
          on[next] = 1;
          queue.push(next);
        }
      }
      this.pipeMap = on;
    }
    return this.pipeMap;
  }
  /** 1 wherever wells and pipes reach. */
  piped(): Uint8Array {
    if (!this.wetMap) this.wetMap = spread(this.flowing(), this.tall, WATER);
    return this.wetMap;
  }

  priceNext(what: Upgrade): number | null {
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
        if (c.do === 'harvest' && this.stored + this.gives(c.at) > this.room) return 'The silos are full.';
        return null;
      }
      case 'clear': {
        if (!this.inside(c.at)) return 'That is not your land.';
        return this.tile[c.at] === T.grass ? 'Nothing to clear.' : null;
      }
      case 'build': {
        const free = c.at.filter((i) => this.canBuildOn(i));
        if (free.length === 0 || new Set(c.at).size !== c.at.length) return 'Needs empty land.';
        if (free.length < c.at.length) return 'Something is in the way.';
        if (this.money < c.at.length * BUILD[c.build].price) return 'Not enough money.';
        return null;
      }
      case 'undo':
        return this.last ? null : 'Nothing to undo.';
      case 'sell':
        return this.stock[CROPS.indexOf(c.crop)] > 0 ? null : 'Nothing to sell.';
      case 'hold':
        return null;
      case 'learn': {
        const price = this.priceNext(c.what);
        if (price === null) return 'You know all of that.';
        return this.ideas < price ? `Needs ${price} ideas.` : null;
      }
      case 'step':
        if (this.phase !== 1) return 'Already done.';
        return this.ideas < NEXT_STEP ? `Needs ${NEXT_STEP} ideas.` : null;
      case 'hour':
        return this.hour < HOURS ? null : 'The day is over.';
      case 'day':
        return null;
    }
  }

  canBuildOn(at: number): boolean {
    return this.inside(at) && (this.tile[at] === T.grass || this.tile[at] === T.soil);
  }
  get canUndo(): boolean {
    return this.last !== null;
  }
  private inside(at: number): boolean {
    return Number.isInteger(at) && at >= 0 && at < this.size;
  }
  private affordsSeed(crop: Crop): boolean {
    return (crop === 'wheat' && this.seeds > 0) || this.money >= CROP[crop].seed;
  }

  /** Does it, or does nothing and returns false. */
  run(c: Command): boolean {
    if (this.refusal(c) !== null) return false;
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
        this.set(c.at, T.grass);
        this.memory[c.at] = 0;
        this.last = null;
        this.happened.push({ is: 'cleared', at: c.at });
        break;
      case 'build': {
        const price = c.at.length * BUILD[c.build].price;
        this.last = { at: [...c.at], build: c.build, price };
        this.soils = c.at.map((i) => [this.tile[i], this.memory[i]]);
        this.money -= price;
        for (const i of c.at) this.set(i, T[c.build]);
        this.happened.push({ is: 'built', at: [...c.at], build: c.build });
        break;
      }
      case 'undo': {
        const { last } = this;
        if (!last) break;
        last.at.forEach((i, n) => {
          this.set(i, this.soils[n][0]);
          this.memory[i] = this.soils[n][1];
        });
        this.money += last.price;
        this.last = null;
        this.happened.push({ is: 'undone' });
        break;
      }
      case 'sell':
        this.sell(CROPS.indexOf(c.crop));
        break;
      case 'hold':
        this.hold[CROPS.indexOf(c.crop)] = c.on;
        break;
      case 'learn': {
        this.ideas -= this.priceNext(c.what)!;
        this.level[UPGRADES.indexOf(c.what)]++;
        if (c.what === 'hand') this.hands.push({ x: WIDE >> 1, y: START_TALL >> 1 });
        this.reachMap = null;
        this.version++;
        this.happened.push({ is: 'learnt', what: c.what });
        break;
      }
      case 'step':
        this.ideas -= NEXT_STEP;
        this.phase = 2;
        this.happened.push({ is: 'moved' });
        break;
      case 'hour':
        this.workHour();
        break;
      case 'day':
        this.nextDay();
        break;
    }
    return true;
  }
  /** What was under the last thing built, for undo. */
  private soils: number[][] = [];

  private set(at: number, t: number): void {
    this.tile[at] = t;
    this.crop[at] = this.age[at] = this.dry[at] = this.can[at] = 0;
    this.version++;
    this.reachMap = this.wetMap = this.pipeMap = null;
    // Undo must put back exactly what was there, so any later change to the same tiles ends it.
    if (this.last?.at.includes(at) && t !== T[this.last.build]) this.last = null;
  }

  private sow(at: number, crop: Crop, hand: number): void {
    if (crop === 'wheat' && this.seeds > 0) this.seeds--;
    else this.money -= CROP[crop].seed;
    this.tile[at] = T.crop;
    this.crop[at] = CROPS.indexOf(crop);
    this.age[at] = this.dry[at] = this.can[at] = 0;
    this.memory[at] = this.crop[at] + 1;
    this.version++;
    this.happened.push({ is: 'planted', at, crop, hand });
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
    this.happened.push({ is: 'harvested', at, crop, count, hand });
  }

  private sell(i: number): number {
    const count = this.stock[i];
    if (count === 0) return 0;
    const crop = CROPS[i];
    const money = this.worth(crop, count);
    this.stock[i] = 0;
    this.price[i] = Math.max(PRICE_LOW, this.price[i] - count * GLUT);
    this.money += money;
    this.earned += money;
    this.crumbs += money;
    const ideas = Math.floor(this.crumbs / PER_IDEA);
    this.crumbs -= ideas * PER_IDEA;
    this.ideas += ideas;
    this.happened.push({ is: 'sold', crop, count, money });
    return money;
  }

  /** Each farmhand walks to the nearest thing to pick, or failing that the nearest patch to sow again. */
  private workHour(): void {
    this.hour++;
    if (this.hands.length === 0) return;
    const reach = this.reach();
    const { room } = this;
    this.hands.forEach((hand, n) => {
      if (this.money < WAGE) return;
      let best = -1;
      let near = Number.POSITIVE_INFINITY;
      for (let at = 0; at < this.size; at++) {
        if (!reach[at]) continue;
        let extra = 0;
        if (this.tile[at] === T.crop) {
          if (!this.ripe(at) || this.stored + this.gives(at) > room) continue;
        } else if (this.tile[at] === T.soil && this.memory[at] > 0) {
          const crop = CROPS[this.memory[at] - 1];
          if (!(crop === 'wheat' && this.seeds > 0) && this.money < CROP[crop].seed + WAGE) continue;
          extra = 6;
        } else continue;
        const x = at % WIDE;
        const y = (at - x) / WIDE;
        const d = Math.abs(x - hand.x) + Math.abs(y - hand.y) + extra;
        if (d >= near) continue;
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
    for (let i = 0; i < CROPS.length; i++) if (!this.hold[i]) this.sell(i);

    const next = this.ahead.shift()!;
    this.lookAhead();
    this.weather = next.weather;
    this.day++;
    this.happened.push({ is: 'dawn', weather: this.weather });
    this.grow();
    if (this.weather === 'storm') this.storm();
    if (this.weather === 'frost') this.frost();
    for (let i = 0; i < CROPS.length; i++) this.price[i] = drift(this.price[i], next.push[i]);

    this.hour = this.jobs = 0;
    this.can.fill(0);
    this.last = null;
    this.version++;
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
      const wet = rain || this.can[i] === 1 || (piped[i] === 1 && !drought);
      if (!wet) this.dry[i] = 1;
      if (wet || !CROP[crop].thirsty) this.age[i]++;
      // Trees only grow when wet, so a dry day costs them time and not fruit.
      if (CROP[crop].thirsty) this.dry[i] = 0;
    }
  }

  private storm(): void {
    const cx = this.below(WIDE);
    const cy = this.below(this.tall);
    let lost = 0;
    for (let y = Math.max(0, cy - 2); y <= Math.min(this.tall - 1, cy + 2); y++)
      for (let x = Math.max(0, cx - 2); x <= Math.min(WIDE - 1, cx + 2); x++) {
        const at = this.cell(x, y);
        if (this.tile[at] !== T.crop) continue;
        this.lose(at);
        lost++;
      }
    this.happened.push({ is: 'storm', at: this.cell(cx, cy), lost });
  }

  /** Kills everything but trees, which only lose their fruit. */
  private frost(): void {
    let lost = 0;
    for (let i = 0; i < this.size; i++) {
      if (this.tile[i] !== T.crop) continue;
      if (CROP[CROPS[this.crop[i]]].again > 0) this.age[i] = Math.min(this.age[i], 1);
      else this.lose(i);
      lost++;
    }
    this.happened.push({ is: 'frost', lost });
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
    if (r < 0.005) weather = 'frost';
    else if (r < 0.03) weather = 'storm';
    else if (r < 0.15) weather = 'drought';
    else if (r < 0.35) weather = 'rain';
    if (day <= GENTLE_DAYS && weather !== 'rain') weather = 'clear';
    this.ahead.push({ weather, push: CROPS.map(() => (this.fraction() - 0.5) * 0.36) });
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
      tall: this.tall,
      tile: cut(this.tile),
      crop: cut(this.crop),
      age: cut(this.age),
      dry: cut(this.dry),
      can: cut(this.can),
      memory: cut(this.memory),
      day: this.day,
      hour: this.hour,
      jobs: this.jobs,
      money: this.money,
      ideas: this.ideas,
      crumbs: this.crumbs,
      seeds: this.seeds,
      phase: this.phase,
      weather: this.weather,
      stock: [...this.stock],
      hold: [...this.hold],
      price: [...this.price],
      ahead: this.ahead.map((a) => ({ weather: a.weather, push: [...a.push] })),
      level: [...this.level],
      hands: this.hands.map((h) => ({ ...h })),
      earned: this.earned,
      rescued: this.rescued,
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
    farm.tall = whole(s.tall, START_TALL, MAX_TALL);
    const maps = [
      ['tile', T.silo],
      ['crop', CROPS.length - 1],
      ['age', 250],
      ['dry', 1],
      ['can', 1],
      ['memory', CROPS.length],
    ] as const;
    for (const [name, max] of maps) farm[name].set(list(s[name], farm.size, (v) => whole(v, 0, max) >= 0));
    farm.day = whole(s.day, 1, most);
    farm.hour = whole(s.hour, 0, HOURS);
    farm.jobs = whole(s.jobs, 0, 1000);
    farm.money = whole(s.money, -most, most);
    farm.ideas = whole(s.ideas, 0, most);
    farm.crumbs = whole(s.crumbs, 0, PER_IDEA - 1);
    farm.seeds = whole(s.seeds, 0, most);
    farm.phase = whole(s.phase, 1, 7);
    const weather = (w: unknown): boolean => WEATHERS.includes(w as Weather);
    if (!weather(s.weather)) throw new Error('Bad save');
    farm.weather = s.weather;
    farm.stock = [...list(s.stock, CROPS.length, (v) => whole(v, 0, most) >= 0)];
    farm.hold = [...list(s.hold, CROPS.length, (v) => typeof v === 'boolean')];
    farm.price = [...list(s.price, CROPS.length, (v) => real(v) && v >= PRICE_LOW && v <= PRICE_HIGH)];
    farm.ahead = list(s.ahead, AHEAD, (a) => weather(a.weather) && list(a.push, CROPS.length, real).length > 0).map(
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
    farm.rng.state = whole(s.rng, 0, 0xffffffff);
    farm.version++;
    return farm;
  }

  hash(): string {
    const h = new StateHash();
    const n = this.size;
    for (const a of [this.tile, this.crop, this.age, this.dry, this.can, this.memory]) h.words(a.subarray(0, n));
    h.numbers([this.tall, this.day, this.hour, this.jobs, this.money, this.ideas, this.crumbs, this.seeds, this.phase]);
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
    h.numbers([this.earned, this.rescued, this.rng.state]);
    return h.digest();
  }
}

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
