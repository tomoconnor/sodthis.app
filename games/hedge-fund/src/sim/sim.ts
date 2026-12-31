import { StateHash } from '@sodthis/sim-core';
import {
  BLUE_SPEED,
  BODY,
  CANNON_MARGIN,
  CANNON_SPEED,
  CELL,
  CONTACT,
  DEFAULT_AGENT_CAP,
  DT,
  HACK_RATE,
  HUNT_REFRESH,
  LINE_Y,
  MAX_NEIGHBOURS,
  MAX_TICKS,
  MUZZLE_Y,
  SEPARATION,
  TICK_RATE,
} from './constants';
import { Crowd, HUNTING, LAUNCHED } from './crowd';
import { EventBuffer, EventType } from './events';
import { FlowField, hedgeCost } from './flow';
import type { GateDef, Level } from './level';
import { Rng } from './rng';
import { SpatialGrid } from './spatial';
import { HEDGE, OPEN, RAIL, Terrain } from './terrain';

export type Status = 'playing' | 'won' | 'lost';

export interface SimConfig {
  agentCap?: number;
  /** Health to start with, if some was already lost. Defaults to all of it. */
  health?: number;
}

/** Running totals of soldiers. Every strength change passes through exactly one of these. */
export interface Ledger {
  fired: number;
  gained: number;
  /** Lost by each side in combat; always equal for both. */
  cancelled: number;
  breached: number;
}

/** Substep limit. The face probe is BODY ahead, so step + BODY must stay under a cell or it could look past one. */
const MAX_STEP = (CELL - BODY) * 0.95;

export class Sim {
  readonly terrain: Terrain;
  readonly blue: Crowd;
  readonly red: Crowd;
  readonly gates: readonly GateDef[];
  readonly events = new EventBuffer();
  readonly ledger: Ledger = { fired: 0, gained: 0, cancelled: 0, breached: 0 };
  tick = 0;
  status: Status = 'playing';
  health: number;
  cannonX: number;
  prevCannonX: number;
  targetX: number;
  /** Red soldiers waiting off the top of the field. */
  reserve = 0;

  private readonly rng: Rng;
  private readonly launchFlow: FlowField;
  private readonly huntFlow: FlowField;
  private readonly redFlow: FlowField;
  private readonly blueGrid: SpatialGrid;
  private readonly redGrid: SpatialGrid;
  /** Blue soldiers above this height have cleared the lanes and start hunting. */
  private readonly musterY: number;
  private readonly laneRow: number;
  private readonly redAgentStrength: number;
  /** Gates may not fill the pool beyond this, leaving room for the cannon. */
  private readonly gateCap: number;
  private readonly ticksPerShot: number;
  /** Red agents in each column of the top row. */
  private readonly topRow: Uint16Array;
  private reload = 0;
  private flowVersion = -1;
  private huntAge = 0;

  constructor(
    readonly level: Level,
    config: SimConfig = {},
  ) {
    const cap = config.agentCap ?? DEFAULT_AGENT_CAP;
    if (!Number.isInteger(cap) || cap < 1) throw new Error('agentCap must be a positive integer');
    this.terrain = new Terrain(level);
    this.gates = level.gates;
    this.topRow = new Uint16Array(this.terrain.cols);
    this.blue = new Crowd(cap);
    this.red = new Crowd(cap);
    this.rng = new Rng(level.seed);
    this.launchFlow = new FlowField(this.terrain);
    this.huntFlow = new FlowField(this.terrain);
    this.redFlow = new FlowField(this.terrain);
    this.blueGrid = new SpatialGrid(this.terrain, cap);
    this.redGrid = new SpatialGrid(this.terrain, cap);
    this.health = config.health ?? level.player.health;
    this.cannonX = this.prevCannonX = this.targetX = level.cannon.startX;
    this.ticksPerShot = TICK_RATE / level.cannon.fireRate;
    this.gateCap = cap - Math.min(200, Math.floor(cap / 10));

    let top = 0;
    let bottom = Infinity;
    for (const r of level.rails) {
      top = Math.max(top, r.y + r.h);
      bottom = Math.min(bottom, r.y);
    }
    for (const g of level.gates) top = Math.max(top, g.y);
    this.musterY = Math.max(top, MUZZLE_Y) + CELL;
    this.laneRow = Math.round((bottom === Infinity ? this.musterY : bottom) / CELL);

    this.redAgentStrength = Math.ceil(level.horde.size / cap);
    this.reserve = level.horde.size;
    this.placeHorde();
    this.updateFlows();
  }

