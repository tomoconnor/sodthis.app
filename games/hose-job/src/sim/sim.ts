import { StateHash } from '@sodthis/sim-core';
import { aimVelocity, clampAim, quantise } from './aim';
import {
  BALL_RADIUS as R,
  BALL_SPEED,
  FULL,
  LAUNCH_INTERVAL,
  MAX_BALLS,
  MAX_BALL_AGE,
  MAX_BOUNCES,
  MIN_SLOPE,
  PICKUP_RADIUS,
  SUB,
  WATER_PER_BRICK,
} from './constants';
import { Geometry, type Shape } from './geometry';
import { Rng } from './rng';
import type { BrickDef, LevelDef, Phase, SimListener } from './types';
import { Water } from './water';

export interface Ball {
  x: number;
  y: number;
  /** Position at the start of the tick, for drawing between ticks. */
  px: number;
  py: number;
  vx: number;
  vy: number;
  age: number;
  /** While piercing: the brick its centre is inside, or -1. */
  inside: number;
  /** Bit i is set once it has been split by pickup i. */
  splitBy: number;
}

/** 0 waiting, 1 in effect for this volley, 2 gone. */
export type PickupState = 0 | 1 | 2;

/** Everything that can change during play. */
export interface Snapshot {
  readonly tick: number;
  readonly rng: number;
  readonly phase: Phase;
  readonly volleysLeft: number;
  readonly aim: number;
  readonly toLaunch: number;
  readonly launchWait: number;
  readonly hp: Int32Array;
  readonly pickups: readonly PickupState[];
  readonly balls: readonly Ball[];
  readonly vol: Uint16Array;
  readonly falling: Uint8Array;
  readonly drained: number;
  readonly used: number;
  readonly waterActive: boolean;
}

const FLAT = MIN_SLOPE * BALL_SPEED;
const FLAT_VX = quantise(BALL_SPEED * Math.sqrt(1 - MIN_SLOPE * MIN_SLOPE));
/** Rotation of a split-off ball, about 16 degrees: 7² + 24² = 25². */
const SPLIT_COS = 24 / 25;
const SPLIT_SIN = 7 / 25;

export const breakable = (b: BrickDef): boolean => b.kind === 'brick' || b.kind === 'door' || b.kind === 'bomb';

const shapeOf = (b: BrickDef): Shape => b.pass ?? b.corner ?? 'full';

/** Whether a deflector filling `corner` covers the water cell (i, j) of its brick. */
function deflectorFills(corner: string, i: number, j: number): boolean {
  const across = corner.endsWith('w') ? i : SUB - 1 - i;
  const down = corner.startsWith('s') ? SUB - 1 - j : j;
  return across + down < SUB;
}

/**
 * The whole game state and its rules. The same level and the same calls in the
 * same order always give the same state. While aiming, time does not pass.
 */
export class Sim {
  tick = 0;
  phase: Phase = 'aim';
  volleysLeft: number;
  aim = 0;
  toLaunch = 0;
  readonly hp: Int32Array;
  readonly pickups: PickupState[];
  balls: Ball[] = [];
  readonly water: Water;
  readonly totalWater: number;
  /** Brick index for each board cell, or -1. Broken bricks stay listed; check `hp`. */
  readonly brickAt: Int16Array;
  listener: SimListener = {};

  private launchWait = 0;
  private readonly rng: Rng;
  private solidGeometry: Geometry | null = null;
  private pierceGeometry: Geometry | null = null;

  constructor(readonly level: LevelDef) {
    const { cols, rows, bricks, tanks, fire } = level;
    this.volleysLeft = level.volleys;
    this.rng = new Rng(level.seed);
    this.hp = Int32Array.from(bricks, (b) => b.hp);
    this.pickups = level.pickups.map(() => 0);
    this.brickAt = new Int16Array(cols * rows).fill(-1);
    this.water = new Water(
      cols * SUB,
      rows * SUB,
      { x: fire.x * SUB, y: fire.y * SUB, w: fire.w * SUB, h: fire.h * SUB },
      fire.need,
    );
    bricks.forEach((b, i) => {
      for (let y = b.y; y < b.y + b.h; y++) this.brickAt.fill(i, y * cols + b.x, y * cols + b.x + b.w);
    });
    this.syncSolid();
    for (const t of tanks) {
      for (let y = t.y * SUB; y < (t.y + t.h) * SUB; y++) {
        this.water.vol.fill(FULL, y * cols * SUB + t.x * SUB, y * cols * SUB + (t.x + t.w) * SUB);
      }
    }
    this.totalWater = tanks.reduce((sum, t) => sum + t.w * t.h * WATER_PER_BRICK, 0);
  }

