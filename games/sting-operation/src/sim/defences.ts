import { ITEMS, type Stats } from './data';
import { far, inBeam } from './room';
import type { Placed, Sim, Wasp } from './sim';
import { DART, LOB, PLAIN, ROLL, type Shell } from './shots';
import { DT, type Point, TICK_RATE, WALL } from './types';

/** What something can do now, upgrades and all. */
export const statsOf = (it: Placed): Stats => ITEMS[it.kind].tiers[it.tier];

/** One tick of whatever stands on a spot. */
export function work(sim: Sim, spot: number, it: Placed): void {
  const s = statsOf(it);
  it.busy = false;
  // With no power, everything about it stops, including charging.
  if (s.watts > 0 && !sim.live(it)) return;
  if (it.reload > 0) {
    it.reload--;
    // Heating, boiling and charging all use power.
    it.busy = s.watts > 0;
  }
  switch (it.kind) {
    case 'icing':
    case 'shotgun':
    case 'spud':
    case 'toaster':
    case 'pin':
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
    case 'fan':
      blow(sim, spot, it, s);
      return;
    case 'kettle':
      boil(sim, spot, it, s);
      return;
    case 'microwave':
      heat(sim, spot, it, s);
      return;
    case 'zapper':
      zap(sim, spot, it, s);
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
  // Toast is aimed at where a wasp is now, which is why it misses fast ones.
  if (s.speed > 0 && it.kind !== 'toaster') {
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
  if (it.kind === 'toaster') lob(sim, spot, it, s, w);
  else blast(sim, spot, it, s);
  it.reload = s.reload;
  it.windup = s.burst * BARREL_TICKS;
}
const BARREL_TICKS = 14;

const shell = (spot: number, s: Stats, more: Partial<Shell>): Shell => ({
  ...PLAIN,
  damage: s.damage,
  push: s.push,
  bounce: s.bounce,
  chips: s.chips,
  loose: s.loose,
  from: spot,
  ...more,
});

function blast(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const at = sim.level.spots[spot];
  const v = s.speed * DT;
  const life = Math.ceil(((s.range + 0.6) / s.speed) * TICK_RATE);
  const over = s.through ? WALL : sim.level.height[sim.room.cell(at.x, at.y)];
  const roll = it.kind === 'pin';
  const load = shell(spot, s, { over, how: roll ? ROLL : DART, splash: s.splash, back: s.back });
  for (let i = 0; i < s.pellets; i++) {
    // Evenly across the fan, from -1 to 1.
    const side = s.pellets === 1 ? 0 : ((i * 2) / (s.pellets - 1) - 1) * s.spread;
    const dx = it.hx - it.hy * side;
    const dy = it.hy + it.hx * side;
    const len = far(dx, dy);
    sim.shots.fire(at.x, at.y, (dx / len) * v, (dy / len) * v, life, load);
  }
  sim.happened.push({ is: 'shot', item: it.kind, x: at.x + it.hx * 0.8, y: at.y + it.hy * 0.8 });
}

/** Up, over everything, and down where the target was. */
function lob(sim: Sim, spot: number, it: Placed, s: Stats, w: Wasp): void {
  const at = sim.level.spots[spot];
  for (let i = 0; i < s.pellets; i++) {
    const on = (i - (s.pellets - 1) / 2) * SLICE_GAP;
    const dx = w.x + it.hx * on - at.x;
    const dy = w.y + it.hy * on - at.y;
    const life = Math.max(24, Math.ceil((far(dx, dy) / s.speed) * TICK_RATE));
    sim.shots.fire(
      at.x,
      at.y,
      dx / life,
      dy / life,
      life,
      shell(spot, s, { how: LOB, splash: s.splash, burns: s.burns }),
    );
  }
  sim.happened.push({ is: 'shot', item: it.kind, x: at.x, y: at.y });
}
const SLICE_GAP = 1.5;

/** Goes round slowly, one way. */
function sweep(it: Placed, by: number): void {
  const hx = it.hx - it.hy * by;
  const hy = it.hy + it.hx * by;
  const len = far(hx, hy);
  it.hx = hx / len;
  it.hy = hy / len;
}

/** Only runs, and so only uses power, while there is something for it to blow. */
function blow(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const at = sim.level.spots[spot];
  const face = sim.facing(it);
  if (s.sweep > 0) {
    // Half a turn right, then half a turn left, about the way it was pointed.
    const side = Math.floor(sim.tick / 150) % 2 ? 1 : -1;
    steer(it, (face.x - face.y * side) * HALF, (face.y + face.x * side) * HALF, s.sweep);
  } else steer(it, face.x, face.y, s.turn);
  const seen = sim.view(s.range, spot);
  const way = { x: it.hx, y: it.hy };
  for (const w of sim.wasps) {
    if (w.health <= 0 || !seen[sim.room.cell(w.x, w.y)] || !inBeam(at, way, s.range, s.spread, w.x, w.y)) continue;
    it.busy = true;
    // Strongest close to.
    sim.gust(w, it.hx * s.push, it.hy * s.push, 1 - (0.5 * far(w.x - at.x, w.y - at.y)) / s.range);
  }
  // `windup` remembers whether there was steam to move, between the ticks when it moves.
  if (!sim.steam.any) it.windup = 0;
  else if ((sim.tick + spot) % 6 !== 0) it.busy ||= it.windup > 0;
  if (!sim.steam.any || (sim.tick + spot) % 6 !== 0) return;
  it.windup = 0;
  const { room, steam } = sim;
  for (let c = 0; c < room.cells; c++) {
    if (!seen[c] || steam.thick[c] < 0.02 || !inBeam(at, way, s.range, s.spread, room.x(c), room.y(c))) continue;
    it.windup = 1;
    it.busy = true;
    steam.blow(c, it.hx, it.hy, Math.min(0.8, s.push * 1.4));
  }
}
const HALF = Math.sqrt(0.5);

function boil(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const at = sim.level.spots[spot];
  if (it.windup > 0) {
    it.windup--;
    // Out of the spout and round about it.
    sim.steam.add(at, s.steam);
    for (const [dx, dy] of ROUND) {
      const p = { x: at.x + dx * s.range * 0.5, y: at.y + dy * s.range * 0.5 };
      if (sim.room.open(sim.room.cell(p.x, p.y))) sim.steam.add(p, s.steam * 0.5);
    }
    if (it.windup === 0) it.reload = s.reload;
    return;
  }
  if (it.reload > 0) return;
  // `held` is 1 while the kettle is on, so that the first boil takes as long as the rest.
  if (it.held === 0) {
    it.held = 1;
    it.reload = s.reload;
    return;
  }
  it.windup = s.windup;
  sim.happened.push({ is: 'boil', x: at.x, y: at.y });
  if (s.push === 0) return;
  sim.happened.push({ is: 'whistle', x: at.x, y: at.y });
  for (const w of sim.wasps) {
    const d = far(w.x - at.x, w.y - at.y);
    if (d < s.range) sim.startle(w, (w.x - at.x) / (d || 1), (w.y - at.y) / (d || 1), s.push);
  }
}
const ROUND = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Waits, charged, for a wasp to come in front of it, then cooks everything there until it pings. */
function heat(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const at = sim.level.spots[spot];
  const face = sim.facing(it);
  if (s.sweep > 0) sweep(it, s.sweep);
  else steer(it, face.x, face.y, s.turn);
  if (it.reload > 0) return;
  const seen = sim.view(s.range, spot);
  const way = { x: it.hx, y: it.hy };
  const inside = sim.wasps.filter(
    (w) => w.health > 0 && seen[sim.room.cell(w.x, w.y)] && inBeam(at, way, s.range, s.spread, w.x, w.y),
  );
  if (it.windup === 0) {
    if (inside.length === 0) return;
    it.windup = s.windup;
  }
  it.busy = true;
  for (const w of inside) {
    w.heat += s.damage;
    if (w.heat < w.health) continue;
    sim.happened.push({ is: 'pop', x: w.x, y: w.y });
    sim.hurt(w, w.health * 6, it);
  }
  if (--it.windup > 0) return;
  it.reload = s.reload;
  if (s.reload > 0) sim.happened.push({ is: 'ping', x: at.x, y: at.y });
}

function zap(sim: Sim, spot: number, it: Placed, s: Stats): void {
  const at = sim.level.spots[spot];
  const seen = sim.view(s.range, spot);
  const near = sim.wasps.filter(
    (w) => w.health > 0 && seen[sim.room.cell(w.x, w.y)] && far(w.x - at.x, w.y - at.y) <= s.range,
  );
  it.busy = near.length > 0;
  if (near.length === 0 || it.reload > 0) return;
  // An arc picks its victims. The ordinary kind hurts everything.
  if (s.bounce > 0) {
    near.sort((a, b) => far(a.x - at.x, a.y - at.y) - far(b.x - at.x, b.y - at.y) || a.id - b.id);
    near.length = Math.min(near.length, s.bounce + 1);
  }
  for (const w of near) {
    sim.happened.push({ is: 'zap', x: w.x, y: w.y, from: spot });
    sim.hurt(w, s.damage, it);
  }
  // They can hear it, so every zap teaches them, not only the deaths.
  sim.scare(at, s.fear * 0.35, s.range + 1);
  it.reload = s.reload;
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