  get blueTotal(): number {
    return this.blue.total();
  }

  get redTotal(): number {
    return this.red.total() + this.reserve;
  }

  /** The player's only input: where the cannon should slide to. */
  aim(x: number): void {
    const w = this.terrain.width;
    this.targetX = Math.min(w - CANNON_MARGIN, Math.max(CANNON_MARGIN, x));
  }

  step(): void {
    if (this.status !== 'playing') return;
    this.events.count = 0;
    this.tick++;
    this.savePositions();
    this.updateFlows();
    this.moveCannon();
    this.enterReserve();

    this.blueGrid.build(this.blue);
    this.redGrid.build(this.red);
    this.steer(this.blue, this.blueGrid, BLUE_SPEED);
    this.steer(this.red, this.redGrid, this.level.horde.speed);
    this.moveAll(this.blue, true);
    this.moveAll(this.red, false);

    this.breach();
    this.blueGrid.build(this.blue);
    this.redGrid.build(this.red);
    this.fight();
    this.blue.compact();
    this.red.compact();

    if (this.health <= 0) this.status = 'lost';
    else if (this.red.count === 0 && this.reserve === 0) this.status = 'won';
    else if (this.tick >= MAX_TICKS) this.status = 'lost';
  }

  hash(): string {
    const h = new StateHash();
    h.numbers([
      this.tick,
      this.health,
      this.cannonX,
      this.targetX,
      this.reserve,
      this.reload,
      this.huntAge,
      this.rng.state,
      this.ledger.fired,
      this.ledger.gained,
      this.ledger.cancelled,
      this.ledger.breached,
    ]);
    for (const c of [this.blue, this.red]) {
      h.number(c.count);
      for (const a of [c.x, c.y, c.vx, c.vy, c.strength, c.gates, c.phase, c.id]) h.numbers(a, c.count);
    }
    h.numbers(this.terrain.kind);
    h.numbers(this.terrain.hp);
    return h.digest();
  }

  // --- set-up -------------------------------------------------------------

  private placeHorde(): void {
    const { width, length } = this.terrain;
    const gap = SEPARATION * 1.05;
    const rowGap = gap * 0.87;
    let row = 0;
    for (let y = this.level.horde.frontY; y < length - BODY; y += rowGap, row++) {
      for (let x = gap / 2 + (row % 2) * (gap / 2); x < width - BODY; x += gap) {
        if (this.reserve === 0) return;
        if (this.terrain.kind[this.terrain.cellAt(x, y)] !== OPEN) continue;
        if (!this.spawnRed(x, y)) return;
      }
    }
  }

  private spawnRed(x: number, y: number): boolean {
    const s = Math.min(this.redAgentStrength, this.reserve);
    if (this.red.spawn(x, y, s) < 0) return false;
    this.reserve -= s;
    return true;
  }

  private enterReserve(): void {
    if (this.reserve === 0) return;
    const { cols, rows, length, kind } = this.terrain;
    const crowded = this.topRow.fill(0);
    for (let i = 0; i < this.red.count; i++) {
      if (this.red.y[i] > length - CELL) crowded[Math.min(cols - 1, Math.floor(this.red.x[i] / CELL))]++;
    }
    for (let cx = 0; cx < cols && this.reserve > 0; cx++) {
      if (crowded[cx] > 0 || kind[(rows - 1) * cols + cx] !== OPEN) continue;
      if (!this.spawnRed((cx + this.rng.range(0.3, 0.7)) * CELL, length - CELL / 2)) return;
    }
  }

  // --- flow ---------------------------------------------------------------

