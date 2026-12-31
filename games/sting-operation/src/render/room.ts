import type * as THREE from 'three';
import { FLOOR, type Level, TALL, WALL, WORKTOP } from '../sim';
import { merged } from './merge';
import { box, TOPS, tube } from './models';

const noise = (a: number, b: number): number => {
  let t = Math.imul(a + 811, 374761393) ^ Math.imul(b + 577, 668265263);
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 0x100000000;
};

const FLOOR_COLOUR = 0x56707c;

/** The bakery: floor, walls, units, the cake stand, nests and mess. Less of a wreck with every repair. None of it moves. */
export function roomModel(level: Level, repairs: number): THREE.Mesh {
  const { w, h, height } = level;
  const parts: THREE.Mesh[] = [];
  const add = (...m: THREE.Mesh[]) => parts.push(...m);
  const turned = (m: THREE.Mesh, y: number, z = 0): THREE.Mesh => {
    m.rotation.set(0, y, z);
    return m;
  };
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? WALL : height[y * w + x]);
  add(box(w + 8, 0.2, h + 8, w / 2, -0.32, h / 2, 0x3b2f3a));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const kind = at(x, y);
      const n = noise(x, y);
      if (kind === WALL) {
        const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        // Broken along the top, except round the outside.
        const tall = TOPS[WALL] - (edge ? 0 : (0.1 + n * 0.45) * (1 - repairs / 14));
        add(box(1, tall, 1, x + 0.5, tall / 2, y + 0.5, edge ? 0x54424f : 0x7a5f70));
        if (edge) add(box(1.02, 0.12, 1.02, x + 0.5, tall + 0.05, y + 0.5, 0x6b5565));
        continue;
      }
      // Plain and cool, so that wasps, cake and defences are the only bright things in the room.
      add(box(1, 0.1, 1, x + 0.5, -0.05, y + 0.5, FLOOR_COLOUR));
    }
  }

  // Units are drawn as whole blocks, so work out where each one starts and how big it is.
  const done = new Set<number>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const kind = at(x, y);
      if (done.has(y * w + x) || (kind !== WORKTOP && kind !== TALL)) continue;
      let wide = 1;
      while (at(x + wide, y) === kind) wide++;
      let deep = 1;
      while (at(x, y + deep) === kind) deep++;
      for (let j = 0; j < deep; j++) for (let i = 0; i < wide; i++) done.add((y + j) * w + x + i);
      const cx = x + wide / 2;
      const cz = y + deep / 2;
      const top = TOPS[kind];
      if (kind === WORKTOP) {
        add(
          box(wide - 0.14, top - 0.14, deep - 0.14, cx, (top - 0.14) / 2, cz, 0x3d5058),
          box(wide, 0.14, deep, cx, top - 0.07, cz, 0xa3b5b8),
          box(wide * 0.36, 0.34, 0.06, cx - wide * 0.23, 0.36, cz + deep / 2 - 0.05, 0x55707a),
          box(wide * 0.36, 0.34, 0.06, cx + wide * 0.23, 0.36, cz + deep / 2 - 0.05, 0x55707a),
        );
      } else {
        add(
          box(wide - 0.06, top, deep - 0.06, cx, top / 2, cz, 0x3f3c56),
          box(wide, 0.1, deep, cx, top - 0.02, cz, 0x7a7899),
          box(wide - 0.4, 0.6, 0.06, cx, 0.62, cz + deep / 2, 0x2b2a3d),
          box(wide - 0.6, 0.38, 0.08, cx, 0.62, cz + deep / 2 + 0.01, 0x8a5a4a),
          box(wide - 0.5, 0.07, 0.12, cx, 1.06, cz + deep / 2 + 0.03, 0xc9d3d8),
        );
      }
    }
  }

  // The stand the cake sits on.
  const { cake } = level;
  add(
    tube(0.3, 0.55, 0.16, cake.x, TOPS[WORKTOP] + 0.08, cake.y, 0xf7f3ea, 20),
    tube(1.08, 1.02, 0.08, cake.x, TOPS[WORKTOP] + 0.2, cake.y, 0xffffff, 24),
  );

  for (const n of level.nests) {
    const { x, y } = n;
    for (const [r, up, colour] of [
      [0.6, 0.35, 0xb39a78],
      [0.74, 0.72, 0xc9b08c],
      [0.62, 1.12, 0xb39a78],
      [0.36, 1.45, 0xc9b08c],
    ] as const)
      add(tube(r * 0.86, r, 0.42, x, up, y, colour, 9));
    add(tube(0.2, 0.2, 0.06, x, 0.72, y + 0.72, 0x2b2430, 8));
    parts[parts.length - 1].rotation.x = Math.PI / 2;
  }

  // A little mess, in shades of the floor so that it never looks like something to deal with.
  const clear = (x: number, y: number) =>
    at(Math.floor(x), Math.floor(y)) === FLOOR &&
    [...level.spots, ...level.nests].every((s) => Math.abs(s.x - x) > 1.3 || Math.abs(s.y - y) > 1.3);
  for (let i = 0; i < 44 - repairs * 3; i++) {
    const x = 1 + noise(i, 1) * (w - 2);
    const y = 1 + noise(i, 2) * (h - 2);
    if (!clear(x, y)) continue;
    const long = i % 3 === 0 ? 0.8 : 0.22;
    add(turned(box(long, 0.07, 0.18, x, 0.03, y, i % 2 ? 0x4a616c : 0x647f8b), noise(i, 3) * 6));
  }
  return merged(parts);
}
