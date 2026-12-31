import { ITEMS, type Stats } from './data';
import { far } from './room';
import type { Placed, Sim, Wasp } from './sim';
import { DT, type Point, TICK_RATE } from './types';

/** What something can do now, upgrades and all. */
export const statsOf = (it: Placed): Stats => ITEMS[it.kind].tiers[it.tier];

/** One tick of whatever stands on a spot. */
export function work(sim: Sim, spot: number, it: Placed): void {
  const s = statsOf(it);
  if (it.reload > 0) it.reload--;
  switch (it.kind) {
    case 'icing':
    case 'shotgun':
      shoot(sim, spot, it, s);
      return;
    case 'newspaper':
      swing(sim, spot, it, s);
      return;
    case 'spray':
      spray(sim, spot, it, s);
      return;
    case 'jar':
      if (s.drain > 0 && it.held > 0 && it.reload === 0) {
        it.held--;
        it.reload = s.drain;
        sim.disturb();
      }
      return;
    case 'candle':
      return;
  }
}

/** Follows a target and turns to face it, or where it will be. True once it is lined up and ready. */
function aimAt(sim: Sim, spot: number, it: Placed, s: Stats, w: Wasp): boolean {
  const at = sim.level.spots[spot];
  let dx = w.x - at.x;
  let dy = w.y - at.y;
  if (s.speed > 0) {
    const t = far(dx, dy) / s.speed;
    dx += w.vx * t;
    dy += w.vy * t;
  }
  const d = far(dx, dy) || 1;
  return steer(it, dx / d, dy / d, s.turn) && it.reload === 0;
}

function shoot(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const w = sim.target(spot, it);
  // The second barrel goes off whatever happens.
  if (it.windup > 0) {
    if (w) aimAt(sim, spot, it, s, w);
    if (--it.windup % BARREL_TICKS === 0) blast(sim, spot, it, s);
    return;
  }
  if (!w || !aimAt(sim, spot, it, s, w)) return;
  blast(sim, spot, it, s);
  it.reload = s.reload;
  it.windup = s.burst * BARREL_TICKS;
}
const BARREL_TICKS = 14;

function blast(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const at = sim.level.spots[spot];
  const v = s.speed * DT;
  const life = Math.ceil(((s.range + 0.6) / s.speed) * TICK_RATE);
  const over = sim.level.height[sim.room.cell(at.x, at.y)];
  for (let i = 0; i < s.pellets; i++) {
    // Evenly across the fan, from -1 to 1.
    const side = s.pellets === 1 ? 0 : ((i * 2) / (s.pellets - 1) - 1) * s.spread;
    const dx = it.hx - it.hy * side;
    const dy = it.hy + it.hx * side;
    const len = far(dx, dy);
    sim.shots.fire(at.x, at.y, (dx / len) * v, (dy / len) * v, life, {
      damage: s.damage,
      push: s.push,
      bounce: s.bounce,
      over,
      from: spot,
    });
  }
  sim.happened.push({ is: 'shot', item: it.kind, x: at.x + it.hx * 0.8, y: at.y + it.hy * 0.8 });
}

function swing(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const at = sim.level.spots[spot];
  if (it.windup > 0) {
    if (--it.windup === 0) swat(sim, at, it, s);
    return;
  }
  const w = sim.target(spot, it);
  if (!w || !aimAt(sim, spot, it, s, w)) return;
  it.windup = s.windup;
  it.reload = s.reload;
  sim.happened.push({ is: 'swing', x: at.x, y: at.y });
}

/** The paper comes down where it was aimed, or on whatever it was following if that is still in reach. */
function swat(sim: Sim, at: Point, it: Placed, s: Stats): void {
  const w = sim.wasps.find((o) => o.id === it.target && o.health > 0);
  let x = at.x + it.hx * s.range * 0.7;
  let y = at.y + it.hy * s.range * 0.7;
  if (w && far(w.x - at.x, w.y - at.y) <= s.range + 0.4) {
    x = w.x;
    y = w.y;
  }
  for (const o of sim.wasps) if (far(o.x - x, o.y - y) < s.splash) sim.hurt(o, s.damage, it);
}

/** Wets the driest wasp in reach, and everything near it. */
function spray(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const w = sim.target(spot, it);
  if (!w || !aimAt(sim, spot, it, s, w)) return;
  for (const o of sim.wasps) if (far(o.x - w.x, o.y - w.y) < s.splash) o.wet = Math.max(o.wet, s.slow);
  it.reload = s.reload;
  sim.happened.push({ is: 'spray', x: w.x, y: w.y, from: spot, reach: s.splash });
}

/** Turns towards a direction, and says whether it is there yet. */
function steer(it: Placed, dx: number, dy: number, turn: number): boolean {
  const dot = it.hx * dx + it.hy * dy;
  if (dot > 0.985) {
    it.hx = dx;
    it.hy = dy;
    return true;
  }
  // Sideways from where it faces, on the side the target is.
  const side = it.hx * dy - it.hy * dx >= 0 ? 1 : -1;
  const hx = it.hx - it.hy * side * turn;
  const hy = it.hy + it.hx * side * turn;
  const len = far(hx, hy);
  it.hx = hx / len;
  it.hy = hy / len;
  return false;
}
