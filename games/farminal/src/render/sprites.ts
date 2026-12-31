import type { Animal, Crop, Good } from '../sim';

type Ctx = CanvasRenderingContext2D;

/** Things that stand up from the ground. Drawn in tile units, with 0,0 at the top left of the tile. */
export type Sprite =
  | `${Crop}${0 | 1 | 2 | 3}`
  | `house${number}`
  | 'hedge'
  | 'hedge-down'
  | 'gate'
  | 'gate-down'
  | 'factory'
  | 'depot'
  | 'drone'
  | Animal
  | 'well'
  | 'silo'
  | 'silo-off'
  | 'hand'
  | 'cloud';

/** Room round the tile, so that tall things and swaying are not cut off. */
export const BOX = { left: 0.5, top: 1.5, width: 2, height: 2.6 } as const;
/** The same for things that cover more than one tile. */
export const BIG = { left: 0.5, top: 2.2, width: 4, height: 5 } as const;
export const boxOf = (name: Sprite): typeof BOX | typeof BIG =>
  name.startsWith('house') || name === 'factory' || name === 'depot' ? BIG : BOX;
export const SWAYS = 6;

const SHADOW = '#2434203d';

function disc(c: Ctx, x: number, y: number, r: number, fill: string, ry = r): void {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
  c.fill();
}
/** A fat rounded stroke: most things here are made of these. */
function rod(c: Ctx, x1: number, y1: number, x2: number, y2: number, width: number, colour: string): void {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x1, y1);
  c.quadraticCurveTo(x1, (y1 + y2) / 2, x2, y2);
  c.stroke();
}
export function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function leaf(c: Ctx, x: number, y: number, dx: number, dy: number, colour: string): void {
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x + dx * 0.2, y + dy, x + dx, y + dy);
  c.quadraticCurveTo(x + dx * 0.9, y + dy * 0.1, x, y);
  c.fill();
}

const GREEN = ['#4f9a3f', '#69b84c', '#8fd163'];

/** `lean` is how far the top is blown sideways, in tiles. */
const CROPS: Record<Crop, (c: Ctx, stage: number, lean: number) => void> = {
  wheat(c, stage, lean) {
    disc(c, 0.55, 0.86, 0.42, SHADOW, 0.13);
    const tall = [0.16, 0.42, 0.66, 0.8][stage];
    const ripe = stage === 3;
    for (const [x, y, k] of [
      [0.32, 0.62, 0.9],
      [0.68, 0.64, 0.95],
      [0.5, 0.7, 1.08],
      [0.2, 0.84, 0.86],
      [0.8, 0.86, 0.9],
      [0.5, 0.9, 0.96],
    ]) {
      const top = y - tall * k;
      const over = x + lean * tall * k + (x - 0.5) * 0.18;
      rod(c, x, y, over, top, 0.075, ripe ? '#c98f2b' : GREEN[stage === 0 ? 2 : 1]);
      if (stage === 0) leaf(c, x, y - 0.06, 0.13, -0.13, GREEN[2]);
      if (stage === 2) disc(c, over, top, 0.065, '#a9d86b', 0.12);
      if (ripe) {
        disc(c, over + 0.012, top + 0.02, 0.092, '#b9741f', 0.18);
        disc(c, over, top, 0.08, '#ffcf4a', 0.165);
        disc(c, over - 0.02, top - 0.06, 0.035, '#fff0a8', 0.06);
      }
    }
  },
  corn(c, stage, lean) {
    disc(c, 0.55, 0.88, 0.38, SHADOW, 0.13);
    const tall = [0.2, 0.6, 1, 1.18][stage];
    for (const [x, y] of [
      [0.3, 0.74],
      [0.7, 0.88],
    ]) {
      const top = y - tall;
      const over = x + lean * tall * 0.8;
      rod(c, x, y, over, top, 0.1, GREEN[0]);
      for (let i = 0; i < 1 + stage; i++) {
        const h = (i + 0.6) / (1.4 + stage);
        const at = x + (over - x) * h * h;
        const side = i % 2 ? 1 : -1;
        leaf(c, at, y - tall * h, 0.3 * side, -0.2, GREEN[1]);
        leaf(c, at, y - tall * h, -0.24 * side, -0.24, GREEN[2]);
      }
      if (stage === 3) {
        const cob = y - tall * 0.62;
        disc(c, x + 0.1, cob + 0.02, 0.12, '#b9741f', 0.23);
        disc(c, x + 0.09, cob, 0.105, '#ffd84f', 0.21);
        disc(c, x + 0.06, cob - 0.07, 0.035, '#fff3b0', 0.08);
        leaf(c, x + 0.02, cob + 0.24, 0.22, -0.26, GREEN[1]);
        disc(c, over, top - 0.02, 0.05, '#e8b45c', 0.12);
      }
    }
  },
  berries(c, stage, lean) {
    disc(c, 0.54, 0.86, 0.44, SHADOW, 0.14);
    const r = [0.12, 0.24, 0.33, 0.36][stage];
    const y = 0.84 - r * 0.9;
    const x = 0.5 + lean * r * 0.5;
    disc(c, x, y + 0.05, r * 1.12, '#2f6b45');
    disc(c, x - r * 0.5, y + 0.03, r * 0.75, '#3d8653');
    disc(c, x + r * 0.5, y + 0.01, r * 0.75, '#3d8653');
    disc(c, x, y - r * 0.35, r * 0.85, '#56a566');
    if (stage === 2)
      for (const [a, b] of [
        [-0.5, 0],
        [0.4, -0.5],
        [0.5, 0.4],
      ])
        disc(c, x + a * r, y + b * r, 0.045, '#ffffff');
    if (stage === 3)
      for (const [a, b] of [
        [-0.75, 0.1],
        [-0.2, -0.75],
        [0.45, -0.55],
        [0.8, 0.15],
        [0.1, 0.05],
        [-0.35, 0.6],
        [0.45, 0.65],
      ]) {
        disc(c, x + a * r, y + b * r + 0.015, 0.09, '#7a1f4d');
        disc(c, x + a * r, y + b * r, 0.078, '#ff5c96');
        disc(c, x + a * r - 0.022, y + b * r - 0.025, 0.022, '#ffd0e0');
      }
  },
  apples(c, stage, lean) {
    const s = [0.35, 0.65, 0.92, 1][stage];
    disc(c, 0.58, 0.86, 0.5 * s, SHADOW, 0.17 * s);
    const x = 0.5 + lean * s * 0.5;
    const y = 0.8 - 0.72 * s;
    rod(c, 0.5, 0.84, x, y, 0.15 * s, '#7b5233');
    disc(c, x, y + 0.07 * s, 0.5 * s, '#37793f', 0.44 * s);
    disc(c, x - 0.2 * s, y - 0.02, 0.31 * s, '#4c9a49');
    disc(c, x + 0.2 * s, y - 0.04, 0.31 * s, '#4c9a49');
    disc(c, x - 0.04 * s, y - 0.2 * s, 0.33 * s, '#6cbb58');
    if (stage === 3)
      for (const [a, b] of [
        [-0.3, 0.12],
        [0.02, 0.2],
        [0.32, 0.08],
        [-0.16, -0.16],
        [0.18, -0.2],
      ]) {
        disc(c, x + a, y + b + 0.02, 0.098, '#7d1c25');
        disc(c, x + a, y + b, 0.088, '#ec4a3f');
        disc(c, x + a - 0.03, y + b - 0.03, 0.026, '#ffd9cf');
      }
  },
};

