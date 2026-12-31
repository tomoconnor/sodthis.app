import type * as THREE from 'three';
import { FLOOR, type Level, TALL, WALL, WORKTOP } from '../sim';
import { merged } from './merge';
import { box, TOPS, tube } from './models';

const noise = (a: number, b: number): number => {
  let t = Math.imul(a + 811, 374761393) ^ Math.imul(b + 577, 668265263);
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 0x100000000;
};

/** The wrecked bakery: floor, walls, units, the cake stand, nests and mess. None of it moves. */
export function roomModel(level: Level): THREE.Mesh {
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
        const tall = TOPS[WALL] - (edge ? 0 : 0.1 + n * 0.45);
        add(box(1, tall, 1, x + 0.5, tall / 2, y + 0.5, edge ? 0x7d5a68 : 0xa06a72));
        if (edge) add(box(1.02, 0.12, 1.02, x + 0.5, tall + 0.05, y + 0.5, 0x96707c));
        continue;
      }
      // Checked tiles, a few of them cracked or gone.
      const gone = n > 0.965 && kind === FLOOR;
      const light = (x + y) % 2 === 0;
      const colour = gone ? 0x8a7468 : n > 0.9 ? (light ? 0xe0cdb4 : 0xc48f86) : light ? 0xf1e0c6 : 0xd9a59a;
      add(box(0.96, 0.1, 0.96, x + 0.5, gone ? -0.12 : -0.05, y + 0.5, colour));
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
          box(wide - 0.14, top - 0.14, deep - 0.14, cx, (top - 0.14) / 2, cz, 0x5f8c8a),
          box(wide, 0.14, deep, cx, top - 0.07, cz, 0xf2dcae),
          box(wide * 0.36, 0.34, 0.06, cx - wide * 0.23, 0.36, cz + deep / 2 - 0.05, 0x86b3ac),
          box(wide * 0.36, 0.34, 0.06, cx + wide * 0.23, 0.36, cz + deep / 2 - 0.05, 0x86b3ac),
        );
      } else {
        add(
          box(wide - 0.06, top, deep - 0.06, cx, top / 2, cz, 0x54506e),
          box(wide, 0.1, deep, cx, top - 0.02, cz, 0x8a86ab),
          box(wide - 0.4, 0.6, 0.06, cx, 0.62, cz + deep / 2, 0x2b2a3d),
          box(wide - 0.6, 0.38, 0.08, cx, 0.62, cz + deep / 2 + 0.01, 0xf0894a),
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

  // Mess: flour, crumbs, plates and lost rolls, never where anything can be put.
  const clear = (x: number, y: number) =>
    at(Math.floor(x), Math.floor(y)) === FLOOR &&
    [...level.spots, ...level.nests].every((s) => Math.abs(s.x - x) > 1.3 || Math.abs(s.y - y) > 1.3);
  for (let i = 0; i < 90; i++) {
    const x = 1 + noise(i, 1) * (w - 2);
    const y = 1 + noise(i, 2) * (h - 2);
    if (!clear(x, y)) continue;
    const a = noise(i, 3) * 6;
    const pick = i % 6;
    if (pick === 0) add(tube(0.55, 0.6, 0.02, x, 0.012 + i * 0.0002, y, 0xf6dcc0, 9));
    else if (pick === 1) add(turned(box(0.5, 0.18, 0.24, x, 0.09, y, 0xc98a4a), a));
    else if (pick === 2) add(tube(0.28, 0.2, 0.05, x, 0.04, y, 0xb7a5b4, 12));
    else if (pick === 3) add(turned(box(0.9, 0.07, 0.2, x, 0.05, y, 0x7a5a44), a));
    else add(turned(box(0.12, 0.08, 0.1, x, 0.04, y, 0xb98350), a));
  }
  return merged(parts);
}