  private updateFlows(): void {
    const { cols, rows, version } = this.terrain;
    const broke = version !== this.flowVersion;
    this.huntAge++;
    if (!broke && this.huntAge < HUNT_REFRESH) return;
    const blueAverage = this.blue.count > 0 ? this.blue.total() / this.blue.count : 1;
    const blueHedge = hedgeCost(BLUE_SPEED, HACK_RATE * blueAverage);

    if (broke) {
      this.flowVersion = version;
      this.launchFlow.begin();
      for (let c = Math.round(this.musterY / CELL) * cols; c < cols * rows; c++) this.launchFlow.addGoal(c);
      this.launchFlow.solve({ hedge: blueHedge, strictBelowRow: this.laneRow, down: 4 });
      this.redFlow.begin();
      for (let c = 0; c < cols; c++) this.redFlow.addGoal(c);
      this.redFlow.solve({
        hedge: hedgeCost(this.level.horde.speed, HACK_RATE * this.redAgentStrength),
        strictBelowRow: 0,
        down: 1,
      });
    }

    this.huntAge = 0;
    this.huntFlow.begin();
    for (let i = 0; i < this.red.count; i++) {
      this.huntFlow.addGoal(this.terrain.cellAt(this.red.x[i], this.red.y[i]));
    }
    if (this.red.count === 0) for (let cx = 0; cx < cols; cx++) this.huntFlow.addGoal((rows - 1) * cols + cx);
    this.huntFlow.solve({ hedge: blueHedge, strictBelowRow: 0, down: 1 });
  }

  // --- cannon -------------------------------------------------------------

  private moveCannon(): void {
    this.prevCannonX = this.cannonX;
    const reach = CANNON_SPEED * DT;
    const d = this.targetX - this.cannonX;
    this.cannonX += d > reach ? reach : d < -reach ? -reach : d;

    this.reload--;
    while (this.reload <= 0) {
      if (this.blue.count >= this.blue.cap && !this.fuseBlue()) {
        // Nothing can be fused: hold the shot rather than lose or invent a soldier.
        this.reload = 1;
        return;
      }
      const x = this.cannonX + this.rng.range(-0.25, 0.25);
      const i = this.blue.spawn(x, MUZZLE_Y, 1);
      this.blue.vy[i] = BLUE_SPEED;
      this.ledger.fired++;
      this.events.push(EventType.Fire, x, MUZZLE_Y);
      this.reload += this.ticksPerShot;
    }
  }

  /**
   * Free one slot by merging two hunting agents in the same cell. Only agents
   * with the same gate history may merge, so no lineage gains or loses a gate.
   */
  private fuseBlue(): boolean {
    const b = this.blue;
    this.blueGrid.build(b);
    const { start, items } = this.blueGrid;
    for (let c = 0; c + 1 < start.length; c++) {
      for (let m = start[c]; m < start[c + 1]; m++) {
        const i = items[m];
        if (b.phase[i] !== HUNTING) continue;
        for (let k = m + 1; k < start[c + 1]; k++) {
          const j = items[k];
          if (b.phase[j] !== HUNTING || b.gates[i] !== b.gates[j]) continue;
          b.strength[i] += b.strength[j];
          b.strength[j] = 0;
          b.compact();
          return true;
        }
      }
    }
    return false;
  }

  // --- movement -----------------------------------------------------------

  private savePositions(): void {
    for (const c of [this.blue, this.red]) {
      c.px.set(c.x.subarray(0, c.count));
      c.py.set(c.y.subarray(0, c.count));
    }
  }