function silo(c: Ctx, off: boolean): void {
  disc(c, 0.64, 0.86, 0.5, SHADOW, 0.17);
  const [body, side, roof, top] = off
    ? ['#a9b0ac', '#868f8c', '#77807e', '#919a97']
    : ['#fff0d8', '#dcbf98', '#c9452f', '#f2643d'];
  box(c, 0.12, -0.42, 0.76, 1.3, 0.12, side);
  box(c, 0.12, -0.42, 0.56, 1.3, 0.12, body);
  for (const y of [0.02, 0.38]) box(c, 0.12, y, 0.76, 0.06, 0.03, side);
  disc(c, 0.5, -0.4, 0.42, roof, 0.32);
  disc(c, 0.47, -0.45, 0.36, top, 0.26);
  disc(c, 0.36, -0.54, 0.1, '#ffffff66', 0.06);
  box(c, 0.36, 0.52, 0.26, 0.35, 0.06, '#7b5233');
}

function well(c: Ctx): void {
  disc(c, 0.58, 0.8, 0.46, SHADOW, 0.17);
  disc(c, 0.5, 0.66, 0.4, '#7d8a93', 0.26);
  disc(c, 0.5, 0.54, 0.4, '#c9d3d8', 0.25);
  disc(c, 0.5, 0.54, 0.28, '#2b6f96', 0.16);
  disc(c, 0.45, 0.5, 0.12, '#6fd0ec', 0.05);
  box(c, 0.12, -0.22, 0.09, 0.8, 0.03, '#7b5233');
  box(c, 0.79, -0.22, 0.09, 0.8, 0.03, '#7b5233');
  c.fillStyle = '#c9452f';
  c.beginPath();
  c.moveTo(-0.02, -0.12);
  c.lineTo(0.5, -0.56);
  c.lineTo(1.02, -0.12);
  c.closePath();
  c.fill();
  c.fillStyle = '#f2643d';
  c.beginPath();
  c.moveTo(-0.02, -0.12);
  c.lineTo(0.5, -0.56);
  c.lineTo(0.62, -0.12);
  c.closePath();
  c.fill();
  box(c, -0.02, -0.15, 1.04, 0.08, 0.04, '#a93622');
}

/** `step` is 0 to 1 through a stride. */
function hand(c: Ctx, step: number): void {
  const hop = Math.abs(Math.sin(step * Math.PI * 2)) * 0.07;
  const foot = Math.sin(step * Math.PI * 2) * 0.07;
  disc(c, 0.53, 0.88, 0.27, SHADOW, 0.1);
  box(c, 0.34, 0.68 + Math.min(0, foot), 0.13, 0.2, 0.05, '#4a3428');
  box(c, 0.53, 0.68 - Math.max(0, foot), 0.13, 0.2, 0.05, '#4a3428');
  const y = -hop;
  box(c, 0.27, 0.32 + y, 0.46, 0.42, 0.14, '#f2643d');
  box(c, 0.31, 0.46 + y, 0.38, 0.31, 0.08, '#3b6fa8');
  box(c, 0.36, 0.36 + y, 0.06, 0.16, 0.02, '#3b6fa8');
  box(c, 0.58, 0.36 + y, 0.06, 0.16, 0.02, '#3b6fa8');
  disc(c, 0.5, 0.2 + y, 0.19, '#e9b48c');
  disc(c, 0.43, 0.22 + y, 0.026, '#2b2f38');
  disc(c, 0.57, 0.22 + y, 0.026, '#2b2f38');
  disc(c, 0.5, 0.09 + y, 0.33, '#c98f2b', 0.12);
  disc(c, 0.5, 0.07 + y, 0.32, '#ffcf4a', 0.11);
  disc(c, 0.5, -0.02 + y, 0.18, '#ffcf4a', 0.14);
  box(c, 0.32, 0 + y, 0.36, 0.05, 0.02, '#c9452f');
}

