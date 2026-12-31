import { CROPS, type Farm, PLOT, plotCorner, T, TALL, WIDE } from '../sim';
import { box } from './sprites';

type Ctx = CanvasRenderingContext2D;

/** The farm sits in the middle of a square of land this many tiles across. */
export const MARGIN = 3;

/** A number from 0 to 1 that is always the same for the same place. */
export function dice(x: number, y: number, salt = 0): number {
  let t = Math.imul(x | 0, 0x1f123bb5) ^ Math.imul(y | 0, 0x5f356495) ^ Math.imul(salt + 1, 0x6c8e9cf5);
  t = Math.imul(t ^ (t >>> 15), 0x2c1b3c6d);
  t = Math.imul(t ^ (t >>> 12), 0x297a2d39);
  return ((t ^ (t >>> 15)) >>> 0) / 0x100000000;
}
/** Smooth hills and hollows between 0 and 1, `size` tiles across. */
function lumps(x: number, y: number, size: number, salt: number): number {
  const u = x / size;
  const v = y / size;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const a = u - i;
  const b = v - j;
  const p = a * a * (3 - 2 * a);
  const q = b * b * (3 - 2 * b);
  const top = dice(i, j, salt) * (1 - p) + dice(i + 1, j, salt) * p;
  const low = dice(i, j + 1, salt) * (1 - p) + dice(i + 1, j + 1, salt) * p;
  return top * (1 - q) + low * q;
}
/** Where the river is, going down the map. */
export function riverAt(y: number): number {
  // Beside the valley for all of its length, and wandering far across the world after that. See RIVER in the sim.
  const past = Math.max(0, Math.abs(y - 30) - 90);
  const far = Math.sign(y - 30) * Math.sin(past / 190) * Math.min(1, past / 200) * 330;
  return far - 11.5 - 13 * (1 - Math.cos((y - 30) / 40)) + 1.5 * Math.sin(y / 19 + 1);
}
const riverWide = (y: number): number =>
  6 + Math.sin(y / 31) * 1.6 + Math.min(12, Math.max(0, Math.abs(y - 30) - 90) * 0.04);

export interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Whether a place is on the farm, or within `by` of it. */
const nearFarm = (farm: Farm, x: number, y: number, by: number): boolean =>
  [-by, by].some((dx) => [-by, by].some((dy) => farm.owns(Math.floor(x + dx), Math.floor(y + dy))));

/** On its own as well, because hills and deserts are painted over it. */
export function river(c: Ctx, a: Area): void {
  for (const [colour, extra] of [
    ['#d9c48c', 1.2],
    ['#3f8fb5', 0],
    ['#5cb1d1', -2.2],
  ] as const) {
    c.fillStyle = colour;
    c.beginPath();
    for (let y = a.y0 - 4; y <= a.y1 + 4; y += 2) c.lineTo(riverAt(y) - riverWide(y) - extra, y);
    for (let y = a.y1 + 4; y >= a.y0 - 4; y -= 2) c.lineTo(riverAt(y) + riverWide(y) + extra, y);
    c.fill();
  }
}

