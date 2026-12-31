import { BLADE_REACH, WING_THICK } from './constants';
import type { Level, Rect } from './types';

/** Circle that holds the hull and blade, so the dozer can always turn on the spot. */
export const dozerRadius = (width: number): number => {
  const half = width / 2 + WING_THICK;
  return Math.sqrt(half * half + BLADE_REACH * BLADE_REACH);
};

/** Every blade width the player could own. */
export function bladeWidths(level: Level): number[] {
  const all = new Set([level.dozer.width]);
  for (const p of level.pads) if (p.buy.kind === 'dozer' && p.buy.stats.width) all.add(p.buy.stats.width);
  return [...all].sort((a, b) => a - b);
}

export function fillRect(a: Uint8Array, w: number, r: Rect, v: number): void {
  for (let z = r.z; z < r.z + r.d; z++) a.fill(v, z * w + r.x, z * w + r.x + r.w);
}

/** Walls plus every gate that is still locked. */
export function solidCells(level: Level, gateOpen: readonly boolean[]): Uint8Array {
  const solid = level.walls.slice();
  level.gates.forEach((g, i) => {
    if (!gateOpen[i]) fillRect(solid, level.w, g, 1);
  });
  return solid;
}

/** Calls `visit` for each cell within `r` of the edge or middle of the cells where `from` is 1 and that border a 0. */
function dilate(from: Uint8Array, w: number, h: number, r: number, box: boolean, visit: (c: number) => void): void {
  const n = Math.ceil(r) + 1;
  const offsets: [number, number][] = [];
  for (let z = -n; z <= n; z++) {
    for (let x = -n; x <= n; x++) {
      const dx = box ? Math.max(0, Math.abs(x) - 0.5) : x;
      const dz = box ? Math.max(0, Math.abs(z) - 0.5) : z;
      if (box ? dx * dx + dz * dz < r * r : dx * dx + dz * dz <= r * r) offsets.push([x, z]);
    }
  }
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const c = z * w + x;
      if (!from[c]) continue;
      const inside =
        x > 0 && x < w - 1 && z > 0 && z < h - 1 && from[c - 1] && from[c + 1] && from[c - w] && from[c + w];
      if (inside) {
        visit(c);
        continue;
      }
      for (const [ox, oz] of offsets) {
        const xx = x + ox;
        const zz = z + oz;
        if (xx >= 0 && xx < w && zz >= 0 && zz < h) visit(zz * w + xx);
      }
    }
  }
}

/** Cells where the middle of a dozer with this blade can be. */
export function standable(solid: Uint8Array, w: number, h: number, width: number): Uint8Array {
  const out = new Uint8Array(w * h).fill(1);
  dilate(solid, w, h, dozerRadius(width), true, (c) => {
    out[c] = 0;
  });
  return out;
}

/** Rise of the ground per cell beyond the blade's reach. At 1, a layer of gems could rest on the slope; at 2 it cannot. */
export const EDGE_RISE = 2;

/**
 * Ground height in gems. Zero wherever every blade can clear, and rising beyond that,
 * so a gem left near a wall or in a corner always rolls back into reach.
 */
export function groundHeights(solid: Uint8Array, w: number, h: number, widths: readonly number[]): Uint8Array {
  const reach = new Uint8Array(w * h).fill(1);
  for (const width of widths) {
    const covered = new Uint8Array(w * h);
    dilate(standable(solid, w, h, width), w, h, width / 2, false, (c) => {
      covered[c] = 1;
    });
    for (let c = 0; c < reach.length; c++) reach[c] &= covered[c];
  }
  const ground = new Uint8Array(w * h).fill(255);
  let edge: number[] = [];
  for (let c = 0; c < reach.length; c++) {
    if (!reach[c] || solid[c]) continue;
    ground[c] = 0;
    edge.push(c);
  }
  for (let d = EDGE_RISE; edge.length > 0 && d < 255; d += EDGE_RISE) {
    const next: number[] = [];
    for (const c of edge) {
      for (const n of [c - 1, c + 1, c - w, c + w]) {
        if (n < 0 || n >= ground.length || solid[n] || ground[n] !== 255) continue;
        ground[n] = d;
        next.push(n);
      }
    }
    edge = next;
  }
  // Only cells no dozer can ever reach stay at 255. The loader rejects a map that has any on open ground.
  return ground;
}

/** Marks every cell joined to `start` by steps up, down, left or right through cells where `open` is 1. */
export function flood(open: Uint8Array, w: number, start: number): Uint8Array {
  const seen = new Uint8Array(open.length);
  if (!open[start]) return seen;
  const stack = [start];
  seen[start] = 1;
  while (stack.length > 0) {
    const c = stack.pop() as number;
    for (const n of [c - 1, c + 1, c - w, c + w]) {
      if (n < 0 || n >= open.length || seen[n] || !open[n]) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  return seen;
}