/** One tile's length, growing along the top of the tile or down its left side. Thin, so it hides little. */
function hedge(c: Ctx, down: boolean): void {
  const [w, h] = down ? [0.26, 1.1] : [1.14, 0.2];
  const x = down ? -0.13 : -0.07;
  const y = down ? -0.05 : -0.1;
  box(c, x + 0.05, y + 0.08, w + 0.04, h + 0.06, 0.1, SHADOW);
  box(c, x, y - 0.12, w, h + 0.14, 0.1, '#24512f');
  box(c, x, y - 0.3, w, h + 0.12, 0.1, '#3a7a42');
  for (let i = 0; i < 4; i++) {
    const along = (i + 0.4) / 4;
    const [a, b] = down ? [0.03 * (i % 2 ? 1 : -1), along * h - 0.3] : [along, -0.3 + 0.03 * (i % 2 ? 1 : -1)];
    disc(c, a, b + (down ? 0 : 0.02), 0.09, '#5aa353', 0.075);
  }
}
/** Where a hedge crosses a road. */
function gate(c: Ctx, down: boolean): void {
  const bar = '#fff6e6';
  if (down) {
    box(c, -0.05, -0.26, 0.1, 0.4, 0.03, '#8a5a33');
    box(c, -0.05, 0.62, 0.1, 0.4, 0.03, '#8a5a33');
    box(c, -0.03, -0.12, 0.06, 0.86, 0.02, bar);
    return;
  }
  for (const y of [-0.22, -0.08]) box(c, 0.02, y, 0.96, 0.06, 0.02, bar);
  box(c, -0.05, -0.3, 0.1, 0.42, 0.03, '#8a5a33');
  box(c, 0.95, -0.3, 0.1, 0.42, 0.03, '#8a5a33');
}

