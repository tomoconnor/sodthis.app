import { StateHash } from '@sodthis/sim-core';
import { FUSE, isElectric, isGun, isPointed, ITEMS, JAR, LADEN, type Stats, SWEET_TOOTH, WASPS, WET } from './data';
import { statsOf, work } from './defences';
import { Rng } from './rng';
import { far, type Influence, Room } from './room';
import { LOB, PLAIN, ROLL, Shots } from './shots';
import { STEAM_TICKS, Steam } from './steam';
import {
  type Aim,
  type Command,
  DT,
  type Happening,
  type ItemKind,
  type Level,
  type Phase,
  type Point,
  SLICES,
  type WaspKind,
  WALL,
  WAYS,
} from './types';

/** in: looking for food. grab: helping itself. out: carrying a slice. leave: going home without. look: a scout nosing about. */
type Doing = 'in' | 'grab' | 'out' | 'leave' | 'look';
const DOINGS: readonly Doing[] = ['in', 'grab', 'out', 'leave', 'look'];
const AIMS: readonly Aim[] = ['nearest', 'strongest', 'carrier'];
const WASP_KINDS: readonly WaspKind[] = ['worker', 'scout', 'drunk', 'hornet', 'queen'];
const KINDS: readonly ItemKind[] = [
  'icing',
  'newspaper',
  'jar',
  'candle',
  'shotgun',
  'spray',
  'fan',
  'spud',
  'toaster',
  'kettle',
  'microwave',
  'zapper',
  'pin',
];

export interface Wasp {
  readonly id: number;
  readonly kind: WaspKind;
  doing: Doing;
  x: number;
  y: number;
  vx: number;
  vy: number;
  health: number;
  /** The slice it carries, or -1. */
  slice: number;
  /** Cells it means to fly through, and how far along it is. */
  path: number[];
  at: number;
  /** Ticks left of whatever it is waiting for. */
  wait: number;
  /** Where in each cell it likes to fly, so that a swarm is not a queue. */
  readonly lane: Point;
  sweet: boolean;
  /** Ticks until it dries. Wet wasps are slow. */
  wet: number;
  /** How cooked it is. It pops when this reaches its health. */
  heat: number;
  /** Which way it is staggering, if it is drunk or lost in steam. */
  sway: Point;
  /** Ticks left of flying the other way in fright. */
  flee: number;
  /** How long wind, steam and fright have been keeping it from its business. */
  held: number;
  /** Ticks for which none of them work, and how often that has happened. This is why nothing can trap a wasp. */
  brace: number;
  braced: number;
  /** The last rolling pin that hit it. */
  rolled: number;
  /** Ticks spent chasing jam. */
  chase: number;
  /** Spots a scout has noticed. */
  readonly seen: Set<number>;
}

export interface Placed {
  readonly kind: ItemKind;
  /** Which way it faces: a unit vector. */
  hx: number;
  hy: number;
  aim: Aim;
  /** Ticks until it can fire. */
  reload: number;
  /** The id of the wasp it is following, or -1. */
  target: number;
  /** Ticks until a swing lands, or 0. */
  windup: number;
  /** Wasps in the jar. */
  held: number;
  kills: number;
  /** 0 new, 1 with the basic upgrade, 2 or 3 as one of its finals. */
  tier: 0 | 1 | 2 | 3;
  /** Whether it is switched on, and whether it is using power now. */
  on: boolean;
  busy: boolean;
  /** Which of WAYS it was pointed. */
  way: number;
  /** Every crumb spent on it, which is what it sells for. */
  spent: number;
}

/** A patch still burning. */
export interface Ember {
  readonly x: number;
  readonly y: number;
  readonly reach: number;
  readonly from: number;
  left: number;
}

export interface Slice {
  is: 'cake' | 'dropped' | 'carried' | 'stolen';
  x: number;
  y: number;
}

/** Where wasps are likely to go if nothing dies. */
export interface Forecast {
  /** Cells from each nest the next wave uses. */
  readonly ways: readonly (readonly number[])[];
  /** Cells from the cake to the nearest nest. */
  readonly home: readonly number[];
}

const GRAB_REACH = 1.25;
const GRAB_TICKS = 45;
const LOOK_TICKS = 100;
const HUNGRY_TICKS = 120;
const CHASE_TICKS = 240;
const RETHINK_TICKS = 90;
/** A new way must cost under this much of what is left of the old one. */
const WORTH_CHANGING = 0.8;
const REPLAN_TICKS = 12;
const FADE_TICKS = 15;
/** Halves in 30 seconds, applied every FADE_TICKS. */
const FADE = 0.99424;
const FADE_BETWEEN = 0.65;
const FEAR_REACH = 2.4;
const FEAR_CAP = 3;
const SCOUT_SEES = 3;
const NEWS = 0.8;
const NEWS_REACH = 4.4;
const HIT = 0.5;
const BOUNCE_REACH = 2.6;
/** Cells a second. Much more and a wasp could jump a wall in one tick. */
const MOST_SHOVE = 14;
/** How far an incense burner calms, compared with how far it is avoided. */
const CALM_REACH = 1.3;
/** Lost for this long at most, then determined for at least as long as BRACE_TICKS, and longer each time. */
const HELD_TICKS = 300;
const BRACE_TICKS = 360;
/** Steam this thick loses a wasp, and hurts this much a tick. */
const LOST_IN = 0.3;
const SCALD = 0.018;
const SWAY_TICKS = 24;
/** Danger this high makes a wasp as jumpy as the level allows, and it jumps this hard. */
const DODGE_FEAR = 2;
const DODGE = 3.5;
const CHIP_DAMAGE = 3;
const EMBER_DAMAGE = 0.045;
/** How close dropped slices must be to count as one lot, to a queen. */
const LOT = 2.5;