  /** False once a brick has been broken. Unbreakable kinds always stand. */
  stands(i: number): boolean {
    return this.hp[i] > 0 || !breakable(this.level.bricks[i]);
  }

  /** True when nothing is moving, so stepping would do nothing. */
  get idle(): boolean {
    return this.balls.length === 0 && this.toLaunch === 0 && !this.water.active;
  }

  get over(): boolean {
    return this.phase === 'won' || this.phase === 'lost';
  }

  effect(kind: 'pierce' | 'double'): boolean {
    return this.level.pickups.some((p, i) => p.kind === kind && this.pickups[i] === 1);
  }

  /** Starts a volley. */
  fire(aim: number): boolean {
    if (this.phase !== 'aim') return false;
    this.aim = clampAim(aim);
    this.phase = 'volley';
    this.volleysLeft--;
    this.toLaunch = this.level.balls;
    this.launchWait = 0;
    return true;
  }

  /** Spends every ball at once, including those not launched yet. */
  recall(): boolean {
    if (this.phase !== 'volley' || (this.balls.length === 0 && this.toLaunch === 0)) return false;
    this.balls = [];
    this.toLaunch = 0;
    return true;
  }

  step(): void {
    if (this.phase === 'aim' || (this.over && this.idle)) return;
    this.tick++;
    this.launch();
    this.moveBalls();
    this.water.step();
    this.judge();
  }

  private judge(): void {
    if (this.phase !== 'volley') return;
    const { need } = this.level.fire;
    if (this.water.used >= need) this.phase = 'won';
    else if (this.totalWater - this.water.drained < need) this.phase = 'lost';
    else if (this.idle) {
      this.pickups.forEach((p, i) => {
        if (p === 1) this.pickups[i] = 2;
      });
      this.phase = this.volleysLeft > 0 ? 'aim' : 'lost';
    }
  }

  private launch(): void {
    if (this.toLaunch === 0) return;
    if (this.launchWait > 0) {
      this.launchWait--;
      return;
    }
    const { x, y } = this.level.launcher;
    this.launchWait = LAUNCH_INTERVAL - 1;
    this.toLaunch--;
    this.addBall({ x, y, px: x, py: y, ...aimVelocity(this.aim), age: 0, inside: -1, splitBy: 0 });
  }

  /** The only way to put a ball in play. Ignored when the board is full. */
  addBall(ball: Ball): void {
    if (this.balls.length < MAX_BALLS) this.balls.push(ball);
  }

  // Balls

  private get geometry(): Geometry {
    return (this.solidGeometry ??= this.outline(false));
  }

  private outline(piercing: boolean): Geometry {
    const { cols, rows, bricks } = this.level;
    return new Geometry(cols, rows, (x, y) => {
      const i = this.brickAt[y * cols + x];
      return i < 0 || !this.stands(i) || (piercing && breakable(bricks[i])) ? 'empty' : shapeOf(bricks[i]);
    });
  }

  private moveBalls(): void {
    // Balls split off during this loop start moving on the next tick.
    const count = this.balls.length;
    for (let i = 0; i < count; i++) this.moveBall(this.balls[i]);
    this.balls = this.balls.filter((b) => b.y <= this.level.rows + R && b.age < MAX_BALL_AGE);
  }

  private moveBall(b: Ball): void {
    b.px = b.x;
    b.py = b.y;
    b.age++;
    let left = 1;
    for (let n = 0; n < MAX_BOUNCES && left > 0; n++) {
      const piercing = this.effect('pierce');
      const geometry = piercing ? (this.pierceGeometry ??= this.outline(true)) : this.geometry;
      const t = geometry.sweep(b.x, b.y, b.vx, b.vy, R, left);
      const go = t < 0 ? left : t;
      const x = b.x + b.vx * go;
      const y = b.y + b.vy * go;
      if (piercing) this.pierce(b, x, y);
      this.collect(b, x, y);
      b.x = x;
      b.y = y;
      if (t < 0) return;
      left -= t;
      // Picked up pierce on the way here: look again, as this brick may no longer be in the way.
      if (piercing !== this.effect('pierce')) continue;
      this.bounce(b, geometry);
      if (b.y > this.level.rows + R) return;
    }
  }