/** A gable end: a wall, its shaded side, and a pitched roof. */
function gable(c: Ctx, x: number, y: number, w: number, h: number, wall: string, side: string, roof = '#f2643d'): void {
  const dark = roof === '#f2643d' ? '#c9452f' : '#5f6b72';
  box(c, x, y - h, w, h, 0.05, side);
  box(c, x, y - h, w * 0.76, h, 0.05, wall);
  const top = y - h;
  const rise = w * 0.34;
  c.fillStyle = dark;
  c.beginPath();
  c.moveTo(x - 0.14, top + 0.12);
  c.lineTo(x + w / 2, top - rise);
  c.lineTo(x + w + 0.14, top + 0.12);
  c.closePath();
  c.fill();
  c.fillStyle = roof;
  c.beginPath();
  c.moveTo(x - 0.14, top + 0.04);
  c.lineTo(x + w / 2, top - rise - 0.06);
  c.lineTo(x + w * 0.68, top + 0.04);
  c.closePath();
  c.fill();
}
function pane(c: Ctx, x: number, y: number, s = 0.3): void {
  box(c, x - 0.04, y - 0.04, s + 0.08, s + 0.08, 0.05, '#ffffff');
  box(c, x, y, s, s, 0.03, '#4d7f9c');
  box(c, x, y, s, s * 0.45, 0.03, '#8fd0e8');
}
/** Two tiles by two, with 0,0 at the top left. Each is plainly bigger than the last. */
function house(c: Ctx, level: number): void {
  disc(c, 1.15, 1.8, 1.05, SHADOW, 0.26);
  if (level === 0) {
    // A shack that has seen better days.
    box(c, 0.45, 0.72, 1.15, 1.06, 0.03, '#8a6140');
    box(c, 0.45, 0.72, 0.85, 1.06, 0.03, '#b58a5e');
    for (const x of [0.66, 0.88, 1.1]) box(c, x, 0.76, 0.035, 1, 0.01, '#8a6140');
    c.save();
    c.translate(1, 0.68);
    c.rotate(-0.07);
    box(c, -0.72, -0.16, 1.46, 0.28, 0.06, '#6f7d84');
    box(c, -0.72, -0.2, 1.46, 0.2, 0.06, '#9fb0b8');
    c.restore();
    box(c, 0.98, 1.16, 0.3, 0.62, 0.03, '#5f4028');
    box(c, 0.58, 1.05, 0.26, 0.24, 0.02, '#4d7f9c');
    rod(c, 0.56, 1.02, 0.86, 1.3, 0.05, '#d9b983');
    return;
  }
  if (level >= 4) {
    works(c, level);
    return;
  }
  const chimney = (x: number, y: number): void => {
    box(c, x, y, 0.22, 0.6, 0.03, '#a93622');
    box(c, x - 0.03, y - 0.05, 0.28, 0.11, 0.03, '#7d2a1b');
  };
  if (level === 1) {
    chimney(1.3, 0.05);
    gable(c, 0.28, 1.8, 1.44, 0.98, '#fff0d8', '#dcbf98');
    box(c, 0.84, 1.2, 0.34, 0.6, 0.04, '#7b5233');
    pane(c, 0.42, 1.12, 0.26);
    return;
  }
  if (level === 2) {
    chimney(1.5, -0.35);
    gable(c, 0.12, 1.8, 1.76, 1.35, '#fff0d8', '#dcbf98');
    box(c, 0.84, 1.18, 0.36, 0.62, 0.04, '#7b5233');
    pane(c, 0.3, 1.2);
    for (const x of [0.4, 0.98]) pane(c, x, 0.6, 0.26);
    return;
  }
  chimney(0.25, -0.5);
  gable(c, 0.02, 1.8, 1.96, 1.5, '#fff0d8', '#dcbf98');
  gable(c, 0.78, 1.86, 1.2, 1.2, '#fffaf0', '#e4cda8');
  box(c, 1.2, 1.26, 0.36, 0.6, 0.04, '#2f6f8f');
  disc(c, 1.48, 1.58, 0.03, '#ffcf4a');
  pane(c, 0.18, 1.2);
  pane(c, 0.18, 0.62, 0.26);
  pane(c, 1.02, 0.8, 0.24);
  pane(c, 1.42, 0.8, 0.24);
}
/** From here on the farmhouse is a place of business, and less of a home each time. */
function works(c: Ctx, level: number): void {
  const [tall, wall, side, trim] = [
    [1.35, '#d9774f', '#b45a38', '#fff0d8'],
    [1.9, '#e6dccb', '#bfb29d', '#c9452f'],
    [2.5, '#c9d3d8', '#98a6ae', '#2f6f8f'],
    [3.2, '#93a7b3', '#667a86', '#26343f'],
    [3.6, '#5d7282', '#3d4e5b', '#1b262f'],
  ][level - 4] as [number, string, string, string];
  const top = 1.84 - tall;
  box(c, 0.04, top, 1.92, tall, 0.05, side);
  box(c, 0.04, top, 1.46, tall, 0.05, wall);
  box(c, -0.03, top - 0.08, 2.06, 0.18, 0.05, trim);
  const rows = Math.floor((tall - 0.75) / 0.42);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < 4; i++) pane(c, 0.17 + i * 0.34 + (i === 3 ? 0.3 : 0), top + 0.24 + j * 0.42, 0.2);
  box(c, 0.5, 1.28, 0.56, 0.56, 0.03, trim);
  box(c, 0.55, 1.34, 0.21, 0.5, 0.02, '#8fd0e8');
  box(c, 0.8, 1.34, 0.21, 0.5, 0.02, '#8fd0e8');
  if (level === 4) {
    // It was a farm not long ago: the old weather vane is still up.
    rod(c, 0.4, top - 0.06, 0.4, top - 0.5, 0.05, '#4a3428');
    rod(c, 0.2, top - 0.42, 0.6, top - 0.42, 0.07, '#ffcf4a');
  }
  if (level >= 6) {
    rod(c, 1.6, top - 0.06, 1.6, top - 0.6, 0.05, '#26343f');
    disc(c, 1.6, top - 0.6, 0.06, '#ec4a3f');
  }
}

/** Two tiles by two. Smoke and what it makes are drawn separately. */
function factory(c: Ctx): void {
  disc(c, 1.15, 1.8, 1.08, SHADOW, 0.26);
  box(c, 1.42, -0.55, 0.36, 1.6, 0.05, '#8d4a35');
  box(c, 1.42, -0.55, 0.24, 1.6, 0.05, '#b8644a');
  box(c, 1.37, -0.62, 0.46, 0.16, 0.05, '#5f3326');
  box(c, 0.04, 0.62, 1.92, 1.22, 0.05, '#9f5640');
  box(c, 0.04, 0.62, 1.5, 1.22, 0.05, '#cf7455');
  for (let i = 0; i < 3; i++) {
    const x = 0.02 + i * 0.64;
    c.fillStyle = '#6f7d84';
    c.beginPath();
    c.moveTo(x, 0.68);
    c.lineTo(x, 0.14);
    c.lineTo(x + 0.68, 0.68);
    c.closePath();
    c.fill();
    c.fillStyle = '#a9bac2';
    c.beginPath();
    c.moveTo(x + 0.1, 0.62);
    c.lineTo(x + 0.1, 0.3);
    c.lineTo(x + 0.5, 0.62);
    c.closePath();
    c.fill();
  }
  box(c, 1.12, 1.16, 0.56, 0.68, 0.03, '#5f3326');
  for (const y of [1.26, 1.42, 1.58]) box(c, 1.16, y, 0.48, 0.06, 0.02, '#8d4a35');
  // A sign for what it makes.
  box(c, 0.16, 0.86, 0.78, 0.78, 0.12, '#5f3326');
  box(c, 0.2, 0.9, 0.7, 0.7, 0.1, '#fff6e6');
}