/** The whole game. Give it commands and step it; the same seed and commands always give the same result. */
export class Sim {
  readonly room: Room;
  readonly wasps: Wasp[] = [];
  readonly placed = new Map<number, Placed>();
  readonly slices: Slice[];
  readonly shots = new Shots();
  readonly embers: Ember[] = [];
  readonly steam: Steam;
  readonly danger: Float64Array;
  readonly smell: Float64Array;
  /** What happened in the last step. */
  readonly happened: Happening[] = [];
  phase: Phase = 'build';
  tick = 0;
  /** How many waves have started. */
  wave = 0;
  crumbs: number;
  killed = 0;
  /** Power in use now, how long it has been too much, whether that tripped the breaker, and ticks until it is back. */
  used = 0;
  strain = 0;
  tripped = false;
  waking = 0;
  private readonly rng: Rng;
  private readonly cost: Int32Array;
  private readonly food: Int32Array;
  private readonly home: Int32Array;
  /** The same for wasps that fear little, and the way to the biggest lot of cake, for a queen. */
  private readonly boldCost: Int32Array;
  private readonly boldFood: Int32Array;
  private readonly boldHome: Int32Array;
  private readonly lot: Int32Array;
  private hasBold: boolean;
  private hasQueen: boolean;
  private readonly views = new Map<string, Uint8Array>();
  private readonly spawned: number[] = [];
  private since = 0;
  private nextId = 0;
  /** The next of PLANS to work out, or 0 when it is all up to date. */
  private stale = 0;
  /** Something changed while that was going on. */
  private changed = false;
  private lastPlan = -REPLAN_TICKS;
  /** Wasps by cell, for finding who is near. */
  private readonly head: Int32Array;
  private next: Int32Array = new Int32Array(64);

  constructor(
    readonly level: Level,
    seed = level.seed,
  ) {
    this.room = new Room(level);
    this.rng = new Rng(seed);
    this.crumbs = level.crumbs;
    this.slices = Array.from({ length: SLICES }, () => ({ is: 'cake', x: level.cake.x, y: level.cake.y }));
    const n = this.room.cells;
    this.danger = new Float64Array(n);
    this.smell = new Float64Array(n);
    this.cost = new Int32Array(n);
    this.food = new Int32Array(n);
    this.home = new Int32Array(n);
    this.head = new Int32Array(n);
    this.steam = new Steam(this.room);
    this.boldCost = new Int32Array(n);
    this.boldFood = new Int32Array(n);
    this.boldHome = new Int32Array(n);
    this.lot = new Int32Array(n);
    const coming = level.waves.flat().map((g) => g.wasp);
    this.hasBold = coming.some((k) => WASPS[k].bold);
    this.hasQueen = coming.includes('queen');
    this.replanNow();
  }

  count(is: Slice['is']): number {
    let n = 0;
    for (const s of this.slices) if (s.is === is) n++;
    return n;
  }

  /** Slices that can still be saved. */
  get safe(): number {
    return SLICES - this.count('stolen');
  }

  /** Whether a command would do anything. The interface asks this too, so the rules live in one place. */
  allows(c: Command): boolean {
    const { level, placed, phase } = this;
    const playing = phase === 'build' || phase === 'wave';
    switch (c.do) {
      case 'place':
        return (
          playing &&
          level.items.includes(c.item) &&
          c.spot in level.spots &&
          !placed.has(c.spot) &&
          this.crumbs >= ITEMS[c.item].price
        );
      case 'move':
        return phase === 'build' && placed.has(c.from) && c.spot in level.spots && !placed.has(c.spot);
      case 'sell':
        return phase === 'build' && placed.has(c.spot);
      case 'upgrade': {
        const it = placed.get(c.spot);
        if (!it || !playing || (c.to === 1 ? it.tier !== 0 : it.tier !== 1)) return false;
        return this.crumbs >= ITEMS[it.kind].steps[c.to - 1].price;
      }
      case 'aim':
        return playing && isGun(placed.get(c.spot)?.kind);
      case 'turn':
        return playing && isPointed(placed.get(c.spot)?.kind) && c.way in WAYS;
      case 'switch':
        return playing && isElectric(placed.get(c.spot)?.kind);
      case 'fuse':
        return this.tripped && this.waking === 0;
      case 'empty':
        if (placed.get(c.spot)?.kind !== 'jar') return false;
        return playing && (placed.get(c.spot)?.held ?? 0) > 0;
      case 'rescue':
        return this.slices[c.slice]?.is === 'dropped';
      case 'wave':
        return phase === 'build' && this.wave < level.waves.length;
    }
  }

  private obey(c: Command): void {
    if (!this.allows(c)) return;
    const { placed, level } = this;
    switch (c.do) {
      case 'place':
        this.crumbs -= ITEMS[c.item].price;
        placed.set(c.spot, {
          kind: c.item,
          hx: 0,
          hy: -1,
          aim: 'nearest',
          reload: 0,
          target: -1,
          windup: 0,
          on: true,
          busy: false,
          way: 0,
          held: 0,
          kills: 0,
          tier: 0,
          spent: ITEMS[c.item].price,
        });
        this.happened.push({ is: 'placed', ...level.spots[c.spot] });
        break;
      case 'move': {
        const it = placed.get(c.from)!;
        placed.delete(c.from);
        placed.set(c.spot, it);
        this.happened.push({ is: 'placed', ...level.spots[c.spot] });
        break;
      }
      case 'sell':
        this.crumbs += placed.get(c.spot)!.spent;
        placed.delete(c.spot);
        break;
      case 'upgrade': {
        const it = placed.get(c.spot)!;
        const { price } = ITEMS[it.kind].steps[c.to - 1];
        this.crumbs -= price;
        it.spent += price;
        it.tier = c.to;
        this.happened.push({ is: 'upgraded', ...level.spots[c.spot] });
        break;
      }
      case 'aim':
        placed.get(c.spot)!.aim = c.aim;
        placed.get(c.spot)!.target = -1;
        break;
      case 'turn':
        placed.get(c.spot)!.way = c.way;
        break;
      case 'switch': {
        const it = placed.get(c.spot)!;
        it.on = !it.on;
        break;
      }
      case 'fuse':
        this.waking = FUSE.reset;
        this.happened.push({ is: 'fused' });
        break;
      case 'empty':
        placed.get(c.spot)!.held = 0;
        this.happened.push({ is: 'emptied', ...level.spots[c.spot] });
        break;
      case 'rescue':
        this.returnSlice(this.slices[c.slice]);
        break;
      case 'wave':
        this.phase = 'wave';
        this.wave++;
        this.since = 0;
        this.spawned.length = 0;
        for (const _ of level.waves[this.wave - 1]) this.spawned.push(0);
        break;
    }
    if (c.do !== 'aim') this.changed = true;
  }