/** Wild land: meadow, woods and the river. The same place always looks the same, at any size. */
export function* wild(c: Ctx, a: Area, farm: Farm, fine: boolean): Generator<void> {
  c.fillStyle = '#74ac58';
  c.fillRect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
  // Meadows of slightly different greens.
  const patch = 9;
  for (let j = Math.floor(a.y0 / patch) - 1; j <= a.y1 / patch + 1; j++)
    for (let i = Math.floor(a.x0 / patch) - 1; i <= a.x1 / patch + 1; i++) {
      const k = lumps(i * patch, j * patch, 60, 5);
      c.fillStyle = k > 0.56 ? '#80b65c' : k < 0.4 ? '#69a153' : '#74ac58';
      c.beginPath();
      const r = patch * (0.7 + dice(i, j, 2) * 0.5);
      c.ellipse((i + dice(i, j, 3)) * patch, (j + dice(i, j, 4)) * patch, r, r * 0.8, 0, 0, 7);
      c.fill();
    }
  yield;
  river(c, a);
  yield;
  const step = 2;
  let row = 0;
  for (let j = Math.floor(a.y0 / step) - 2; j <= a.y1 / step + 2; j++) {
    for (let i = Math.floor(a.x0 / step) - 2; i <= a.x1 / step + 2; i++) {
      const x = (i + 0.2 + dice(i, j, 6) * 0.6) * step;
      const y = (j + 0.2 + dice(i, j, 7) * 0.6) * step;
      if (nearFarm(farm, x, y, 2.4)) continue;
      if (Math.abs(x - riverAt(y)) < riverWide(y) + 2) continue;
      const wood = lumps(x, y, 34, 8) * 0.75 + lumps(x, y, 11, 9) * 0.25;
      const chance = dice(i, j, 10);
      if (chance < (wood - 0.44) * 3.4) tree(c, x, y, 0.9 + dice(i, j, 11) * 0.5, dice(i, j, 12), fine);
      else if (fine && chance > 0.93) flower(c, x, y, dice(i, j, 13));
      else if (fine && chance > 0.86) {
        c.fillStyle = '#5c9449';
        for (const d of [-0.12, 0, 0.12]) c.fillRect(x + d, y - Math.abs(d), 0.06, 0.22);
      }
    }
    if (++row % 8 === 0) yield;
  }
}
function tree(c: Ctx, x: number, y: number, r: number, kind: number, fine: boolean): void {
  const [dark, mid, light] = kind > 0.5 ? ['#2f6b3f', '#458a4c', '#61a857'] : ['#3a7440', '#549549', '#78b352'];
  c.fillStyle = '#24342040';
  c.beginPath();
  c.ellipse(x + 0.3 * r, y + 0.35 * r, r, r * 0.6, 0, 0, 7);
  c.fill();
  for (const [colour, dy, k] of [
    [dark, 0, 1],
    [mid, -0.3, 0.85],
    [light, -0.55, 0.5],
  ] as const) {
    if (!fine && colour === light) continue;
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x - (1 - k) * 0.4, y - 0.5 * r + dy * r, r * k, 0, 7);
    c.fill();
  }
}
function flower(c: Ctx, x: number, y: number, kind: number): void {
  c.fillStyle = kind < 0.4 ? '#fff6e6' : kind < 0.7 ? '#ffd95e' : '#f49ab8';
  for (const [dx, dy] of [
    [0, 0],
    [0.3, 0.16],
    [0.1, 0.36],
  ]) {
    c.beginPath();
    c.arc(x + dx, y + dy, 0.09, 0, 7);
    c.fill();
  }
}