/** A long shed with a round roof, and nothing on it to say whose it is. */
function depot(c: Ctx): void {
  disc(c, 1.15, 1.8, 1.08, SHADOW, 0.26);
  box(c, 0.04, 0.1, 1.92, 1.74, 0.5, '#6d808c');
  box(c, 0.04, 0.1, 1.6, 1.74, 0.5, '#a9bac4');
  for (const x of [0.36, 0.72, 1.08, 1.44]) box(c, x, 0.14, 0.05, 0.72, 0.02, '#8a9ca7');
  box(c, 0.04, 0.86, 1.92, 0.98, 0.04, '#7f929e');
  box(c, 0.04, 0.86, 1.6, 0.98, 0.04, '#c3d0d7');
  for (const x of [0.2, 0.92]) {
    box(c, x, 1.1, 0.6, 0.74, 0.04, '#26343f');
    for (const y of [1.18, 1.34, 1.5, 1.66]) box(c, x + 0.05, y, 0.5, 0.1, 0.02, '#ffc94d');
  }
}
/** Seen from a little above. The shadow is drawn apart, on the ground. */
function drone(c: Ctx, frame: number): void {
  for (const [x, y] of [
    [0.2, 0.3],
    [0.8, 0.3],
    [0.2, 0.68],
    [0.8, 0.68],
  ]) {
    rod(c, 0.5, 0.5, x, y, 0.07, '#26343f');
    disc(c, x, y - 0.05, 0.2, '#dfeaf08c', 0.1);
    const w = 0.19 * Math.cos((frame / SWAYS) * Math.PI);
    rod(c, x - w, y - 0.05, x + w, y - 0.05, 0.035, '#26343f');
  }
  disc(c, 0.5, 0.54, 0.2, '#8a9ca7', 0.17);
  disc(c, 0.5, 0.49, 0.2, '#eef3f5', 0.16);
  disc(c, 0.5, 0.56, 0.06, '#ec4a3f');
}

/** Animals face left. `step` is 0 to 1 through a stride. */
const BEASTS: Record<Animal, (c: Ctx, step: number) => void> = {
  hens(c, step) {
    const y = -Math.abs(Math.sin(step * Math.PI * 2)) * 0.05;
    disc(c, 0.52, 0.86, 0.22, SHADOW, 0.08);
    box(c, 0.46, 0.74, 0.04, 0.12, 0.01, '#e0883a');
    box(c, 0.56, 0.74, 0.04, 0.12, 0.01, '#e0883a');
    disc(c, 0.54, 0.64 + y, 0.2, '#e4d3bd', 0.16);
    disc(c, 0.53, 0.61 + y, 0.19, '#ffffff', 0.15);
    leaf(c, 0.66, 0.6 + y, 0.16, -0.18, '#ffffff');
    disc(c, 0.38, 0.47 + y, 0.1, '#ffffff', 0.12);
    disc(c, 0.38, 0.35 + y, 0.06, '#ec4a3f', 0.05);
    box(c, 0.23, 0.46 + y, 0.09, 0.05, 0.02, '#f5a83d');
    disc(c, 0.35, 0.44 + y, 0.018, '#2b2f38');
  },
  sheep(c, step) {
    const f = Math.sin(step * Math.PI * 2) * 0.05;
    disc(c, 0.52, 0.86, 0.36, SHADOW, 0.11);
    for (const [x, d] of [
      [0.34, f],
      [0.46, -f],
      [0.62, f],
      [0.72, -f],
    ])
      box(c, x + d, 0.66, 0.07, 0.2, 0.02, '#3a3a42');
    for (const [x, y, r] of [
      [0.38, 0.52, 0.18],
      [0.56, 0.46, 0.2],
      [0.72, 0.54, 0.17],
      [0.55, 0.6, 0.2],
    ]) {
      disc(c, x, y + 0.04, r, '#d8cfc0');
      disc(c, x, y, r, '#fffaf0');
    }
    disc(c, 0.2, 0.5, 0.11, '#3a3a42', 0.13);
    disc(c, 0.24, 0.37, 0.1, '#fffaf0', 0.07);
    disc(c, 0.17, 0.48, 0.022, '#ffffff');
  },
  cows(c, step) {
    const f = Math.sin(step * Math.PI * 2) * 0.06;
    disc(c, 0.54, 0.88, 0.46, SHADOW, 0.13);
    for (const [x, d] of [
      [0.28, f],
      [0.42, -f],
      [0.68, f],
      [0.8, -f],
    ])
      box(c, x + d, 0.6, 0.1, 0.28, 0.03, '#efe6d8');
    box(c, 0.2, 0.26, 0.74, 0.44, 0.17, '#d9cfc0');
    box(c, 0.2, 0.24, 0.74, 0.4, 0.17, '#fffaf0');
    disc(c, 0.46, 0.38, 0.13, '#4a3a34', 0.1);
    disc(c, 0.78, 0.44, 0.12, '#4a3a34', 0.14);
    disc(c, 0.62, 0.68, 0.09, '#f6a9b4', 0.06);
    box(c, 0.02, 0.14, 0.28, 0.36, 0.11, '#fffaf0');
    box(c, 0, 0.36, 0.26, 0.16, 0.07, '#f6b7bf');
    disc(c, 0.3, 0.2, 0.08, '#4a3a34', 0.05);
    disc(c, 0.11, 0.26, 0.026, '#2b2f38');
  },
  pigs(c, step) {
    const f = Math.sin(step * Math.PI * 2) * 0.05;
    disc(c, 0.52, 0.87, 0.38, SHADOW, 0.11);
    for (const [x, d] of [
      [0.32, f],
      [0.44, -f],
      [0.64, f],
      [0.74, -f],
    ])
      box(c, x + d, 0.68, 0.09, 0.18, 0.03, '#d9788a');
    disc(c, 0.55, 0.56, 0.34, '#d9788a', 0.22);
    disc(c, 0.54, 0.52, 0.33, '#f7a8b6', 0.21);
    disc(c, 0.24, 0.5, 0.16, '#f7a8b6', 0.16);
    disc(c, 0.12, 0.54, 0.07, '#e88798', 0.08);
    leaf(c, 0.3, 0.42, 0.08, -0.16, '#e88798');
    disc(c, 0.2, 0.44, 0.022, '#2b2f38');
    rod(c, 0.86, 0.48, 0.94, 0.4, 0.035, '#e88798');
  },
};

