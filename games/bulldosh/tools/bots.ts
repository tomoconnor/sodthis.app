/**
 * Bots that play the whole game through the real sim, to set prices by. They drive plainly but never hesitate, get
 * lost or stop to look, so their times are not human times.
 */
import { DT, Sim, standable, type Level, type Rect } from '../src/sim';

export const POLICIES = ['upgrades', 'gates', 'return'] as const;
/** upgrades: everything else before any gate. gates: every gate first. return: whatever pays for itself soonest. */
export type Policy = (typeof POLICIES)[number];

export interface Purchase {
  readonly id: string;
  readonly at: number;
}

export interface Run {
  readonly policy: Policy;
  readonly finished: boolean;
  readonly seconds: number;
  readonly purchases: readonly Purchase[];
  /** Longest time between purchases, counting from the start. */
  readonly longestGap: number;
  readonly trips: number;
  /** Drives given up because the dozer did not arrive. */
  readonly stuck: number;
}

/** Bots find their way on a grid this many cells apart. */
const GRID = 2;
const FAR = 0x7fffffff;

class Driver {
  private stand!: Uint8Array;
  private key = '';
  private readonly gw: number;
  private readonly gh: number;
  trips = 0;
  stuck = 0;

  constructor(
    readonly sim: Sim,
    private readonly limit: number,
  ) {
    this.gw = Math.floor(sim.level.w / GRID);
    this.gh = Math.floor(sim.level.h / GRID);
  }

  get seconds(): number {
    return this.sim.tick * DT;
  }

  /** Works out again where the dozer fits, if a gate or a wider blade has changed it. */
  private look(): void {
    const { sim } = this;
    const key = `${sim.stats.width}/${sim.gateOpen.join()}`;
    if (key === this.key) return;
    this.key = key;
    const { w, h } = sim.level;
    const fine = standable(sim.field.solid, w, h, sim.stats.width);
    this.stand = new Uint8Array(this.gw * this.gh);
    for (let z = 0; z < this.gh; z++)
      for (let x = 0; x < this.gw; x++) this.stand[z * this.gw + x] = fine[(z * GRID + 1) * w + x * GRID + 1];
  }

  private node(x: number, z: number): number {
    return Math.floor(z / GRID) * this.gw + Math.floor(x / GRID);
  }

  /** Roughly how far every place is from the starting places, in cells, going round walls. */
  distances(from: readonly number[]): Int32Array {
    this.look();
    const { gw, stand } = this;
    const out = new Int32Array(stand.length).fill(FAR);
    // Buckets by distance, in units of a fifth of a grid step: 5 along, 7 diagonally.
    const buckets: number[][] = [[]];
    for (const n of from) {
      out[n] = 0;
      buckets[0].push(n);
    }
    for (let d = 0; d < buckets.length; d++) {
      for (const n of buckets[d] ?? []) {
        if (out[n] !== d) continue;
        for (let dz = -1; dz <= 1; dz++) {
          for (let dx = -1; dx <= 1; dx++) {
            const m = n + dz * gw + dx;
            if (m === n || !stand[m]) continue;
            const e = d + (dx && dz ? 7 : 5);
            if (e >= out[m]) continue;
            out[m] = e;
            if (!buckets[e]) buckets[e] = [];
            buckets[e].push(m);
          }
        }
      }
    }
    for (let i = 0; i < out.length; i++) if (out[i] !== FAR) out[i] = (out[i] * GRID) / 5;
    return out;
  }

  /** Every grid point inside `r` where the dozer fits. */
  places(r: Rect): number[] {
    this.look();
    const out: number[] = [];
    for (let z = r.z + 1; z < r.z + r.d; z++)
      for (let x = r.x + 1; x < r.x + r.w; x++) {
        const n = this.node(x, z);
        if (this.stand[n] && !out.includes(n)) out.push(n);
      }
    return out;
  }

  private clearLine(x: number, z: number, tx: number, tz: number): boolean {
    const n = Math.ceil(Math.max(Math.abs(tx - x), Math.abs(tz - z)) / GRID);
    for (let i = 1; i <= n; i++)
      if (!this.stand[this.node(x + ((tx - x) * i) / n, z + ((tz - z) * i) / n)]) return false;
    return true;
  }