  step(commands: readonly Command[] = []): void {
    this.happened.length = 0;
    this.tick++;
    for (const c of commands) this.obey(c);
    this.plan();
    if (this.phase !== 'wave') return;
    this.spawn();
    this.index();
    this.drawPower();
    for (const w of this.wasps) this.fly(w);
    this.index();
    for (const [spot, it] of this.placed) work(this, spot, it);
    this.moveShots();
    this.burn();
    this.bury();
    if (this.steam.any && this.tick % STEAM_TICKS === 0) {
      this.steam.spread();
      if (this.tick % 60 === 0 || !this.steam.any) this.changed = true;
    }
    if (this.tick % FADE_TICKS === 0) {
      for (let c = 0; c < this.danger.length; c++) this.danger[c] = this.danger[c] < 0.01 ? 0 : this.danger[c] * FADE;
      this.soothe();
      if (this.tick % (FADE_TICKS * 4) === 0) this.changed = true;
    }
    this.since++;
    this.judge();
  }

  /** Incense makes wasps forget what died near it. */
  private soothe(): void {
    for (const [spot, it] of this.placed) {
      const { calm, range } = statsOf(it);
      if (calm === 0) continue;
      const at = this.level.spots[spot];
      for (let c = 0; c < this.danger.length; c++)
        if (far(this.room.x(c) - at.x, this.room.y(c) - at.y) < range * CALM_REACH) this.danger[c] *= 1 - calm;
    }
  }

  private judge(): void {
    if (this.count('stolen') === SLICES) {
      this.phase = 'lost';
      this.happened.push({ is: 'lost' });
      return;
    }
    const waiting = this.level.waves[this.wave - 1].some((g, i) => this.spawned[i] < g.count);
    if (waiting || this.wasps.length > 0) return;
    for (const s of this.slices) if (s.is === 'dropped') this.returnSlice(s);
    this.shots.count = 0;
    this.embers.length = 0;
    this.steam.clear();
    this.used = this.strain = this.waking = 0;
    this.tripped = false;
    for (const it of this.placed.values()) {
      it.windup = 0;
      it.reload = 0;
      it.target = -1;
      it.busy = false;
      if (it.kind === 'kettle') it.held = 0;
    }
    this.crumbs += this.level.bonus;
    for (let c = 0; c < this.danger.length; c++) this.danger[c] *= FADE_BETWEEN;
    this.phase = this.wave === this.level.waves.length ? 'won' : 'build';
    this.happened.push({ is: this.phase === 'won' ? 'won' : 'cleared' });
    this.replanNow();
  }

  // Finding the way.

  private influences(but?: { from?: number; spot: number; item: ItemKind }): Influence[] {
    const list: Influence[] = [];
    const add = (kind: ItemKind, spot: number, stats: Stats, held: number): void => {
      const { range, strength, spread } = stats;
      const at = this.level.spots[spot];
      if (kind === 'candle' || (kind === 'jar' && held < stats.holds)) list.push({ is: kind, at, range, strength });
      const it = this.placed.get(but?.from ?? spot);
      // A sweeping fan blows everywhere now and then, which is not worth steering by.
      if (kind === 'fan' && stats.sweep === 0 && (!it || this.live(it)))
        list.push({ is: kind, at, range, strength, spread, way: WAYS[it?.way ?? 0] });
    };
    for (const [spot, it] of this.placed) if (spot !== but?.from) add(it.kind, spot, statsOf(it), it.held);
    const moved = but?.from === undefined ? undefined : this.placed.get(but.from);
    if (but) add(but.item, but.spot, moved ? statsOf(moved) : ITEMS[but.item], moved?.held ?? 0);
    return list;
  }

  private goals(): number[] {
    const { room, level } = this;
    const goals: number[] = [];
    // With nothing left to take, wasps go and look at the empty plate.
    if (this.count('cake') > 0 || this.count('dropped') === 0) goals.push(room.cell(level.cake.x, level.cake.y));
    for (const s of this.slices) if (s.is === 'dropped') goals.push(room.cell(s.x, s.y));
    return goals;
  }

  /** Works out one part of the map. */
  private readonly plans: readonly (() => void)[] = [
    () => {
      const things = this.influences();
      this.room.smell(this.count('cake') > 0, things, this.smell, this.steam.any ? this.steam.thick : undefined);
      this.room.costs(this.danger, this.smell, things, this.cost);
      this.room.flow(this.cost, this.goals(), this.food);
    },
    () => this.room.flow(this.cost, this.nests(), this.home),
    () => {
      this.room.costs(this.danger, this.smell, [], this.boldCost, true);
      this.room.flow(this.boldCost, this.goals(), this.boldFood);
    },
    () => this.room.flow(this.boldCost, this.nests(), this.boldHome),
    () => this.room.flow(this.boldCost, [this.biggestLot()], this.lot),
  ];

  private get planCount(): number {
    return this.hasQueen ? 5 : this.hasBold ? 4 : 2;
  }