function cloud(c: Ctx): void {
  for (const [fill, dy] of [
    ['#c4d8e2', 0.05],
    ['#ffffff', 0],
  ] as const)
    for (const [x, y, r] of [
      [0.1, 0.3, 0.3],
      [0.5, 0.15, 0.42],
      [0.95, 0.28, 0.32],
      [0.5, 0.42, 0.34],
    ])
      disc(c, x, y + dy, r, fill, r * 0.8);
}

function paint(c: Ctx, name: Sprite, frame: number): void {
  if (name === 'well') well(c);
  else if (name === 'silo') silo(c, false);
  else if (name === 'silo-off') silo(c, true);
  else if (name === 'hand') hand(c, frame / SWAYS);
  else if (name === 'cloud') cloud(c);
  else if (name === 'hedge') hedge(c, false);
  else if (name === 'hedge-down') hedge(c, true);
  else if (name === 'gate') gate(c, false);
  else if (name === 'gate-down') gate(c, true);
  else if (name === 'factory') factory(c);
  else if (name === 'depot') depot(c);
  else if (name === 'drone') drone(c, frame);
  else if (name in BEASTS) BEASTS[name as Animal](c, frame / SWAYS);
  else if (name.startsWith('house')) house(c, Number(name.slice(5)));
  else CROPS[name.slice(0, -1) as Crop](c, Number(name.slice(-1)), Math.sin((frame / SWAYS) * Math.PI * 2) * 0.1);
}

/** Every drawing is made once at each size, then copied. */
export class Sprites {
  private readonly made = new Map<string, HTMLCanvasElement>();

  /** `size` is pixels per tile. */
  get(name: Sprite, frame: number, size: number): HTMLCanvasElement {
    const key = `${name}/${frame}/${size}`;
    let canvas = this.made.get(key);
    if (!canvas) {
      canvas = document.createElement('canvas');
      const room = boxOf(name);
      canvas.width = Math.ceil(room.width * size);
      canvas.height = Math.ceil(room.height * size);
      const c = canvas.getContext('2d')!;
      c.scale(size, size);
      c.translate(room.left, room.top);
      paint(c, name, frame);
      this.made.set(key, canvas);
    }
    return canvas;
  }
}

