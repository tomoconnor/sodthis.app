import { StateHash } from '@sodthis/sim-core';
import { Sweeper, sweepRadius, type Pose } from './blade';
import {
  BRAKE_ACCEL,
  DRIVE_ACCEL,
  DT,
  LOAD_DRAG,
  LOAD_TURN_DRAG,
  MAGNET_TICKS,
  PARK_SPEED,
  PARK_TICKS,
  PAY_TICKS,
  REVERSE_SPEED,
  STICK_MAX,
  SUBSTEP,
  TOPPLE_PASSES,
  TURN_ACCEL,
  TURN_DRIVE,
  TURN_GAIN,
  TURN_RATE,
} from './constants';
import { Field } from './field';
import { Rng } from './rng';
import { bladeWidths, dozerRadius, flood, groundHeights, solidCells } from './terrain';
import { inRect, type DozerStats, type Input, type Level } from './types';

export const SNAPSHOT_VERSION = 2;

/** Plain JSON. Everything that can affect what happens next. */
export interface Snapshot {
  readonly version: number;
  readonly level: string;
  readonly tick: number;
  readonly rng: number;
  readonly money: number;
  readonly sold: number[];
  readonly paid: number[];
  /** The tick each pad was bought on, or 0. */
  readonly boughtAt: number[];
  readonly parked: { readonly pad: number; readonly ticks: number };
  readonly dozer: { x: number; z: number; hx: number; hz: number; speed: number; spin: number; lifted: boolean };
  /** Per type: [cell, count, cell, count, ...] for cells that are not empty. */
  readonly gems: number[][];
  readonly active: number[];
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const approach = (v: number, to: number, by: number): number => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

export class Sim {
  readonly field: Field;
  readonly rng: Rng;
  tick = 0;
  /** Coins put into each pad so far. */
  readonly paid: number[];
  readonly owned: boolean[];
  /** The tick each pad was bought on, or 0. */
  readonly boughtAt: number[];
  readonly gateOpen: boolean[];
  private reachKey = '-';
  private reach: Uint8Array = new Uint8Array(0);
  stats: DozerStats;
  /** How many of each type the level began with. */
  readonly started: readonly number[];

  x: number;
  z: number;
  hx = 0;
  hz = -1;
  speed = 0;
  spin = 0;
  lifted = false;
  /** Weight against the blade, measured at the start of the tick. */
  load = 0;
  /** True when gems or a wall stopped the dozer in the last tick. */
  blocked = false;

  parkedPad = -1;
  parkedTicks = 0;
  /** Pads completed in the last tick. */
  readonly bought: number[] = [];

  private readonly sweeper: Sweeper;
  private readonly widths: number[];

  constructor(readonly level: Level) {
    this.rng = new Rng(level.seed);
    this.widths = bladeWidths(level);
    this.gateOpen = level.gates.map(() => false);
    this.paid = level.pads.map(() => 0);
    this.owned = level.pads.map(() => false);
    this.boughtAt = level.pads.map(() => 0);
    this.stats = { ...level.dozer };
    this.x = level.start.x;
    this.z = level.start.z;
    const solid = solidCells(level, this.gateOpen);
    this.field = new Field(
      level.w,
      level.h,
      level.gems,
      solid,
      groundHeights(solid, level.w, level.h, this.widths),
      this.rng,
    );
    level.pits.forEach((p, i) => {
      if (!p.closed) this.openPit(i);
    });
    this.sweeper = new Sweeper(this.field, this.rng);
    this.layHeaps();
    this.started = this.field.remaining().map((n, t) => n + this.field.sold[t]);
    this.sweeper.occupy(this.pose(), this.stats, false);
  }

  pose(): Pose {
    return { x: this.x, z: this.z, hx: this.hx, hz: this.hz };
  }

  get money(): number {
    return this.field.money;
  }

  /** True once the last thing on the list has been bought. Play can carry on. */
  get finished(): boolean {
    return this.level.pads.some((p, i) => p.buy.kind === 'finish' && this.owned[i]);
  }

  /** Whether every gate between the start and a place has been opened. For the display only. */
  reachable(r: { readonly x: number; readonly z: number }): boolean {
    const { w } = this.level;
    if (this.reachKey !== this.gateOpen.join()) {
      this.reachKey = this.gateOpen.join();
      const free = this.field.solid.map((v) => 1 - v);
      this.reach = flood(free, w, Math.floor(this.level.start.z) * w + Math.floor(this.level.start.x));
    }
    return this.reach[r.z * w + r.x] === 1;
  }

  private openPit(i: number): void {
    const p = this.level.pits[i];
    for (let z = p.z; z < p.z + p.d; z++)
      for (let x = p.x; x < p.x + p.w; x++) this.field.openPit(z * this.level.w + x);
  }