  private nests(): number[] {
    return this.level.nests.map((n) => this.room.cell(n.x, n.y));
  }

  /** The cake, or the dropped slices that lie together, whichever is more. */
  private biggestLot(): number {
    const { cake } = this.level;
    let best = this.room.cell(cake.x, cake.y);
    let most = this.count('cake');
    for (const s of this.slices) {
      if (s.is !== 'dropped') continue;
      const n = this.slices.filter((o) => o.is === 'dropped' && far(o.x - s.x, o.y - s.y) < LOT).length;
      if (n > most) [best, most] = [this.room.cell(s.x, s.y), n];
    }
    return best;
  }

  private replanNow(): void {
    for (let i = 0; i < this.planCount; i++) this.plans[i]();
    this.stale = 0;
    this.changed = false;
    this.lastPlan = this.tick;
  }

  /** At most one flow a tick, and no new round until REPLAN_TICKS have passed. */
  private plan(): void {
    if (this.stale > 0) {
      this.plans[this.stale]();
      this.stale = (this.stale + 1) % this.planCount;
    } else if (this.changed && this.tick - this.lastPlan >= REPLAN_TICKS) {
      this.changed = false;
      this.lastPlan = this.tick;
      this.plans[0]();
      this.stale = 1;
    }
  }

  /** The likely routes of the next wave, or of this one. `but` tries out a purchase or a move. Changes nothing. */
  forecast(but?: { from?: number; spot: number; item: ItemKind }): Forecast {
    const { room, level } = this;
    const things = this.influences(but);
    const smell = new Float64Array(room.cells);
    const cost = new Int32Array(room.cells);
    const flow = new Int32Array(room.cells);
    room.smell(this.count('cake') > 0, things, smell);
    room.costs(this.danger, smell, things, cost);
    const cake = room.cell(level.cake.x, level.cake.y);
    room.flow(cost, [cake], flow);
    const wave = level.waves[Math.min(this.phase === 'build' ? this.wave : this.wave - 1, level.waves.length - 1)];
    const nests = [...new Set(wave.map((g) => g.nest))].sort((a, b) => a - b);
    const first = () => 0;
    const ways = nests.map((n) => room.path(cost, flow, room.cell(level.nests[n].x, level.nests[n].y), first, 0));
    room.flow(
      cost,
      level.nests.map((n) => room.cell(n.x, n.y)),
      flow,
    );
    return { ways, home: room.path(cost, flow, cake, first, 0) };
  }

  /** The cells something can reach from a spot. */
  view(range: number, spot: number, lobbed = false): Uint8Array {
    const key = `${range} ${spot} ${lobbed}`;
    let v = this.views.get(key);
    if (!v) this.views.set(key, (v = this.room.view(this.level.spots[spot], range, lobbed ? WALL : undefined)));
    return v;
  }

  /** Something happened that wasps might want to think about. */
  disturb(): void {
    this.changed = true;
  }

  scare(at: Point, amount: number, reach: number): void {
    if (amount === 0) return;
    const { room, danger } = this;
    for (let c = 0; c < danger.length; c++) {
      const d = far(room.x(c) - at.x, room.y(c) - at.y);
      if (d < reach) danger[c] = Math.min(FEAR_CAP, danger[c] + amount * (1 - d / reach));
    }
    this.changed = true;
  }

  // Wasps.

  private spawn(): void {
    this.level.waves[this.wave - 1].forEach((g, i) => {
      while (this.spawned[i] < g.count && this.since >= g.after + this.spawned[i] * g.every) {
        this.spawned[i]++;
        this.addWasp(g.wasp, this.level.nests[g.nest]);
      }
    });
  }

  /** Public for tests and the benchmark. */
  addWasp(kind: WaspKind, at: Point): Wasp {
    const w: Wasp = {
      id: this.nextId++,
      kind,
      doing: 'in',
      x: at.x,
      y: at.y,
      vx: 0,
      vy: 0,
      health: WASPS[kind].health,
      slice: -1,
      path: [],
      at: 0,
      wait: 0,
      lane: { x: (this.rng.next() - 0.5) * 0.7, y: (this.rng.next() - 0.5) * 0.7 },
      sweet: kind === 'drunk' || (kind === 'worker' && this.rng.next() < SWEET_TOOTH),
      wet: 0,
      heat: 0,
      sway: { x: 0, y: 0 },
      flee: 0,
      held: 0,
      brace: 0,
      braced: 0,
      rolled: 0,
      chase: 0,
      seen: new Set(),
    };
    this.wasps.push(w);
    if ((WASPS[kind].bold && !this.hasBold) || (kind === 'queen' && !this.hasQueen)) {
      // Only tests bring in wasps that the level did not promise.
      this.hasBold = true;
      this.hasQueen ||= kind === 'queen';
      this.replanNow();
    }
    this.route(w);
    return w;
  }

  private index(): void {
    const { head, wasps } = this;
    if (this.next.length < wasps.length) this.next = new Int32Array(wasps.length * 2);
    head.fill(-1);
    for (let i = wasps.length - 1; i >= 0; i--) {
      const c = this.room.cell(wasps[i].x, wasps[i].y);
      this.next[i] = head[c];
      head[c] = i;
    }
  }

  private flowFor(w: Wasp): Int32Array {
    const going = w.doing === 'out' || w.doing === 'leave';
    if (!WASPS[w.kind].bold) return going ? this.home : this.food;
    if (going) return this.boldHome;
    return w.kind === 'queen' ? this.lot : this.boldFood;
  }

  private costFor(w: Wasp): Int32Array {
    return WASPS[w.kind].bold ? this.boldCost : this.cost;
  }

  private route(w: Wasp): void {
    w.path = this.room.path(this.costFor(w), this.flowFor(w), this.room.cell(w.x, w.y), () => this.rng.next());
    w.at = 0;
  }