/** One of each crop, big enough to know at a glance. Drawn in a square from 0 to 1. */
const PRODUCE: Record<Good, (c: Ctx) => void> = {
  wheat(c) {
    rod(c, 0.3, 0.98, 0.52, 0.4, 0.07, '#c98f2b');
    for (let i = 0; i < 4; i++)
      for (const side of [-1, 1]) {
        c.save();
        c.translate(0.45 + i * 0.045 + side * 0.13, 0.6 - i * 0.145);
        c.rotate(side * 0.5 + 0.28);
        disc(c, 0, 0.02, 0.1, '#b9741f', 0.16);
        disc(c, 0, 0, 0.085, '#ffcf4a', 0.145);
        c.restore();
      }
    disc(c, 0.64, 0.09, 0.075, '#ffcf4a', 0.12);
  },
  corn(c) {
    c.translate(0.5, 0.5);
    c.rotate(0.35);
    disc(c, 0, -0.06, 0.24, '#d79a26', 0.44);
    disc(c, -0.015, -0.07, 0.21, '#ffd84f', 0.41);
    for (let y = -0.38; y < 0.2; y += 0.12)
      for (const x of [-0.1, 0.03, 0.15]) if (Math.abs(x) < 0.12 || y > -0.3) disc(c, x - 0.02, y, 0.04, '#fff0a0');
    leaf(c, -0.02, 0.46, -0.32, -0.56, GREEN[0]);
    leaf(c, 0.02, 0.46, 0.32, -0.56, GREEN[1]);
    leaf(c, 0, 0.47, -0.18, -0.36, GREEN[2]);
  },
  berries(c) {
    leaf(c, 0.5, 0.3, 0.36, -0.24, GREEN[1]);
    leaf(c, 0.5, 0.3, -0.36, -0.2, GREEN[0]);
    for (const [x, y] of [
      [0.3, 0.45],
      [0.68, 0.43],
      [0.5, 0.76],
    ]) {
      disc(c, x, y + 0.03, 0.225, '#7a1f4d');
      disc(c, x, y, 0.21, '#e2447e');
      disc(c, x - 0.07, y - 0.08, 0.06, '#ffd0e0');
    }
  },
  apples(c) {
    rod(c, 0.5, 0.36, 0.56, 0.1, 0.07, '#7b5233');
    leaf(c, 0.54, 0.24, 0.32, -0.16, GREEN[1]);
    disc(c, 0.5, 0.64, 0.38, '#a3242b', 0.33);
    disc(c, 0.36, 0.58, 0.24, '#ec4a3f', 0.27);
    disc(c, 0.63, 0.58, 0.24, '#ec4a3f', 0.27);
    disc(c, 0.31, 0.48, 0.07, '#ffd9cf', 0.09);
  },
  eggs(c) {
    for (const [x, y, fill, side] of [
      [0.34, 0.5, '#f3d9b8', '#cfae86'],
      [0.64, 0.56, '#fffaf0', '#d8cfc0'],
    ] as const) {
      disc(c, x, y + 0.03, 0.24, side, 0.31);
      disc(c, x, y, 0.23, fill, 0.3);
      disc(c, x - 0.08, y - 0.12, 0.05, '#ffffff', 0.08);
    }
  },
  wool(c) {
    disc(c, 0.5, 0.54, 0.4, '#cfc4b2');
    disc(c, 0.49, 0.51, 0.38, '#fffaf0');
    c.strokeStyle = '#cfc4b2';
    c.lineWidth = 0.05;
    for (const [r, a] of [
      [0.32, 0.4],
      [0.24, 1.6],
      [0.16, 2.8],
    ]) {
      c.beginPath();
      c.ellipse(0.49, 0.51, 0.36, r, a, 0, Math.PI);
      c.stroke();
    }
    rod(c, 0.8, 0.76, 0.96, 0.94, 0.06, '#fffaf0');
  },
  milk(c) {
    box(c, 0.28, 0.3, 0.44, 0.64, 0.12, '#b9cbd4');
    box(c, 0.28, 0.3, 0.36, 0.64, 0.12, '#ffffff');
    box(c, 0.38, 0.1, 0.24, 0.26, 0.06, '#ffffff');
    box(c, 0.35, 0.06, 0.3, 0.12, 0.05, '#3b8fd0');
    box(c, 0.28, 0.52, 0.44, 0.22, 0.02, '#3b8fd0');
    disc(c, 0.5, 0.63, 0.07, '#ffffff');
  },
  truffles(c) {
    for (const [x, y, k] of [
      [0.36, 0.44, 0.27],
      [0.64, 0.62, 0.29],
    ]) {
      disc(c, x, y + 0.04, k, '#2f211b');
      disc(c, x, y, k, '#5b4034');
      for (const [a, b] of [
        [-0.4, -0.3],
        [0.2, -0.5],
        [0.4, 0.1],
        [-0.2, 0.3],
      ])
        disc(c, x + a * k, y + b * k, 0.045, '#836151');
    }
  },
  flour(c) {
    box(c, 0.16, 0.2, 0.68, 0.74, 0.14, '#c9ab7c');
    box(c, 0.16, 0.2, 0.56, 0.74, 0.14, '#ecd2a0');
    box(c, 0.22, 0.1, 0.56, 0.2, 0.08, '#fffaf0');
    box(c, 0.27, 0.46, 0.4, 0.3, 0.05, '#fffaf0');
    disc(c, 0.47, 0.61, 0.06, '#e0a43c', 0.11);
  },
  popcorn(c) {
    for (const [x, y] of [
      [0.28, 0.3],
      [0.5, 0.2],
      [0.72, 0.31],
      [0.4, 0.38],
      [0.62, 0.4],
    ]) {
      disc(c, x, y, 0.15, '#fff3c4');
      disc(c, x - 0.05, y - 0.04, 0.07, '#ffffff');
      disc(c, x + 0.05, y + 0.05, 0.04, '#f2c14a');
    }
    c.save();
    c.beginPath();
    c.moveTo(0.16, 0.42);
    c.lineTo(0.84, 0.42);
    c.lineTo(0.74, 0.95);
    c.lineTo(0.26, 0.95);
    c.closePath();
    c.fillStyle = '#ffffff';
    c.fill();
    c.clip();
    for (const x of [0.16, 0.43, 0.7]) box(c, x, 0.4, 0.14, 0.6, 0, '#e2443c');
    c.restore();
  },
  jam(c) {
    box(c, 0.18, 0.28, 0.64, 0.66, 0.15, '#7a1f4d');
    box(c, 0.18, 0.28, 0.52, 0.66, 0.15, '#c9346f');
    box(c, 0.15, 0.12, 0.7, 0.22, 0.07, '#ffd76e');
    box(c, 0.15, 0.25, 0.7, 0.07, 0.02, '#c98f2b');
    box(c, 0.26, 0.48, 0.42, 0.28, 0.05, '#fffaf0');
    disc(c, 0.47, 0.62, 0.08, '#e2447e');
  },
  cider(c) {
    box(c, 0.66, 0.36, 0.26, 0.4, 0.13, '#c98f2b');
    box(c, 0.7, 0.44, 0.13, 0.24, 0.06, '#26343f');
    box(c, 0.16, 0.22, 0.58, 0.72, 0.09, '#c47a1e');
    box(c, 0.16, 0.22, 0.46, 0.72, 0.09, '#f0a63a');
    for (const [x, y, k] of [
      [0.27, 0.22, 0.13],
      [0.46, 0.18, 0.16],
      [0.64, 0.23, 0.12],
    ])
      disc(c, x, y, k, '#fff6e6');
  },
  cloth(c) {
    box(c, 0.1, 0.56, 0.8, 0.34, 0.1, '#2f6f8f');
    box(c, 0.1, 0.52, 0.8, 0.28, 0.1, '#4ba3c7');
    box(c, 0.16, 0.24, 0.68, 0.34, 0.1, '#b8456a');
    box(c, 0.16, 0.2, 0.68, 0.28, 0.1, '#e8749a');
    for (const x of [0.3, 0.5, 0.7]) box(c, x, 0.2, 0.05, 0.28, 0, '#ffd0e0');
  },
  cheese(c) {
    c.fillStyle = '#d9962b';
    c.beginPath();
    c.moveTo(0.06, 0.5);
    c.lineTo(0.94, 0.5);
    c.lineTo(0.94, 0.86);
    c.lineTo(0.06, 0.86);
    c.fill();
    c.fillStyle = '#ffd95e';
    c.beginPath();
    c.moveTo(0.06, 0.52);
    c.lineTo(0.7, 0.18);
    c.quadraticCurveTo(0.94, 0.3, 0.94, 0.52);
    c.fill();
    box(c, 0.06, 0.52, 0.88, 0.32, 0.02, '#ffcf4a');
    for (const [x, y, k] of [
      [0.28, 0.68, 0.08],
      [0.58, 0.63, 0.06],
      [0.76, 0.74, 0.07],
      [0.66, 0.38, 0.05],
    ])
      disc(c, x, y, k, '#d9962b');
  },
  cake(c) {
    box(c, 0.1, 0.46, 0.8, 0.44, 0.08, '#c98f55');
    box(c, 0.1, 0.62, 0.8, 0.1, 0, '#e2447e');
    box(c, 0.08, 0.34, 0.84, 0.22, 0.1, '#fffaf0');
    for (const x of [0.2, 0.44, 0.7]) box(c, x, 0.46, 0.13, 0.18, 0.06, '#fffaf0');
    disc(c, 0.5, 0.26, 0.12, '#ec4a3f');
    disc(c, 0.46, 0.22, 0.035, '#ffd9cf');
  },
  jumper(c) {
    rod(c, 0.3, 0.3, 0.14, 0.76, 0.2, '#2f7d5b');
    rod(c, 0.7, 0.3, 0.86, 0.76, 0.2, '#2f7d5b');
    box(c, 0.24, 0.16, 0.52, 0.76, 0.1, '#3fa377');
    disc(c, 0.5, 0.17, 0.14, '#26343f', 0.07);
    for (const [y, fill] of [
      [0.42, '#fff6e6'],
      [0.56, '#ec4a3f'],
    ] as const)
      for (let i = 0; i < 4; i++) disc(c, 0.31 + i * 0.127, y, 0.045, fill);
    box(c, 0.24, 0.84, 0.52, 0.09, 0.03, '#2f7d5b');
  },
  pizza(c) {
    disc(c, 0.5, 0.54, 0.45, '#b9741f', 0.42);
    disc(c, 0.5, 0.5, 0.44, '#e8b05a', 0.41);
    disc(c, 0.5, 0.5, 0.36, '#ffd95e', 0.33);
    for (const [x, y] of [
      [0.36, 0.36],
      [0.64, 0.4],
      [0.42, 0.64],
      [0.68, 0.64],
    ])
      disc(c, x, y, 0.09, '#d8402f');
    for (const [x, y] of [
      [0.5, 0.5],
      [0.28, 0.54],
      [0.55, 0.26],
    ])
      disc(c, x, y, 0.05, '#4a3428');
  },
};