  private layHeaps(): void {
    const { field, level } = this;
    for (const heap of level.heaps) {
      const r = heap.radius;
      for (let z = Math.max(0, Math.floor(heap.z - r)); z <= Math.min(level.h - 1, heap.z + r); z++) {
        for (let x = Math.max(0, Math.floor(heap.x - r)); x <= Math.min(level.w - 1, heap.x + r); x++) {
          const c = z * level.w + x;
          if (field.solid[c] || field.pit[c]) continue;
          const dx = x + 0.5 - heap.x;
          const dz = z + 0.5 - heap.z;
          const edge = r - Math.sqrt(dx * dx + dz * dz);
          if (edge <= 0) continue;
          const n = Math.min(heap.height, Math.floor(edge * 0.8 + this.rng.below(256) / 256));
          if (n > 0) field.put(c, heap.gem, n);
        }
      }
    }
    // Let the heaps slide off the edges and find their shape before play starts.
    for (let i = 0; field.activeCount > 0 && i < 5000; i++) field.collapse(i);
    field.log.count = 0;
  }

  step(input: Input): void {
    this.tick++;
    this.field.log.count = 0;
    this.bought.length = 0;
    this.pay();
    this.drive(input);
    if (this.stats.magnet > 0 && this.speed > 1 && this.tick % MAGNET_TICKS === 0)
      this.sweeper.attract(this.pose(), this.stats);
    for (let i = 0; i < TOPPLE_PASSES; i++) this.field.collapse(this.tick * TOPPLE_PASSES + i);
  }

  /** The pad under the dozer that is still for sale, or -1. */
  padHere(): number {
    return this.level.pads.findIndex((p, i) => !this.owned[i] && inRect(p, this.x, this.z));
  }

  private pay(): void {
    const pad = Math.abs(this.speed) < PARK_SPEED ? this.padHere() : -1;
    this.parkedTicks = pad >= 0 && pad === this.parkedPad ? this.parkedTicks + 1 : 0;
    this.parkedPad = pad;
    if (pad < 0 || this.parkedTicks < PARK_TICKS) return;
    const { price } = this.level.pads[pad];
    const n = Math.min(this.field.money, Math.ceil(price / PAY_TICKS), price - this.paid[pad]);
    this.field.money -= n;
    this.paid[pad] += n;
    if (this.paid[pad] < price) return;
    this.apply(pad);
    this.boughtAt[pad] = this.tick;
    this.bought.push(pad);
    const { kind } = this.level.pads[pad].buy;
    if (kind === 'gate') this.shapeGround();
    if (kind === 'gate' || kind === 'pit') this.field.wakeAll();
  }

  private apply(pad: number): void {
    this.owned[pad] = true;
    const { buy } = this.level.pads[pad];
    if (buy.kind === 'gate') this.gateOpen[buy.gate] = true;
    else if (buy.kind === 'pit') this.openPit(buy.pit);
    else if (buy.kind === 'dozer') {
      // Never a step back, whatever order things are bought in.
      const better: { -readonly [K in keyof DozerStats]: number } = { ...this.stats };
      for (const k of Object.keys(buy.stats) as (keyof DozerStats)[])
        better[k] = Math.max(better[k], buy.stats[k] ?? 0);
      this.stats = better;
    }
  }

  private shapeGround(): void {
    const { w, h } = this.level;
    this.field.solid = solidCells(this.level, this.gateOpen);
    this.field.ground = groundHeights(this.field.solid, w, h, this.widths);
  }