  /** Looks for a better way, and takes it only if it is clearly better. */
  private rethink(w: Wasp): void {
    const c = this.room.cell(w.x, w.y);
    const now = this.flowFor(w)[c];
    const rest = this.room.price(this.costFor(w), w.path, w.at);
    const end = w.path[w.path.length - 1];
    if (this.flowFor(w)[end] !== 0 || now < rest * WORTH_CHANGING) this.route(w);
  }

  private fly(w: Wasp): void {
    const { cake } = this.level;
    if (w.health <= 0) return;
    if (w.wet > 0) w.wet--;
    if (w.heat > 0) w.heat = Math.max(0, w.heat - 0.01);
    if (this.distract(w)) return;
    if (w.doing === 'grab') {
      this.drift(w, 0, 0, 0);
      if (--w.wait > 0) return;
      const s = this.slices.findIndex((q) => q.is === 'cake');
      if (s >= 0) this.take(w, s);
      else this.become(w, 'in');
      return;
    }
    if (w.doing === 'look') {
      // Once round the cake.
      const dx = w.x - cake.x;
      const dy = w.y - cake.y;
      const d = far(dx, dy) || 1;
      const out = (2 - d) * 0.8;
      this.drift(w, -dy / d + (dx / d) * out, dx / d + (dy / d) * out, this.pace(w));
      this.notice(w);
      if (--w.wait <= 0) this.become(w, 'leave');
      return;
    }
    if (w.doing === 'in') {
      if (w.kind === 'scout') {
        if (far(w.x - cake.x, w.y - cake.y) < 2.2) {
          this.become(w, 'look');
          w.wait = LOOK_TICKS;
          return;
        }
      } else if (this.feed(w) || (w.sweet && this.tempt(w))) return;
    }
    if (w.kind === 'scout') this.notice(w);

    if ((this.tick + w.id * 7) % RETHINK_TICKS === 0) this.rethink(w);
    const { room } = this;
    const c = room.cell(w.x, w.y);
    // Pushed off its path: start again from here.
    if (!room.direct(c, w.path[w.at])) this.route(w);
    // Turn for the next cell once near this one, but only if nothing is in the way from here.
    while (
      w.at < w.path.length - 1 &&
      far(room.x(w.path[w.at]) + w.lane.x - w.x, room.y(w.path[w.at]) + w.lane.y - w.y) < 0.75 &&
      room.direct(c, w.path[w.at + 1])
    )
      w.at++;
    const goal = w.path[w.at];
    const dx = room.x(goal) + w.lane.x - w.x;
    const dy = room.y(goal) + w.lane.y - w.y;
    const d = far(dx, dy);
    if (w.at === w.path.length - 1 && d < 0.75) {
      if (w.doing !== 'in') {
        this.arrive(w);
        return;
      }
      if (this.count('cake') > 0 && far(w.x - cake.x, w.y - cake.y) < 2.5) {
        // Close to the cake but not touching it yet, so keep going.
        const near = far(cake.x - w.x, cake.y - w.y);
        this.drift(w, (cake.x - w.x) / near, (cake.y - w.y) / near, this.pace(w));
        return;
      }
      // Got there, and there is nothing to eat.
      if (this.flowFor(w)[goal] !== 0 || this.count('cake') + this.count('dropped') > 0) this.route(w);
      else if (++w.wait > HUNGRY_TICKS) this.become(w, 'leave');
      this.drift(w, 0, 0, 0);
      return;
    }
    this.drift(w, dx / (d || 1), dy / (d || 1), this.pace(w));
  }

  /**
   * Wind, steam and fright. Returns true if it is not in charge of where it goes this tick. After a while of that it
   * braces, and nothing can distract it until it has got somewhere: longer each time, so it always gets there.
   */
  private distract(w: Wasp): boolean {
    if ((this.tick + w.id) % SWAY_TICKS === 0 && (w.kind === 'drunk' || (this.steam.any && w.flee === 0)))
      w.sway = { x: this.rng.next() * 2 - 1, y: this.rng.next() * 2 - 1 };
    const thick = this.steam.any ? this.steam.thick[this.room.cell(w.x, w.y)] : 0;
    if (thick > LOST_IN) {
      // Steam scalds, but quietly: no danger is learnt from it.
      w.health -= SCALD;
      if (w.health <= 0) {
        this.kill(w, undefined, false);
        return true;
      }
    }
    if (w.brace > 0) {
      w.brace--;
      w.flee = 0;
      return false;
    }
    const lost = thick > LOST_IN && !WASPS[w.kind].bold && w.doing !== 'grab';
    if (w.flee > 0) w.flee--;
    if (lost || w.flee > 0) {
      this.tire(w);
      this.drift(w, w.sway.x, w.sway.y, this.pace(w) * (w.flee > 0 ? 1.4 : 1));
      return true;
    }
    if (w.held > 0 && this.tick % 2 === 0) w.held--;
    return false;
  }

  private tire(w: Wasp): void {
    if (++w.held < HELD_TICKS) return;
    w.held = 0;
    w.flee = 0;
    w.brace = BRACE_TICKS * ++w.braced;
  }

  /** Wind on a wasp for one tick. */
  gust(w: Wasp, vx: number, vy: number, share: number): void {
    if (w.brace > 0) return;
    this.tire(w);
    this.shove(w, vx * share, vy * share);
  }

  /** Frightens a wasp into flying a way for a moment. */
  startle(w: Wasp, x: number, y: number, push: number): void {
    const { weight, bold } = WASPS[w.kind];
    if (w.health <= 0 || w.brace > 0) return;
    this.shove(w, x * push, y * push);
    if (bold) return;
    w.flee = Math.round(70 / weight);
    w.sway = { x, y };
  }