  /** Reflects off everything touched at this instant. Each reflection is one hit. */
  private bounce(b: Ball, geometry: Geometry): void {
    const { cols, rows } = this.level;
    for (const c of geometry.contacts) {
      const into = b.vx * c.nx + b.vy * c.ny;
      // Already turned away by an earlier contact, such as the face this corner ends.
      if (into >= 0) continue;
      if (c.diagonal) {
        const swap = c.nx * c.ny > 0 ? -1 : 1;
        [b.vx, b.vy] = [swap * b.vy, swap * b.vx];
      } else if (c.nx === 0) b.vy = -b.vy;
      else if (c.ny === 0) b.vx = -b.vx;
      else this.setDirection(b, b.vx - 2 * into * c.nx, b.vy - 2 * into * c.ny);
      if (c.cellX >= 0 && c.cellX < cols && c.cellY >= 0 && c.cellY < rows) {
        const brick = this.brickAt[c.cellY * cols + c.cellX];
        if (brick >= 0) this.hit(brick, b.x - c.nx * R, b.y - c.ny * R);
      }
    }
    if (Math.abs(b.vy) < FLAT) {
      const down = b.vy === 0 ? this.rng.sign() : Math.sign(b.vy);
      b.vx = Math.sign(b.vx) * FLAT_VX;
      b.vy = down * quantise(FLAT);
    }
  }

  private setDirection(b: Ball, vx: number, vy: number): void {
    const scale = BALL_SPEED / Math.sqrt(vx * vx + vy * vy);
    b.vx = quantise(vx * scale);
    b.vy = quantise(vy * scale);
  }

  private hit(brick: number, x: number, y: number): void {
    if (!breakable(this.level.bricks[brick])) this.listener.clank?.();
    else if (this.hp[brick] > 0) {
      this.damage(brick, this.effect('double') ? 2 : 1);
      this.listener.hit?.(brick, x, y);
    }
  }

  private damage(first: number, amount: number): void {
    const { bricks, cols, rows } = this.level;
    const queue: [number, number][] = [[first, amount]];
    for (const [i, hurt] of queue) {
      if (!breakable(bricks[i]) || this.hp[i] === 0) continue;
      this.hp[i] = Math.max(0, this.hp[i] - hurt);
      if (this.hp[i] > 0) continue;
      this.open(i);
      if (bricks[i].kind !== 'bomb') continue;
      const { x, y, w, h, blast } = bricks[i];
      const near = new Set<number>();
      for (let cy = Math.max(0, y - 1); cy < Math.min(rows, y + h + 1); cy++) {
        for (let cx = Math.max(0, x - 1); cx < Math.min(cols, x + w + 1); cx++) near.add(this.brickAt[cy * cols + cx]);
      }
      for (const j of near) if (j >= 0 && j !== i) queue.push([j, blast]);
    }
  }

  /** Opens a broken brick's cells to balls and water at once. */
  private open(i: number): void {
    const { x, y, w, h } = this.level.bricks[i];
    const { solid, w: width } = this.water;
    for (let cy = y * SUB; cy < (y + h) * SUB; cy++) solid.fill(0, cy * width + x * SUB, cy * width + (x + w) * SUB);
    this.solidGeometry = null;
    this.water.wake();
    this.listener.broke?.(i);
  }

  /** Damages each breakable brick the ball's centre enters on the way to (x, y). */
  private pierce(b: Ball, x: number, y: number): void {
    const { cols, rows } = this.level;
    const dx = x - b.x;
    const dy = y - b.y;
    let cx = Math.floor(b.x);
    let cy = Math.floor(b.y);
    const endX = Math.floor(x);
    const endY = Math.floor(y);
    for (;;) {
      const on = cx >= 0 && cx < cols && cy >= 0 && cy < rows;
      const brick = on ? this.brickAt[cy * cols + cx] : -1;
      if (brick !== b.inside) {
        b.inside = brick;
        if (brick >= 0) this.hit(brick, b.x, b.y);
      }
      if (cx === endX && cy === endY) return;
      const tx = cx === endX ? Infinity : ((dx > 0 ? cx + 1 : cx) - b.x) / dx;
      const ty = cy === endY ? Infinity : ((dy > 0 ? cy + 1 : cy) - b.y) / dy;
      if (tx <= ty) cx += dx > 0 ? 1 : -1;
      else cy += dy > 0 ? 1 : -1;
    }
  }