  private drive(input: Input): void {
    const { stats, sweeper } = this;
    this.load = sweeper.load(this.pose(), stats);
    const strain = Math.min(1, this.load / stats.power);
    // Past what the engine can manage, the blade cannot hold as high a heap.
    const hold =
      this.load <= stats.power ? stats.height : Math.max(1, Math.floor((stats.height * stats.power) / this.load));

    let sx = clamp(input.x, -STICK_MAX, STICK_MAX) / STICK_MAX;
    let sz = clamp(input.z, -STICK_MAX, STICK_MAX) / STICK_MAX;
    let push = Math.sqrt(sx * sx + sz * sz);
    let speedTo = 0;
    let spinTo = 0;
    let along = 0;
    if (push > 0) {
      sx /= push;
      sz /= push;
      push = Math.min(1, push);
      along = sx * this.hx + sz * this.hz;
      const across = this.hx * sz - this.hz * sx;
      const error = along >= 0 ? across : across >= 0 ? 1 : -1;
      const turnRate = TURN_RATE * (1 - LOAD_TURN_DRAG * strain);
      spinTo = clamp(error * TURN_GAIN, -turnRate, turnRate);
      const top = stats.speed * push;
      // Pulling back swings round with the blade down, so the load comes too. It only backs up if already jammed.
      if (this.speed < 0 && along < -0.2) {
        speedTo = -top * REVERSE_SPEED;
        spinTo *= 0.25;
      } else speedTo = top * Math.max(0, TURN_DRIVE + (1 - TURN_DRIVE) * along) * (1 - LOAD_DRAG * strain);
    }
    const slowing = Math.abs(speedTo) < Math.abs(this.speed) || speedTo * this.speed < 0;
    this.speed = approach(this.speed, speedTo, (slowing ? BRAKE_ACCEL : DRIVE_ACCEL / (1 + strain)) * DT);
    this.spin = approach(this.spin, spinTo, (TURN_ACCEL / (1 + 0.5 * strain)) * DT);
    this.lifted = this.speed < 0;

    this.blocked = false;
    const reach = sweepRadius(stats);
    const steps = Math.max(1, Math.ceil(((Math.abs(this.speed) + Math.abs(this.spin) * reach) * DT) / SUBSTEP));
    const move = (this.speed * DT) / steps;
    const turn = (this.spin * DT) / steps;
    let travelled = 0;
    let jammed = false;
    for (let i = 0; i < steps; i++) {
      const from = this.pose();
      const moved =
        this.nudge(from, move, turn, hold) ||
        (turn !== 0 && move !== 0 && (this.nudge(from, move, 0, hold) || this.nudge(from, 0, turn, hold)));
      if (!moved) {
        this.blocked = true;
        jammed = true;
        break;
      }
      travelled += (this.x - from.x) * this.hx + (this.z - from.z) * this.hz;
    }
    // Hitting something takes the speed off.
    if (Math.abs(travelled) < Math.abs(move * steps) * 0.98) {
      this.blocked = true;
      this.speed = travelled / DT;
    }
    // Gems packed too tight to turn in: lift the blade and back out, if that is where the stick points.
    if (jammed && along < -0.2) this.speed = -1;
    sweeper.occupy(this.pose(), stats, this.lifted);
  }

  /** Tries to move and turn a little, clearing gems out of the way. Changes nothing if they will not fit. */
  private nudge(from: Pose, move: number, turn: number, hold: number): boolean {
    // Close to a rotation for a small angle; scaling back to length one keeps it exact enough and avoids sin and cos.
    let hx = from.hx - from.hz * turn;
    let hz = from.hz + from.hx * turn;
    const len = Math.sqrt(hx * hx + hz * hz);
    hx /= len;
    hz /= len;
    const at = this.clear(from.x + hx * move, from.z + hz * move, from);
    const pose = { x: at.x, z: at.z, hx, hz };
    if (!this.sweeper.sweep(from, pose, this.stats, this.lifted, hold, turn, this.tick)) return false;
    this.x = pose.x;
    this.z = pose.z;
    this.hx = hx;
    this.hz = hz;
    return true;
  }

  /** Slides a position out of any wall or locked gate. Goes back to `from` if it cannot. */
  private clear(x: number, z: number, from: { x: number; z: number }): { x: number; z: number } {
    const r = dozerRadius(this.stats.width);
    for (let i = 0; i < 6; i++) {
      const hit = this.deepest(x, z, r);
      if (hit.depth <= 1e-9) return { x, z };
      x += hit.nx * hit.depth;
      z += hit.nz * hit.depth;
    }
    const left = this.deepest(x, z, r).depth;
    // A wider blade bought beside a wall can start out overlapping: accept anything that is no worse.
    return left <= Math.max(0.02, this.deepest(from.x, from.z, r).depth) ? { x, z } : { x: from.x, z: from.z };
  }

  private deepest(x: number, z: number, r: number): { depth: number; nx: number; nz: number } {
    const { w, h, solid } = this.field;
    let best = r * r;
    let bx = 0;
    let bz = 0;
    const x0 = Math.max(0, Math.floor(x - r));
    const x1 = Math.min(w - 1, Math.floor(x + r));
    const z1 = Math.min(h - 1, Math.floor(z + r));
    for (let cz = Math.max(0, Math.floor(z - r)); cz <= z1; cz++) {
      const dz = z - clamp(z, cz, cz + 1);
      for (let cx = x0; cx <= x1; cx++) {
        if (!solid[cz * w + cx]) continue;
        const dx = x - clamp(x, cx, cx + 1);
        const d = dx * dx + dz * dz;
        if (d >= best) continue;
        best = d;
        bx = dx;
        bz = dz;
      }
    }
    const d = Math.sqrt(best);
    return d === 0 || d >= r ? { depth: 0, nx: 0, nz: 0 } : { depth: r - d, nx: bx / d, nz: bz / d };
  }