function draw(scale: number, x: number, y: number, how: (c: Ctx) => void): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  c.translate(x, y);
  how(c);
  return canvas.toDataURL();
}
/** Pictures for buttons. */
export const goodPicture = (good: Good): string => draw(96, 0, 0, PRODUCE[good]);
/** The same, straight on to the farm, `size` tiles across. */
export function paintGood(c: Ctx, good: Good, x: number, y: number, size: number): void {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  PRODUCE[good](c);
  c.restore();
}
export const picture = (
  name: 'well' | 'silo' | 'hand' | 'hedge' | 'factory' | 'depot' | 'drone' | Animal | `house${number}`,
): string =>
  name.startsWith('house') || name === 'factory' || name === 'depot'
    ? draw(name > 'house4' ? 22 : 36, name > 'house4' ? 1.18 : 0.3, name > 'house4' ? 2.2 : 0.7, (c) =>
        paint(c, name, 0),
      )
    : name in BEASTS
      ? draw(88, 0.05, 0.06, (c) => paint(c, name, 0))
      : name === 'hedge'
        ? draw(76, 0.13, 0.6, (c) => hedge(c, false))
        : name === 'drone'
          ? draw(90, 0.03, 0.03, (c) => drone(c, 0))
          : name === 'hand'
            ? draw(84, 0.07, 0.17, (c) => hand(c, 0))
            : draw(56, 0.36, 0.78, (c) => paint(c, name, 0));