  /** How fast it can fly at the moment. */
  private pace(w: Wasp): number {
    return WASPS[w.kind].speed * (w.slice >= 0 ? LADEN : 1) * (w.wet > 0 ? WET : 1);
  }

  /** Eases towards a velocity, and never into a wall. */
  private drift(w: Wasp, dx: number, dy: number, speed: number): void {
    // Drunks are carried off sideways, but on the whole they get where they are going.
    const reel = w.kind === 'drunk' && w.doing !== 'grab' ? WASPS.drunk.speed : 0;
    w.vx += (dx * speed + w.sway.x * reel - w.vx) * 0.12;
    w.vy += (dy * speed + w.sway.y * reel - w.vy) * 0.12;
    const { room } = this;
    const x = w.x + w.vx * DT;
    const y = w.y + w.vy * DT;
    if (room.open(room.cell(x, y))) {
      w.x = x;
      w.y = y;
    } else if (room.open(room.cell(x, w.y))) {
      w.x = x;
      w.vy = 0;
    } else if (room.open(room.cell(w.x, y))) {
      w.y = y;
      w.vx = 0;
    } else {
      w.vx = 0;
      w.vy = 0;
    }
  }

  private become(w: Wasp, doing: Doing): void {
    w.doing = doing;
    w.wait = 0;
    this.route(w);
  }

  /** Takes food within reach. */
  private feed(w: Wasp): boolean {
    for (let i = 0; i < SLICES; i++) {
      const s = this.slices[i];
      if (s.is === 'dropped' && far(s.x - w.x, s.y - w.y) < 0.6) {
        this.take(w, i);
        return true;
      }
    }
    // A slice can lie anywhere in its cell, so go to the slice itself for the last bit.
    const last = this.slices.find((s) => s.is === 'dropped' && far(s.x - w.x, s.y - w.y) < 1.3);
    if (last && this.room.direct(this.room.cell(w.x, w.y), this.room.cell(last.x, last.y))) {
      const d = far(last.x - w.x, last.y - w.y);
      this.drift(w, (last.x - w.x) / d, (last.y - w.y) / d, this.pace(w));
      return true;
    }
    const { cake } = this.level;
    if (far(w.x - cake.x, w.y - cake.y) > GRAB_REACH || this.count('cake') === 0) return false;
    w.doing = 'grab';
    w.wait = GRAB_TICKS;
    return true;
  }

  private take(w: Wasp, slice: number): void {
    const s = this.slices[slice];
    s.is = 'carried';
    s.x = w.x;
    s.y = w.y;
    w.slice = slice;
    this.become(w, 'out');
    this.changed = true;
    this.happened.push({ is: 'grabbed', x: w.x, y: w.y });
  }

  private returnSlice(s: Slice): void {
    this.happened.push({ is: 'rescued', x: s.x, y: s.y });
    s.is = 'cake';
    s.x = this.level.cake.x;
    s.y = this.level.cake.y;
    this.changed = true;
  }

  /** Heads for jam in sight, and gets stuck in it. */
  private tempt(w: Wasp): boolean {
    const c = this.room.cell(w.x, w.y);
    for (const [spot, it] of this.placed) {
      if (it.kind !== 'jar') continue;
      const { range, holds } = statsOf(it);
      if (it.held >= holds || !this.view(range, spot)[c]) continue;
      const at = this.level.spots[spot];
      const d = far(at.x - w.x, at.y - w.y);
      if (d > range) continue;
      if (d < JAR.reach) {
        it.held++;
        this.kill(w, it, true);
        if (it.held === holds) this.changed = true;
      } else this.drift(w, (at.x - w.x) / d, (at.y - w.y) / d, this.pace(w));
      // A corner can be in the way, so nothing chases jam for ever.
      if (++w.chase > CHASE_TICKS) w.sweet = false;
      // Whatever it was doing before, it has to find its way again from here.
      w.at = Math.max(0, w.path.length - 1);
      if (this.room.cell(w.x, w.y) !== c) this.route(w);
      return true;
    }
    return false;
  }

  private notice(w: Wasp): void {
    for (const spot of this.placed.keys()) {
      const at = this.level.spots[spot];
      if (far(at.x - w.x, at.y - w.y) < SCOUT_SEES) w.seen.add(spot);
    }
  }

  private arrive(w: Wasp): void {
    // A queen comes back for more.
    const again = w.kind === 'queen' && w.slice >= 0 && this.count('cake') + this.count('dropped') > 0;
    if (!again) w.health = 0;
    if (w.slice >= 0) {
      this.slices[w.slice].is = 'stolen';
      this.slices[w.slice].x = w.x;
      this.slices[w.slice].y = w.y;
      w.slice = -1;
      this.happened.push({ is: 'stolen', x: w.x, y: w.y });
    }
    if (again) this.become(w, 'in');
    let places = 0;
    for (const spot of w.seen) {
      const it = this.placed.get(spot);
      const { fear, range } = it ? statsOf(it) : ITEMS.candle;
      if (fear === 0) continue;
      places++;
      this.scare(this.level.spots[spot], NEWS, Math.min(range, NEWS_REACH));
    }
    if (places > 0) this.happened.push({ is: 'told', x: w.x, y: w.y, places });
  }

  hurt(w: Wasp, damage: number, by: Placed | undefined): void {
    if (w.health <= 0) return;
    const { hide } = WASPS[w.kind];
    w.health -= Math.max(damage - hide, damage / 5);
    this.happened.push({ is: 'hit', x: w.x, y: w.y });
    if (w.health <= 0) this.kill(w, by, false);
  }

  private kill(w: Wasp, by: Placed | undefined, trapped: boolean): void {
    w.health = 0;
    this.killed++;
    if (by) by.kills++;
    const pay = Math.max(1, Math.round((WASPS[w.kind].pay * this.level.pay) / 100));
    this.crumbs += pay;
    this.happened.push({ is: 'death', x: w.x, y: w.y, wasp: w.kind, pay, trapped });
    this.letGo(w);
    // A shot can land after its gun was sold.
    this.scare(w, by ? statsOf(by).fear : 0, FEAR_REACH);
  }