/** The farm's own ground: grass, soil, roads and pipes, and the fence round it. */
export function farmGround(c: Ctx, farm: Farm, a: Area): void {
  const x0 = Math.max(0, Math.floor(a.x0));
  const y0 = Math.max(0, Math.floor(a.y0));
  const x1 = Math.min(WIDE, Math.ceil(a.x1));
  const y1 = Math.min(TALL, Math.ceil(a.y1));
  c.fillStyle = '#95cf68';
  farm.owned.forEach((on, plot) => {
    const [x, y] = plotCorner(plot);
    if (on) c.fillRect(x - 0.4, y - 0.4, PLOT + 0.8, PLOT + 0.8);
  });
  const at = (x: number, y: number): number => (farm.owns(x, y) ? farm.tile[y * WIDE + x] : -1);
  const earth = (x: number, y: number): boolean => at(x, y) === T.soil || at(x, y) === T.crop;
  const flowing = farm.flowing();
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * WIDE + x;
      const t = farm.tile[i];
      if (t === T.grass || t === T.silo || t === T.well || t === T.house || t === T.factory || t === T.depot) {
        const k = dice(x, y, 20);
        if (t === T.grass && k < 0.05) flower(c, x + 0.3, y + 0.3, dice(x, y, 21));
        if (k > 0.72) {
          c.fillStyle = k > 0.86 ? '#7dba54' : '#aee082';
          for (const d of [0, 0.1, 0.2])
            c.fillRect(x + 0.25 + k * 0.3 + d, y + 0.4 + k * 0.2 - (d === 0.1 ? 0.06 : 0), 0.05, 0.16);
        }
      } else if (t === T.soil || t === T.crop) {
        const wet = farm.can[i] === 1;
        // A dark lip below makes it look dug in.
        c.fillStyle = '#6aa049';
        if (!earth(x, y + 1)) c.fillRect(x, y + 1, 1, 0.1);
        c.fillStyle = wet ? '#6f4530' : '#9a6440';
        c.fillRect(x, y, 1.01, 1.01);
        c.fillStyle = wet ? '#5b3626' : '#855333';
        for (const d of [0.12, 0.45, 0.78]) c.fillRect(x, y + d, 1.01, 0.13);
        if (!earth(x, y - 1)) {
          c.fillStyle = '#5f3a26';
          c.fillRect(x, y, 1, 0.1);
        }
        if (t === T.soil && farm.memory[i] > 0) {
          c.fillStyle = ['#ffcf4a', '#ffd84f', '#e2447e', '#ec4a3f'][farm.memory[i] - 1];
          c.fillRect(x + 0.44, y + 0.44, 0.12, 0.12);
        }
      } else if (t === T.road) {
        const joins = (dx: number, dy: number): boolean => at(x + dx, y + dy) === T.road;
        const r = 0.28;
        const corners = [
          joins(-1, 0) || joins(0, -1) ? 0 : r,
          joins(1, 0) || joins(0, -1) ? 0 : r,
          joins(1, 0) || joins(0, 1) ? 0 : r,
          joins(-1, 0) || joins(0, 1) ? 0 : r,
        ];
        c.fillStyle = '#b98f5c';
        c.beginPath();
        c.roundRect(x, y + (joins(0, 1) ? 0 : 0.1), 1, 1, corners);
        c.fill();
        c.fillStyle = '#ecd2a0';
        c.beginPath();
        c.roundRect(x, y, 1.01, joins(0, 1) ? 1.01 : 0.98, corners);
        c.fill();
        c.fillStyle = '#d9b983';
        for (let n = 0; n < 3; n++) {
          c.beginPath();
          c.arc(x + 0.2 + dice(x, y, 30 + n) * 0.6, y + 0.2 + dice(x, y, 40 + n) * 0.6, 0.05, 0, 7);
          c.fill();
        }
        // A drain cover shows the pipe beneath.
        if (farm.under[i]) {
          box(c, x + 0.27, y + 0.27, 0.46, 0.46, 0.1, '#7d6a4c');
          box(c, x + 0.31, y + 0.31, 0.38, 0.38, 0.07, flowing[i] ? '#5fd0e8' : '#aab4b5');
          for (const d of [0.4, 0.5, 0.6]) box(c, x + d - 0.025, y + 0.31, 0.05, 0.38, 0, '#7d6a4c');
        }
      } else if (t === T.pipe) {
        const on = flowing[i] === 1;
        const joins = (dx: number, dy: number): boolean =>
          at(x + dx, y + dy) === T.pipe ||
          at(x + dx, y + dy) === T.well ||
          (at(x + dx, y + dy) === T.road && farm.under[i + dx + dy * WIDE] === 1);
        for (const [colour, w, dy] of [
          ['#24342040', 0.34, 0.1],
          [on ? '#2b7391' : '#6f7a7d', 0.34, 0],
          [on ? '#5fd0e8' : '#aab4b5', 0.2, -0.03],
        ] as const) {
          c.fillStyle = colour;
          const m = (1 - w) / 2;
          c.beginPath();
          c.roundRect(x + m, y + m + dy, w, w, 0.08);
          if (joins(1, 0)) c.rect(x + 0.5, y + m + dy, 0.51, w);
          if (joins(-1, 0)) c.rect(x, y + m + dy, 0.5, w);
          if (joins(0, 1)) c.rect(x + m, y + 0.5 + dy, w, 0.51);
          if (joins(0, -1)) c.rect(x + m, y + dy, w, 0.5);
          c.fill();
        }
      }
    }
  for (const p of farm.places)
    if (p.kind === 'paddock') paddock(c, p.at % WIDE, Math.floor(p.at / WIDE), farm.joined(p));
  fence(c, farm);
}
/** Three tiles by three of grass, with rails round it, and a gate while it is on a road. */
function paddock(c: Ctx, x: number, y: number, open: boolean): void {
  box(c, x + 0.06, y + 0.06, 2.88, 2.88, 0.25, '#7fbf57');
  for (const [dx, dy] of [
    [0.6, 0.8],
    [2.1, 0.6],
    [1.3, 1.9],
    [2.4, 2.2],
    [0.5, 2.3],
  ])
    for (const d of [0, 0.1, 0.2]) box(c, x + dx + d, y + dy - (d === 0.1 ? 0.06 : 0), 0.05, 0.17, 0, '#66a645');
  const rail = open ? '#c98f55' : '#8f9a9c';
  const post = open ? '#8a5a33' : '#6f7a7d';
  for (const d of [0.02, 0.2]) {
    box(c, x + 0.05, y + d, 2.9, 0.08, 0.03, rail);
    box(c, x + 0.05, y + 2.65 + d, 2.9, 0.08, 0.03, rail);
  }
  box(c, x + 0.04, y + 0.05, 0.09, 2.8, 0.03, rail);
  box(c, x + 2.87, y + 0.05, 0.09, 2.8, 0.03, rail);
  for (const i of [0, 1, 2, 3])
    for (const j of [0, 1, 2, 3]) {
      if (i % 3 > 0 && j % 3 > 0) continue;
      box(c, x + 0.02 + i * 0.945, y - 0.1 + j * 0.9, 0.13, 0.36, 0.04, post);
    }
  // A trough.
  box(c, x + 1.1, y + 0.42, 0.8, 0.26, 0.06, '#8a5a33');
  box(c, x + 1.16, y + 0.45, 0.68, 0.14, 0.04, '#e0b04c');
}