  private collect(b: Ball, x: number, y: number): void {
    const { pickups } = this.level;
    for (let i = 0; i < pickups.length; i++) {
      if (this.pickups[i] === 2) continue;
      const p = pickups[i];
      const dx = x - b.x;
      const dy = y - b.y;
      const len2 = dx * dx + dy * dy;
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - b.x) * dx + (p.y - b.y) * dy) / len2));
      const ox = b.x + dx * t - p.x;
      const oy = b.y + dy * t - p.y;
      if (ox * ox + oy * oy > (R + PICKUP_RADIUS) ** 2) continue;
      if (this.pickups[i] === 0) {
        this.pickups[i] = 1;
        this.listener.pickup?.(i);
      }
      if (p.kind !== 'split' || b.splitBy & (1 << i)) continue;
      b.splitBy |= 1 << i;
      const side = this.rng.sign() * SPLIT_SIN;
      const twin = { ...b, x, y, px: x, py: y };
      this.setDirection(twin, b.vx * SPLIT_COS - b.vy * side, b.vx * side + b.vy * SPLIT_COS);
      this.addBall(twin);
    }
  }

  /** The path of a shot up to its first bounce and `tail` beyond it. */
  preview(aim: number, tail = 2): { x: number; y: number }[] {
    const { x, y } = this.level.launcher;
    const ball: Ball = { x, y, px: x, py: y, ...aimVelocity(clampAim(aim)), age: 0, inside: -1, splitBy: 0 };
    const path = [{ x, y }];
    const far = (this.level.cols + this.level.rows) / BALL_SPEED;
    for (const limit of [far, tail / BALL_SPEED]) {
      const t = this.geometry.sweep(ball.x, ball.y, ball.vx, ball.vy, R, limit);
      const go = t < 0 ? limit : t;
      ball.x += ball.vx * go;
      ball.y += ball.vy * go;
      path.push({ x: ball.x, y: ball.y });
      if (t < 0) break;
      for (const c of this.geometry.contacts) {
        const into = ball.vx * c.nx + ball.vy * c.ny;
        if (into >= 0) continue;
        ball.vx -= 2 * into * c.nx;
        ball.vy -= 2 * into * c.ny;
      }
    }
    return path;
  }

  // State

  private syncSolid(): void {
    const { bricks } = this.level;
    const { solid, w } = this.water;
    solid.fill(0);
    bricks.forEach((b, n) => {
      if (!this.stands(n)) return;
      for (let j = 0; j < b.h * SUB; j++) {
        for (let i = 0; i < b.w * SUB; i++) {
          if (!b.corner || deflectorFills(b.corner, i, j)) solid[(b.y * SUB + j) * w + b.x * SUB + i] = 1;
        }
      }
    });
  }

  snapshot(): Snapshot {
    const { water } = this;
    return {
      tick: this.tick,
      rng: this.rng.state,
      phase: this.phase,
      volleysLeft: this.volleysLeft,
      aim: this.aim,
      toLaunch: this.toLaunch,
      launchWait: this.launchWait,
      hp: this.hp.slice(),
      pickups: [...this.pickups],
      balls: this.balls.map((b) => ({ ...b })),
      vol: water.vol.slice(),
      falling: water.falling.slice(),
      drained: water.drained,
      used: water.used,
      waterActive: water.active,
    };
  }

  restore(s: Snapshot): void {
    const { water } = this;
    this.tick = s.tick;
    this.rng.state = s.rng;
    this.phase = s.phase;
    this.volleysLeft = s.volleysLeft;
    this.aim = s.aim;
    this.toLaunch = s.toLaunch;
    this.launchWait = s.launchWait;
    this.hp.set(s.hp);
    s.pickups.forEach((p, i) => (this.pickups[i] = p));
    this.balls = s.balls.map((b) => ({ ...b }));
    water.vol.set(s.vol);
    water.falling.set(s.falling);
    water.drained = s.drained;
    water.used = s.used;
    water.active = s.waterActive;
    this.syncSolid();
    this.solidGeometry = null;
  }

  hash(): string {
    const h = new StateHash();
    const { water } = this;
    for (const v of [
      this.tick,
      this.rng.state,
      ['aim', 'volley', 'won', 'lost'].indexOf(this.phase),
      this.volleysLeft,
      this.aim,
      this.toLaunch,
      this.launchWait,
      water.drained,
      water.used,
      Number(water.active),
      this.balls.length,
    ])
      h.word(v);
    h.words(this.hp);
    h.words(this.pickups);
    h.words(water.vol);
    h.words(water.falling);
    for (const b of this.balls) {
      for (const v of [b.x, b.y, b.px, b.py, b.vx, b.vy]) h.number(v);
      for (const v of [b.age, b.inside, b.splitBy]) h.word(v);
    }
    return h.digest();
  }
}