  private letGo(w: Wasp): void {
    if (w.slice < 0) return;
    const s = this.slices[w.slice];
    s.is = 'dropped';
    s.x = w.x;
    s.y = w.y;
    w.slice = -1;
    this.changed = true;
    this.happened.push({ is: 'dropped', x: w.x, y: w.y });
  }

  // Power.

  /** Whether something electric can work now. */
  live(it: Placed): boolean {
    return it.on && !this.tripped;
  }

  /** The way something was last pointed. */
  facing(it: Placed): Point {
    return WAYS[it.way];
  }

  /** The most that everything switched on could use at once. */
  get demand(): number {
    let sum = 0;
    for (const it of this.placed.values()) if (it.on) sum += statsOf(it).watts;
    return sum;
  }

  private drawPower(): void {
    if (this.waking > 0 && --this.waking === 0) {
      this.tripped = false;
      this.changed = true;
      this.happened.push({ is: 'powered' });
    }
    this.used = 0;
    if (this.tripped) return;
    for (const it of this.placed.values()) if (it.busy) this.used += statsOf(it).watts;
    if (this.level.power === 0 || this.used <= this.level.power) {
      if (this.strain > 0) this.strain--;
      return;
    }
    if (this.strain++ === 0) this.happened.push({ is: 'strain' });
    if (this.strain < FUSE.warn) return;
    this.strain = 0;
    this.tripped = true;
    this.used = 0;
    this.changed = true;
    this.happened.push({ is: 'tripped' });
  }

  private bury(): void {
    let n = 0;
    for (const w of this.wasps) {
      if (w.health <= 0) continue;
      if (w.slice >= 0) {
        this.slices[w.slice].x = w.x;
        this.slices[w.slice].y = w.y;
      }
      this.wasps[n++] = w;
    }
    this.wasps.length = n;
  }

  // Defences.

  /** What it should go for, sticking with its last choice for a few ticks. */
  target(spot: number, it: Placed): Wasp | undefined {
    const { range } = statsOf(it);
    const seen = this.view(range, spot, it.kind === 'toaster');
    const at = this.level.spots[spot];
    const ok = (w: Wasp): boolean =>
      w.health > 0 && seen[this.room.cell(w.x, w.y)] === 1 && far(w.x - at.x, w.y - at.y) <= range;
    if ((this.tick + spot) % 6 !== 0) {
      const old = this.wasps.find((w) => w.id === it.target);
      if (old && ok(old)) return old;
      if (it.target < 0) return undefined;
    }
    let best: Wasp | undefined;
    let score = 0;
    for (const w of this.wasps) {
      if (!ok(w)) continue;
      let s = 1000 - far(w.x - at.x, w.y - at.y);
      // No sense wetting what is wet already.
      if (it.kind === 'spray') s -= w.wet;
      if (it.aim === 'strongest') s += w.health * 1000;
      if (it.aim === 'carrier' && w.slice >= 0) s += 1000;
      if (s <= score) continue;
      score = s;
      best = w;
    }
    it.target = best?.id ?? -1;
    return best;
  }

  private moveShots(): void {
    const { shots, room, level } = this;
    for (let i = shots.count - 1; i >= 0; i--) {
      const x = (shots.x[i] += shots.vx[i]);
      const y = (shots.y[i] += shots.vy[i]);
      const c = room.cell(x, y);
      let done = --shots.life[i] <= 0 || c < 0;
      if (shots.how[i] === LOB) {
        if (done) this.land(i, x, y);
      } else if (shots.how[i] === ROLL) {
        this.flatten(i, x, y);
        done ||= level.height[c] > shots.over[i];
        if (done && shots.back[i] > 0) {
          // Back the way it came, flattening afresh.
          shots.back[i] = 0;
          shots.vx[i] = -shots.vx[i];
          shots.vy[i] = -shots.vy[i];
          shots.life[i] = shots.full[i] - Math.max(0, shots.life[i]);
          shots.serial[i] = ++shots.fired;
          done = false;
        }
      } else if (!done) {
        const w = this.nearest(x, y, HIT, shots.hit[i]);
        if (w) done = this.strike(i, w);
        else done = level.height[c] > shots.over[i];
      }
      if (done) shots.remove(i);
    }
  }

  private land(i: number, x: number, y: number): void {
    const { shots } = this;
    const reach = shots.splash[i];
    this.happened.push({ is: 'burst', x, y, reach });
    const by = this.placed.get(shots.from[i]);
    for (const w of this.wasps) if (far(w.x - x, w.y - y) < reach) this.hurt(w, shots.damage[i], by);
    if (shots.burns[i] > 0) this.embers.push({ x, y, reach: reach * 0.8, from: shots.from[i], left: shots.burns[i] });
  }

  private flatten(i: number, x: number, y: number): void {
    const { shots } = this;
    const by = this.placed.get(shots.from[i]);
    for (const w of this.wasps) {
      if (w.health <= 0 || w.rolled === shots.serial[i] || far(w.x - x, w.y - y) > shots.splash[i]) continue;
      w.rolled = shots.serial[i];
      this.hurt(w, shots.damage[i], by);
    }
  }

  private burn(): void {
    const { embers } = this;
    let n = 0;
    for (const e of embers) {
      const by = this.placed.get(e.from);
      // Hide is no help against something that keeps on burning.
      for (const w of this.wasps) {
        if (w.health <= 0 || far(w.x - e.x, w.y - e.y) > e.reach) continue;
        w.health -= EMBER_DAMAGE;
        if (w.health <= 0) this.kill(w, by, false);
      }
      if (--e.left > 0) embers[n++] = e;
    }
    embers.length = n;
  }