  /** Full stick along the shortest way to wherever `field` is zero. */
  go(field: Int32Array, near: number): boolean {
    const { sim, gw } = this;
    let best = FAR;
    let since = 0;
    let aim = { x: sim.x, z: sim.z };
    for (let i = 0; this.seconds < this.limit; i++) {
      if (i % 6 === 0) {
        let n = this.nearest(sim.x, sim.z, field);
        if (n < 0) return false;
        if (field[n] < best) {
          best = field[n];
          since = i;
        }
        // Look along the way as far as there is a straight line to it.
        for (let k = 0; k < 24 && field[n] > 0; k++) {
          let next = n;
          for (const m of [n - 1, n + 1, n - gw, n + gw, n - gw - 1, n - gw + 1, n + gw - 1, n + gw + 1])
            if (field[m] < field[next]) next = m;
          if (next === n) break;
          const x = (next % gw) * GRID + 1;
          const z = Math.floor(next / gw) * GRID + 1;
          if (k > 1 && !this.clearLine(sim.x, sim.z, x, z)) break;
          n = next;
        }
        aim = { x: (n % gw) * GRID + 1, z: Math.floor(n / gw) * GRID + 1 };
        if (field[n] === 0 && Math.hypot(aim.x - sim.x, aim.z - sim.z) < near) return true;
        if (i - since > 420) {
          this.stuck++;
          return false;
        }
      }
      const dx = aim.x - sim.x;
      const dz = aim.z - sim.z;
      const d = Math.hypot(dx, dz) || 1;
      sim.step({ x: Math.round((dx / d) * 64), z: Math.round((dz / d) * 64) });
    }
    return false;
  }

  /** The best-placed grid point around the dozer, which may itself be just off the grid of places it fits. */
  private nearest(x: number, z: number, field: Int32Array): number {
    const n = this.node(x, z);
    if (field[n] !== FAR) return n;
    let best = -1;
    let close = Infinity;
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++) {
        const m = n + dz * this.gw + dx;
        if (m < 0 || m >= field.length || field[m] === FAR) continue;
        const d = dx * dx + dz * dz;
        if (d < close) {
          close = d;
          best = m;
        }
      }
    return best;
  }

  /** One trip: the most valuable heap for the time it takes, then the nearest open pit. */
  haul(): boolean {
    const { sim, gw, gh } = this;
    const { level, field, stats } = sim;
    this.look();
    const open = level.pits.filter((p) => field.pit[p.z * level.w + p.x]);
    const home = this.distances(open.flatMap((p) => this.places(p)));
    const here = this.distances([this.nearest(sim.x, sim.z, home)]);
    // Value lying in each grid square, counting only as deep as the blade.
    const worth = new Float64Array((gw + 1) * (gh + 1));
    for (let z = 0; z < gh; z++) {
      let row = 0;
      for (let x = 0; x < gw; x++) {
        for (let k = 0; k < GRID * GRID; k++) {
          const c = (z * GRID + (k >> 1)) * level.w + x * GRID + (k & 1);
          const n = field.total[c];
          if (n === 0) continue;
          const share = Math.min(1, stats.height / n);
          for (let t = 0; t < field.counts.length; t++) row += field.counts[t][c] * share * level.gems[t].value;
        }
        worth[(z + 1) * (gw + 1) + x + 1] = worth[z * (gw + 1) + x + 1] + row;
      }
    }
    const r = Math.ceil(stats.width / 2 / GRID);
    let best = 0;
    let goal = -1;
    for (let z = r; z < gh - r - 1; z++) {
      for (let x = r; x < gw - r - 1; x++) {
        const n = z * gw + x;
        if (here[n] === FAR || home[n] < 8) continue;
        const sum =
          worth[(z + r + 1) * (gw + 1) + x + r + 1] -
          worth[(z - r) * (gw + 1) + x + r + 1] -
          worth[(z + r + 1) * (gw + 1) + x - r] +
          worth[(z - r) * (gw + 1) + x - r];
        const score = sum / (1.5 + (here[n] + home[n]) / stats.speed);
        if (score <= best) continue;
        best = score;
        goal = n;
      }
    }
    if (goal < 0) return false;
    this.trips++;
    this.go(this.distances([goal]), 3);
    this.go(home, 2.5);
    return true;
  }

  /** Drives to a pad and waits there until it is paid for. */
  buy(pad: number): boolean {
    const { sim } = this;
    const p = sim.level.pads[pad];
    const middle = { x: p.x + 3, z: p.z + 2, w: p.w - 6, d: p.d - 4 };
    const spots = this.places(middle);
    if (!this.go(this.distances(spots.length ? spots : this.places(p)), 1.5)) return false;
    for (let i = 0; i < 240 && !sim.owned[pad]; i++) sim.step({ x: 0, z: 0 });
    return sim.owned[pad];
  }

  /** Pads that can be driven to and are still for sale. */
  onSale(): number[] {
    const { sim } = this;
    const all = this.distances([this.node(sim.x, sim.z)]);
    return sim.level.pads.flatMap((p, i) => (!sim.owned[i] && this.places(p).some((n) => all[n] !== FAR) ? [i] : []));
  }
}