/** Rails wherever the farm meets land that is not part of it. */
function fence(c: Ctx, farm: Farm): void {
  const e = 0.55;
  for (const [colour, dy] of [
    ['#24342038', 0.2],
    ['#fff6e6', 0],
  ] as const)
    farm.owned.forEach((on, plot) => {
      if (!on) return;
      const [x0, y0] = plotCorner(plot);
      const [x1, y1] = [x0 + PLOT, y0 + PLOT];
      // Runs past a corner only if the fence turns there.
      const left = farm.owns(x0 - 1, y0) ? 0 : e;
      const right = farm.owns(x1, y0) ? 0 : e;
      const top = farm.owns(x0, y0 - 1) ? 0 : e;
      const low = farm.owns(x0, y1) ? 0 : e;
      for (const [edge, y] of [
        [top, y0 - e],
        [low, y1 + e - 0.2],
      ]) {
        if (!edge) continue;
        for (const d of [0, 0.2]) box(c, x0 - left, y - 0.35 + d + dy, PLOT + left + right, 0.09, 0.04, colour);
        for (let x = x0; x <= x1; x += PLOT / 6) box(c, x - 0.06, y - 0.5 + dy, 0.14, 0.55, 0.05, colour);
      }
      for (const [edge, x] of [
        [left, x0 - e],
        [right, x1 + e - 0.1],
      ]) {
        if (!edge) continue;
        box(c, x, y0 - top - 0.3 + dy, 0.1, PLOT + top + low, 0.04, colour);
        for (let y = y0; y <= y1; y += PLOT / 6) box(c, x - 0.02, y - 0.5 + dy, 0.14, 0.55, 0.05, colour);
      }
    });
}

/** Which drawing a growing crop needs: 0 to 2 while growing, 3 when ripe. */
export function stageOf(farm: Farm, at: number): 0 | 1 | 2 | 3 {
  if (farm.ripe(at)) return 3;
  return Math.min(2, Math.floor((farm.age[at] / farm.daysFor(CROPS[farm.crop[at]])) * 3)) as 0 | 1 | 2;
}