  /** The closest living wasp to a place, if one is near enough, leaving one out. */
  private nearest(x: number, y: number, within: number, not: number): Wasp | undefined {
    const { room, head, next, wasps } = this;
    const reach = Math.ceil(within);
    let best: Wasp | undefined;
    let near = within;
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const n = room.cell(x + dx, y + dy);
        if (n < 0) continue;
        for (let k = head[n]; k >= 0; k = next[k]) {
          const w = wasps[k];
          const d = far(w.x - x, w.y - y);
          if (w.health <= 0 || d >= near || w.id === not) continue;
          near = d;
          best = w;
        }
      }
    }
    return best;
  }

  /** A shot hits a wasp. Returns true if that is the end of the shot. */
  private strike(i: number, w: Wasp): boolean {
    const { shots } = this;
    const v = far(shots.vx[i], shots.vy[i]);
    const { bold } = WASPS[w.kind];
    const fear = bold ? 0 : Math.min(1, this.danger[this.room.cell(w.x, w.y)] / DODGE_FEAR);
    // Draws a number only when it matters, so that calm levels are unchanged.
    if (fear > 0 && this.level.nerves > 0 && this.rng.next() * 100 < fear * this.level.nerves) {
      shots.hit[i] = w.id;
      const side = this.rng.next() < 0.5 ? DODGE : -DODGE;
      this.shove(w, (-shots.vy[i] / v) * side, (shots.vx[i] / v) * side);
      this.happened.push({ is: 'dodged', x: w.x, y: w.y });
      return false;
    }
    this.shove(w, (shots.vx[i] / v) * shots.push[i], (shots.vy[i] / v) * shots.push[i]);
    this.hurt(w, shots.damage[i], this.placed.get(shots.from[i]));
    shots.hit[i] = w.id;
    if (shots.loose[i] > 0 && w.health > 0 && w.slice >= 0) {
      this.letGo(w);
      this.become(w, 'in');
    }
    for (let k = 0; k < shots.chips[i]; k++) {
      const side = ((k * 2) / (shots.chips[i] - 1) - 1) * 0.6;
      const dx = shots.vx[i] - shots.vy[i] * side;
      const dy = shots.vy[i] + shots.vx[i] * side;
      const [from, over] = [shots.from[i], shots.over[i]];
      if (shots.fire(shots.x[i], shots.y[i], dx, dy, 16, { ...PLAIN, damage: CHIP_DAMAGE, from, over }))
        shots.hit[shots.count - 1] = w.id;
    }
    if (shots.bounce[i]-- <= 0) return true;
    const to = this.nearest(shots.x[i], shots.y[i], BOUNCE_REACH, w.id);
    if (!to) return true;
    const d = far(to.x - shots.x[i], to.y - shots.y[i]) || 1;
    shots.vx[i] = ((to.x - shots.x[i]) / d) * v;
    shots.vy[i] = ((to.y - shots.y[i]) / d) * v;
    shots.life[i] = 16;
    return false;
  }

  /** Knocks a wasp about. It flies on from wherever it ends up. */
  private shove(w: Wasp, vx: number, vy: number): void {
    const { weight } = WASPS[w.kind];
    w.vx += vx / weight;
    w.vy += vy / weight;
    const v = far(w.vx, w.vy);
    if (v <= MOST_SHOVE) return;
    w.vx *= MOST_SHOVE / v;
    w.vy *= MOST_SHOVE / v;
  }

  /** Every bit of state that can affect what happens next. */
  hash(): string {
    const h = new StateHash();
    h.words([this.tick, this.wave, this.crumbs, this.killed, this.nextId, this.since, this.rng.state]);
    h.words([PHASES.indexOf(this.phase), this.stale, this.changed ? 1 : 0, this.lastPlan]);
    h.words(this.spawned);
    h.numbers(this.danger);
    h.numbers(this.smell);
    h.words(this.cost);
    h.words(this.food);
    h.words(this.home);
    if (this.hasBold) for (const a of [this.boldCost, this.boldFood, this.boldHome]) h.words(a);
    if (this.hasQueen) h.words(this.lot);
    h.words([this.used, this.strain, this.tripped ? 1 : 0, this.waking, this.shots.fired]);
    if (this.steam.any) h.numbers(this.steam.thick);
    for (const e of this.embers) h.numbers([e.x, e.y, e.reach, e.from, e.left]);
    for (const s of this.slices) h.numbers([STATES.indexOf(s.is), s.x, s.y]);
    for (const w of this.wasps) {
      h.words([
        w.id,
        WASP_KINDS.indexOf(w.kind),
        DOINGS.indexOf(w.doing),
        w.slice,
        w.at,
        w.wait,
        w.sweet ? 1 : 0,
        w.chase,
        w.wet,
        w.flee,
        w.held,
        w.brace,
        w.braced,
        w.rolled,
      ]);
      h.numbers([w.x, w.y, w.vx, w.vy, w.health, w.lane.x, w.lane.y, w.heat, w.sway.x, w.sway.y]);
      h.words(w.path);
      h.words([...w.seen]);
    }
    for (const [spot, it] of this.placed) {
      h.words([
        spot,
        KINDS.indexOf(it.kind),
        AIMS.indexOf(it.aim),
        it.reload,
        it.target,
        it.windup,
        it.held,
        it.kills,
        it.tier,
        it.spent,
        it.way,
        it.on ? 1 : 0,
        it.busy ? 1 : 0,
      ]);
      h.numbers([it.hx, it.hy]);
    }
    const { shots } = this;
    h.word(shots.count);
    for (const a of shots.parts) h.numbers(a, shots.count);
    return h.digest();
  }
}

const PHASES: readonly Phase[] = ['build', 'wave', 'won', 'lost'];
const STATES: readonly Slice['is'][] = ['cake', 'dropped', 'carried', 'stolen'];