/** How many times faster money should come in after buying a pad. A guess, as a player's would be. */
function boost(sim: Sim, pad: number): number {
  const { buy } = sim.level.pads[pad];
  if (buy.kind === 'pit') return 1.4;
  if (buy.kind === 'gate') return 1.9;
  if (buy.kind === 'finish') return 1;
  const was = sim.stats;
  const now = { ...was, ...buy.stats };
  const holds = (s: typeof was) => s.width * s.height * (1 + s.plates * 0.12) * (1 + s.magnet * 0.02);
  return (holds(now) / holds(was)) * Math.sqrt(now.speed / was.speed) * (now.power > was.power * 1.3 ? 1.08 : 1);
}

function choose(sim: Sim, sale: readonly number[], policy: Policy, rate: number): number {
  const { pads } = sim.level;
  const cheapest = (kinds: readonly string[]): number =>
    sale.filter((i) => kinds.includes(pads[i].buy.kind)).sort((a, b) => pads[a].price - pads[b].price)[0] ?? -1;
  const orders = {
    upgrades: [['dozer', 'pit'], ['gate'], ['finish']],
    gates: [['gate'], ['dozer', 'pit'], ['finish']],
  };
  if (policy !== 'return') {
    for (const kinds of orders[policy]) {
      const i = cheapest(kinds);
      if (i >= 0) return i;
    }
    return -1;
  }
  const end = cheapest(['finish']);
  let best = end;
  let soonest = Infinity;
  for (const i of sale) {
    if (i === end) continue;
    const gain = boost(sim, i) - 1;
    if (gain <= 0.02) continue;
    // Once the ending is on sale, only buy what gets there sooner.
    if (end >= 0 && pads[i].price + pads[end].price / (1 + gain) > pads[end].price) continue;
    const payback = pads[i].price / (rate * gain);
    if (payback < soonest) {
      soonest = payback;
      best = i;
    }
  }
  return best >= 0 ? best : cheapest(['gate', 'dozer', 'pit']);
}

export function play(level: Level, policy: Policy, limitMinutes = 90): Run {
  const sim = new Sim(level);
  const driver = new Driver(sim, limitMinutes * 60);
  const purchases: Purchase[] = [];
  let earned = 0;
  let idle = 0;
  while (!sim.finished && driver.seconds < limitMinutes * 60 && idle < 8) {
    const next = choose(sim, driver.onSale(), policy, Math.max(1, earned) / Math.max(1, driver.seconds));
    if (next >= 0 && sim.money >= level.pads[next].price - sim.paid[next]) {
      if (driver.buy(next)) purchases.push({ id: level.pads[next].id, at: driver.seconds });
      else idle++;
      continue;
    }
    const before = sim.money;
    if (!driver.haul()) break;
    earned += sim.money - before;
    idle = sim.money > before ? 0 : idle + 1;
  }
  const times = [0, ...purchases.map((p) => p.at)];
  return {
    policy,
    finished: sim.finished,
    seconds: driver.seconds,
    purchases,
    longestGap: Math.max(0, ...times.slice(1).map((t, i) => t - times[i])),
    trips: driver.trips,
    stuck: driver.stuck,
  };
}