  /** Follow the flow field while being pushed apart from close neighbours. */
  private steer(crowd: Crowd, grid: SpatialGrid, speed: number): void {
    const { x, y, vx, vy, id } = crowd;
    const { cols, rows } = this.terrain;
    const { start, items, cellOf } = grid;
    const sep2 = SEPARATION * SEPARATION;
    const limit = speed + 1.5;
    const limit2 = limit * limit;
    for (let i = 0; i < crowd.count; i++) {
      const c = cellOf[i];
      const cx = c % cols;
      const cy = (c - cx) / cols;
      const flow = crowd === this.red ? this.redFlow : crowd.phase[i] === LAUNCHED ? this.launchFlow : this.huntFlow;
      const fx = flow.dirX[c];
      let fy = flow.dirY[c];
      if (fx === 0 && fy === 0) fy = crowd === this.red ? -1 : 1;

      let pushX = 0;
      let pushY = 0;
      let seen = 0;
      const x0 = cx > 0 ? cx - 1 : 0;
      const x1 = cx < cols - 1 ? cx + 1 : cx;
      const y1 = cy < rows - 1 ? cy + 1 : cy;
      // Visit rows in a per-agent order, so the neighbour limit has no directional bias.
      const flip = (id[i] & 1) === 0;
      for (let r = cy > 0 ? cy - 1 : 0, r1 = y1; r <= r1 && seen < MAX_NEIGHBOURS; r++) {
        const row = flip ? r : (cy > 0 ? cy - 1 : 0) + r1 - r;
        const end = start[row * cols + x1 + 1];
        for (let m = start[row * cols + x0]; m < end && seen < MAX_NEIGHBOURS; m++) {
          const j = items[m];
          if (j === i) continue;
          let dx = x[i] - x[j];
          let dy = y[i] - y[j];
          let d2 = dx * dx + dy * dy;
          if (d2 >= sep2) continue;
          if (d2 < 1e-6) {
            // Coincident: split them by id, which is stable and symmetric.
            dx = id[i] < id[j] ? -0.001 : 0.001;
            dy = 0;
            d2 = 1e-6;
          }
          const d = Math.sqrt(d2);
          const f = (SEPARATION - d) / (SEPARATION * d);
          pushX += dx * f;
          pushY += dy * f;
          seen++;
        }
      }
      const wantX = fx * speed + pushX * 3;
      const wantY = fy * speed + pushY * 3;
      vx[i] += (wantX - vx[i]) * 0.35;
      vy[i] += (wantY - vy[i]) * 0.35;
      const v2 = vx[i] * vx[i] + vy[i] * vy[i];
      if (v2 > limit2) {
        const k = limit / Math.sqrt(v2);
        vx[i] *= k;
        vy[i] *= k;
      }
    }
  }

  private moveAll(crowd: Crowd, isBlue: boolean): void {
    // Copies made by a gate this tick start moving on the next one.
    const n = crowd.count;
    for (let i = 0; i < n; i++) {
      const hedge = this.move(crowd, i, crowd.vx[i] * DT, crowd.vy[i] * DT, isBlue);
      if (hedge >= 0) this.hack(hedge, crowd.strength[i]);
      if (isBlue && crowd.phase[i] === LAUNCHED && crowd.y[i] > this.musterY) crowd.phase[i] = HUNTING;
    }
  }

  /**
   * Move one agent without entering a solid cell, applying any gate whose line
   * it crosses. Returns a hedge cell that blocked it, or -1.
   */
  private move(crowd: Crowd, i: number, dx: number, dy: number, isBlue: boolean): number {
    const { terrain } = this;
    const { kind, guard, width, length } = terrain;
    const guarded = isBlue && crowd.phase[i] === LAUNCHED;
    const longest = Math.max(Math.abs(dx), Math.abs(dy));
    const steps = Math.max(1, Math.ceil(longest / MAX_STEP));
    const sx = dx / steps;
    const sy = dy / steps;
    let blockedX = -1;
    let blockedY = -1;
    for (let s = 0; s < steps; s++) {
      const x = crowd.x[i];
      const y = crowd.y[i];
      let nx = Math.min(width - BODY, Math.max(BODY, x + sx));
      if (sx !== 0) {
        const c = terrain.cellAt(nx + (sx > 0 ? BODY : -BODY), y);
        if (kind[c] !== OPEN) {
          if (kind[c] === HEDGE) blockedX = c;
          nx = x;
        } else if (guarded && guard[terrain.cellAt(nx, y)] && !guard[terrain.cellAt(x, y)]) {
          nx = x;
        }
      }
      let ny = Math.min(length - BODY, Math.max(BODY, y + sy));
      if (sy !== 0) {
        const c = terrain.cellAt(nx, ny + (sy > 0 ? BODY : -BODY));
        if (kind[c] !== OPEN) {
          if (kind[c] === HEDGE) blockedY = c;
          ny = y;
        }
      }
      crowd.x[i] = nx;
      crowd.y[i] = ny;
      if (isBlue && ny > y) this.crossGates(i, y, ny);
    }
    return Math.abs(dy) >= Math.abs(dx) ? (blockedY >= 0 ? blockedY : blockedX) : blockedX >= 0 ? blockedX : blockedY;
  }