  snapshot(): Snapshot {
    const { field } = this;
    return {
      version: SNAPSHOT_VERSION,
      level: this.level.id,
      tick: this.tick,
      rng: this.rng.state,
      money: field.money,
      sold: [...field.sold],
      paid: [...this.paid],
      boughtAt: [...this.boughtAt],
      parked: { pad: this.parkedPad, ticks: this.parkedTicks },
      dozer: {
        x: this.x,
        z: this.z,
        hx: this.hx,
        hz: this.hz,
        speed: this.speed,
        spin: this.spin,
        lifted: this.lifted,
      },
      gems: field.counts.map((a) => {
        const out: number[] = [];
        a.forEach((n, c) => {
          if (n > 0) out.push(c, n);
        });
        return out;
      }),
      active: field.activeCells(),
    };
  }

  /** Rebuilds a sim from a snapshot. Throws if it does not belong to this level or the gems do not add up. */
  static restore(level: Level, s: Snapshot): Sim {
    if (s.version !== SNAPSHOT_VERSION) throw new Error(`Snapshot version ${s.version} is not supported`);
    if (s.level !== level.id) throw new Error(`Snapshot is for level "${s.level}"`);
    const sim = new Sim(level);
    const { field } = sim;
    const cells = level.w * level.h;
    const whole = (v: number, max: number): boolean => Number.isInteger(v) && v >= 0 && v <= max;
    const check = (ok: boolean, what: string): void => {
      if (!ok) throw new Error(`Snapshot has bad ${what}`);
    };
    check(s.gems.length === level.gems.length && s.sold.length === level.gems.length, 'gem types');
    check(s.paid.length === level.pads.length && s.boughtAt?.length === level.pads.length, 'pads');
    check(whole(s.tick, 2 ** 40) && whole(s.rng, 0xffffffff) && whole(s.money, 2 ** 50), 'numbers');
    check(whole(s.parked.ticks, 2 ** 40) && s.parked.pad >= -1 && s.parked.pad < level.pads.length, 'parking');

    s.paid.forEach((n, i) => {
      check(whole(n, level.pads[i].price), 'payments');
      sim.paid[i] = n;
      check(whole(s.boughtAt[i], s.tick) && s.boughtAt[i] > 0 === (n === level.pads[i].price), 'purchase times');
      sim.boughtAt[i] = s.boughtAt[i];
      if (n === level.pads[i].price) sim.apply(i);
    });
    sim.shapeGround();

    for (const a of field.counts) a.fill(0);
    field.total.fill(0);
    s.gems.forEach((list, t) => {
      let sum = s.sold[t];
      check(whole(sum, 2 ** 40) && list.length % 2 === 0, 'gems');
      for (let i = 0; i < list.length; i += 2) {
        const c = list[i];
        check(whole(c, cells - 1) && whole(list[i + 1], 0xffff) && !field.solid[c] && !field.pit[c], 'gems');
        field.counts[t][c] += list[i + 1];
        field.total[c] += list[i + 1];
        sum += list[i + 1];
      }
      check(sum === sim.started[t], 'gem count');
      field.sold[t] = s.sold[t];
    });
    check(new Set(s.active).size === s.active.length && s.active.every((c) => whole(c, cells - 1)), 'active cells');
    field.money = s.money;

    const d = s.dozer;
    check([d.x, d.z, d.hx, d.hz, d.speed, d.spin].every(Number.isFinite), 'dozer');
    check(
      d.x > 0 && d.x < level.w && d.z > 0 && d.z < level.h && !field.solid[Math.floor(d.z) * level.w + Math.floor(d.x)],
      'dozer',
    );
    check(Math.abs(d.hx * d.hx + d.hz * d.hz - 1) < 1e-6, 'heading');
    sim.x = d.x;
    sim.z = d.z;
    sim.hx = d.hx;
    sim.hz = d.hz;
    sim.speed = d.speed;
    sim.spin = d.spin;
    sim.lifted = d.lifted === true;
    sim.tick = s.tick;
    sim.rng.state = s.rng;
    sim.parkedPad = s.parked.pad;
    sim.parkedTicks = s.parked.ticks;
    sim.sweeper.occupy(sim.pose(), sim.stats, sim.lifted, false);
    field.setActive(s.active);
    return sim;
  }

  hash(): string {
    const h = new StateHash();
    const { field } = this;
    h.number(this.tick);
    h.word(this.rng.state);
    h.number(field.money);
    for (const v of [this.x, this.z, this.hx, this.hz, this.speed, this.spin]) h.number(v);
    h.words([this.lifted ? 1 : 0, this.parkedPad, this.parkedTicks]);
    for (const n of field.sold) h.number(n);
    for (const n of this.paid) h.number(n);
    for (const n of this.boughtAt) h.number(n);
    for (const a of field.counts) h.words(a);
    h.words(field.activeCells());
    return h.digest();
  }
}
