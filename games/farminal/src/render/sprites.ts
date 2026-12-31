import type { Crop } from '../sim';

type Ctx = CanvasRenderingContext2D;

/** Things that stand up from the ground. Drawn in tile units, with 0,0 at the top left of the tile. */
export type Sprite =
  `${Crop}${0 | 1 | 2 | 3}` | `house${number}` | 'hedge' | 'well' | 'silo' | 'silo-off' | 'hand' | 'cloud';

/** Room round the tile, so that tall things and swaying are not cut off. */
export const BOX = { left: 0.5, top: 1.5, width: 2, height: 2.6 } as const;
/** The same for things that cover more than one tile. */
export const BIG = { left: 0.5, top: 2.2, width: 4, height: 5 } as const;
export const boxOf = (name: Sprite): typeof BOX | typeof BIG => (name.startsWith('house') ? BIG : BOX);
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

function hedge(c: Ctx): void {
  disc(c, 0.58, 0.84, 0.52, SHADOW, 0.17);
  box(c, 0.02, 0.02, 0.96, 0.86, 0.26, '#2c5f3a');
  box(c, 0.02, -0.08, 0.96, 0.74, 0.26, '#3f7f48');
  for (const [x, y, r] of [
    [0.24, 0.1, 0.17],
    [0.6, 0.04, 0.2],
    [0.82, 0.24, 0.14],
    [0.36, 0.36, 0.15],
  ])
    disc(c, x, y, r, '#58a052', r * 0.8);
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
  const wide = level >= 4 ? 1.36 : 1.2;
  chimney(0.25, -0.5);
  if (level >= 4) chimney(1.62, -0.7);
  gable(c, 0.02, 1.8, 1.96, 1.5, '#fff0d8', '#dcbf98');
  gable(c, 1.98 - wide, 1.86, wide, level >= 4 ? 1.9 : 1.2, '#fffaf0', '#e4cda8');
  box(c, 1.2, 1.26, 0.36, 0.6, 0.04, '#2f6f8f');
  disc(c, 1.48, 1.58, 0.03, '#ffcf4a');
  pane(c, 0.18, 1.2);
  pane(c, 0.18, 0.62, 0.26);
  pane(c, 1.02, 0.8, 0.24);
  pane(c, 1.42, 0.8, 0.24);
  if (level >= 4) pane(c, 1.2, 0.3, 0.26);
}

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
  else if (name === 'hedge') hedge(c);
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
const PRODUCE: Record<Crop, (c: Ctx) => void> = {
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
export const cropPicture = (crop: Crop): string => draw(96, 0, 0, PRODUCE[crop]);
export const picture = (name: 'well' | 'silo' | 'hand' | 'hedge' | `house${number}`): string =>
  name.startsWith('house')
    ? draw(36, 0.3, 0.7, (c) => paint(c, name, 0))
    : name === 'hedge'
      ? draw(76, 0.13, 0.25, hedge)
      : name === 'hand'
        ? draw(84, 0.07, 0.17, (c) => hand(c, 0))
        : draw(56, 0.36, 0.78, (c) => paint(c, name, 0));