  /** The vertical part of a move from y0 up to y1, at the agent's current x. */
  private crossGates(i: number, y0: number, y1: number): void {
    const b = this.blue;
    for (let g = 0; g < this.gates.length; g++) {
      const gate = this.gates[g];
      if (gate.y <= y0 || gate.y > y1) continue;
      if (b.x[i] < gate.x || b.x[i] > gate.x + gate.w) continue;
      const bit = (1 << g) >>> 0;
      if ((b.gates[i] & bit) !== 0) continue;
      b.gates[i] |= bit;
      this.multiply(i, g, gate.multiplier);
    }
  }

  /** Turn an agent of strength s into s * n soldiers, spread over as many agents as the cap allows. */
  private multiply(i: number, g: number, n: number): void {
    const b = this.blue;
    const before = b.strength[i];
    const total = before * n;
    this.ledger.gained += total - before;
    this.events.push(EventType.Gate, b.x[i], b.y[i], g, total - before);

    const agents = Math.min(n, 1 + Math.max(0, this.gateCap - b.count));
    const each = Math.floor(total / agents);
    let extra = total - each * agents;
    b.strength[i] = each;
    if (extra > 0) {
      b.strength[i]++;
      extra--;
    }
    // Scatter copies sideways and back, never forwards: they must meet the next gate themselves.
    const spread = Math.min(1.6, 0.25 * Math.sqrt(agents));
    for (let k = 1; k < agents; k++) {
      let s = each;
      if (extra > 0) {
        s++;
        extra--;
      }
      const j = b.spawn(b.x[i], b.y[i], s, b.gates[i], b.phase[i]);
      b.vx[j] = b.vx[i];
      b.vy[j] = b.vy[i];
      this.move(b, j, this.rng.range(-spread, spread), this.rng.range(-spread, 0), true);
    }
  }

  private hack(cell: number, strength: number): void {
    const { cols } = this.terrain;
    const cx = cell % cols;
    const x = (cx + 0.5) * CELL;
    const y = ((cell - cx) / cols + 0.5) * CELL;
    const broke = this.terrain.damage(cell, strength * HACK_RATE * DT);
    this.events.push(broke ? EventType.HedgeBreak : EventType.HedgeHit, x, y, cell);
  }

  // --- losses -------------------------------------------------------------

  private breach(): void {
    const r = this.red;
    for (let i = 0; i < r.count; i++) {
      if (r.y[i] > LINE_Y) continue;
      const s = r.strength[i];
      r.strength[i] = 0;
      this.ledger.breached += s;
      this.health = Math.max(0, this.health - s);
      this.events.push(EventType.Breach, r.x[i], r.y[i], s);
    }
  }

  /** Blue and red in contact cancel one for one. */
  private fight(): void {
    const b = this.blue;
    const r = this.red;
    const { cols, rows, kind } = this.terrain;
    const { start, items } = this.redGrid;
    const reach2 = CONTACT * CONTACT;
    for (let i = 0; i < b.count; i++) {
      const c = this.blueGrid.cellOf[i];
      const cx = c % cols;
      const cy = (c - cx) / cols;
      const x0 = cx > 0 ? cx - 1 : 0;
      const x1 = cx < cols - 1 ? cx + 1 : cx;
      const y1 = cy < rows - 1 ? cy + 1 : cy;
      for (let row = cy > 0 ? cy - 1 : 0; row <= y1 && b.strength[i] > 0; row++) {
        const end = start[row * cols + x1 + 1];
        for (let m = start[row * cols + x0]; m < end && b.strength[i] > 0; m++) {
          const j = items[m];
          if (r.strength[j] <= 0) continue;
          const dx = b.x[i] - r.x[j];
          const dy = b.y[i] - r.y[j];
          if (dx * dx + dy * dy > reach2) continue;
          // Railings are a whole cell thick, but a corner can still be within reach.
          const mid = this.terrain.cellAt((b.x[i] + r.x[j]) / 2, (b.y[i] + r.y[j]) / 2);
          if (kind[mid] === RAIL) continue;
          const s = Math.min(b.strength[i], r.strength[j]);
          b.strength[i] -= s;
          r.strength[j] -= s;
          this.ledger.cancelled += s;
          this.events.push(EventType.Hit, (b.x[i] + r.x[j]) / 2, (b.y[i] + r.y[j]) / 2, s);
        }
      }
    }
  }
}
