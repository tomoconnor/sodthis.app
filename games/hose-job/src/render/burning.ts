type G = CanvasRenderingContext2D;
/** x, y of its base, and size. */
type Flame = readonly [number, number, number];

/** Something on fire: drawn standing on y = h in a w by h space. No people, no animals. */
export interface Look {
  readonly w: number;
  readonly h: number;
  readonly back: readonly Flame[];
  readonly front: readonly Flame[];
  readonly draw: (g: G) => void;
  /** Said once it is out. */
  readonly after: string;
}

const poly = (g: G, color: string, ...p: number[]): void => {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath();
  g.fill();
};
const box = (g: G, color: string, x: number, y: number, w: number, h: number, r = 0): void => {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
const dot = (g: G, color: string, x: number, y: number, r: number): void => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};
const wheel = (g: G, x: number, y: number, r: number): void => {
  dot(g, '#1a1e2c', x, y, r);
  dot(g, '#aeb6c9', x, y, r * 0.55);
  dot(g, '#4a4f63', x, y, r * 0.2);
};

export const LOOKS: Readonly<Record<string, Look>> = {
  hatchback: {
    w: 100,
    h: 50,
    after: 'It will need a new interior.',
    back: [
      [18, 20, 1],
      [62, 26, 1.1],
    ],
    front: [
      [33, 40, 1.05],
      [50, 34, 0.8],
      [80, 32, 0.9],
    ],
    draw: (g) => {
      poly(g, '#e0a52e', 5, 24, 10, 8, 15, 5, 57, 5, 72, 22, 93, 26, 97, 31, 97, 43, 4, 43);
      box(g, '#b67d1c', 4, 36, 93, 7);
      box(g, '#f6e7c1', 4, 31, 93, 3);
      poly(g, '#33405c', 13, 22, 16, 10, 34, 10, 34, 22);
      poly(g, '#33405c', 38, 22, 38, 10, 55, 10, 66, 22);
      poly(g, '#5b6d92', 41, 22, 47, 10, 51, 10, 45, 22);
      poly(g, '#f7f3da', 90, 27, 96, 30, 96, 34, 90, 34);
      box(g, '#cf4b3f', 4, 25, 4, 6);
      box(g, '#4a4f63', 1, 38, 13, 5);
      box(g, '#4a4f63', 88, 38, 11, 5);
      box(g, '#8a5c10', 37, 24, 1, 14);
      box(g, '#8a5c10', 60, 25, 5, 1.6);
      wheel(g, 23, 40, 10);
      wheel(g, 77, 40, 10);
    },
  },
  toaster: {
    w: 80,
    h: 56,
    after: 'Slightly overdone.',
    back: [
      [28, 16, 1.1],
      [52, 16, 1.2],
    ],
    front: [
      [18, 48, 0.7],
      [60, 46, 0.8],
    ],
    draw: (g) => {
      for (const x of [16, 42]) {
        box(g, '#7a4a22', x, 0, 22, 24, 6);
        box(g, '#2e2018', x + 3, 3, 16, 20, 4);
      }
      box(g, '#9fd0c4', 5, 14, 66, 37, 10);
      box(g, '#79ada1', 5, 38, 66, 13, 6);
      box(g, '#d8f1ea', 12, 19, 40, 4, 2);
      box(g, '#2b3347', 14, 13, 48, 3, 1.5);
      box(g, '#2b3347', 71, 22, 7, 5, 2);
      dot(g, '#f4efe0', 60, 38, 5);
      box(g, '#c23a3a', 59, 33.5, 2, 5);
      box(g, '#2b3347', 12, 51, 10, 5, 1);
      box(g, '#2b3347', 54, 51, 10, 5, 1);
    },
  },
  sofa: {
    w: 100,
    h: 50,
    after: 'Damp, but still comfier than the floor.',
    back: [
      [28, 14, 1.1],
      [68, 14, 1.2],
    ],
    front: [
      [40, 32, 0.9],
      [84, 36, 0.8],
    ],
    draw: (g) => {
      box(g, '#7b4fa0', 10, 4, 80, 34, 9);
      box(g, '#653d87', 49, 7, 2, 24);
      for (const [x, y] of [
        [22, 13],
        [36, 13],
        [64, 13],
        [78, 13],
      ])
        dot(g, '#4f2d6d', x, y, 1.6);
      box(g, '#9468ba', 13, 24, 36, 13, 5);
      box(g, '#9468ba', 51, 24, 36, 13, 5);
      box(g, '#653d87', 10, 35, 80, 9, 3);
      box(g, '#8a5bb0', 2, 17, 13, 27, 6);
      box(g, '#8a5bb0', 85, 17, 13, 27, 6);
      box(g, '#f1c232', 66, 15, 15, 14, 3);
      box(g, '#4a3222', 8, 44, 5, 6);
      box(g, '#4a3222', 87, 44, 5, 6);
    },
  },
  cake: {
    w: 80,
    h: 60,
    after: 'Nobody made a wish in time.',
    back: [
      [24, 16, 1],
      [40, 14, 1.3],
      [57, 16, 1],
    ],
    front: [
      [20, 50, 0.6],
      [62, 48, 0.7],
    ],
    draw: (g) => {
      ['#5fb3d9', '#f1c232', '#7fc97f', '#f1c232', '#5fb3d9'].forEach((c, i) => box(g, c, 21 + i * 8.6, 3, 3.4, 17, 1));
      box(g, '#f3d9b1', 16, 18, 48, 18, 4);
      box(g, '#e98aa8', 16, 17, 48, 7, 3);
      box(g, '#f3d9b1', 6, 34, 68, 21, 4);
      box(g, '#e98aa8', 6, 33, 68, 8, 3);
      for (let i = 0; i < 6; i++) dot(g, '#e98aa8', 11 + i * 11.6, 41, 4);
      for (let i = 0; i < 4; i++) dot(g, '#e98aa8', 22 + i * 12, 24, 3.4);
      box(g, '#b98b5e', 7, 47, 66, 2);
      box(g, '#dfe4f0', 0, 55, 80, 5, 2);
    },
  },
  printer: {
    w: 80,
    h: 62,
    after: 'Still says it is out of cyan.',
    back: [
      [30, 20, 1],
      [54, 20, 1.2],
    ],
    front: [
      [22, 48, 0.8],
      [62, 44, 0.7],
    ],
    draw: (g) => {
      poly(g, '#f4efe0', 22, 2, 58, 0, 56, 20, 24, 20);
      box(g, '#c9c3b0', 28, 7, 24, 1.6);
      box(g, '#c9c3b0', 28, 11, 18, 1.6);
      box(g, '#d6d2c4', 4, 17, 72, 32, 5);
      box(g, '#aaa594', 4, 38, 72, 11, 4);
      box(g, '#2b3347', 14, 36, 52, 4, 2);
      poly(g, '#ffffff', 18, 39, 62, 39, 66, 56, 40, 53, 14, 58);
      box(g, '#c9c3b0', 24, 44, 30, 1.6);
      box(g, '#2b3347', 50, 21, 20, 9, 2);
      dot(g, '#e2453c', 55, 25.5, 2);
      box(g, '#6fd08c', 59, 24, 8, 3);
      box(g, '#8b8777', 8, 49, 9, 13);
      box(g, '#8b8777', 63, 49, 9, 13);
    },
  },
  shed: {
    w: 70,
    h: 72,
    after: 'The lawnmower had it coming.',
    back: [
      [22, 18, 1.1],
      [48, 18, 1.2],
    ],
    front: [
      [14, 56, 0.8],
      [54, 46, 0.9],
    ],
    draw: (g) => {
      box(g, '#6f9a5b', 8, 24, 54, 48);
      for (let i = 1; i < 6; i++) box(g, '#587d47', 8 + i * 9, 24, 1.2, 48);
      poly(g, '#8c4a34', 0, 27, 35, 3, 70, 27, 66, 31, 35, 10, 4, 31);
      poly(g, '#6f9a5b', 14, 26, 35, 11, 56, 26);
      box(g, '#4b3526', 15, 38, 19, 34);
      box(g, '#6b4c36', 17, 40, 15, 32);
      dot(g, '#f1c232', 30, 56, 1.4);
      box(g, '#f4efe0', 42, 39, 15, 15);
      box(g, '#33405c', 43.5, 40.5, 5.4, 5.4);
      box(g, '#33405c', 50.2, 40.5, 5.4, 5.4);
      box(g, '#33405c', 43.5, 47.2, 5.4, 5.4);
      box(g, '#33405c', 50.2, 47.2, 5.4, 5.4);
    },
  },
  van: {
    w: 100,
    h: 66,
    after: 'Everything is a milkshake now.',
    back: [
      [30, 20, 1.1],
      [60, 18, 1.1],
    ],
    front: [
      [24, 52, 0.9],
      [84, 42, 0.8],
    ],
    draw: (g) => {
      poly(g, '#d9a35f', 24, 12, 34, 12, 29, 22);
      dot(g, '#fff6ea', 29, 8, 6);
      dot(g, '#e98aa8', 29, 4, 4);
      box(g, '#fff3dc', 4, 18, 70, 38, 5);
      poly(g, '#fff3dc', 72, 24, 86, 24, 96, 40, 96, 56, 72, 56);
      poly(g, '#33405c', 76, 28, 84, 28, 91, 40, 76, 40);
      box(g, '#ef8fae', 4, 44, 92, 12, 3);
      box(g, '#33405c', 14, 28, 34, 14, 1);
      for (let i = 0; i < 5; i++) box(g, i % 2 ? '#fff3dc' : '#4fb7a5', 12 + i * 7.6, 23, 7.6, 7, 1.5);
      box(g, '#c9c3b0', 12, 42, 38, 2.4);
      dot(g, '#f1c232', 62, 34, 4.5);
      dot(g, '#f7f3da', 94, 47, 2.5);
      wheel(g, 22, 57, 9);
      wheel(g, 78, 57, 9);
    },
  },
  bin: {
    w: 48,
    h: 66,
    after: 'Collection is still on Thursday.',
    back: [
      [16, 14, 0.9],
      [32, 14, 1.1],
    ],
    front: [
      [16, 56, 0.7],
      [33, 44, 0.7],
    ],
    draw: (g) => {
      box(g, '#e9dfc4', 13, 4, 14, 14, 2);
      box(g, '#c98b4a', 24, 6, 13, 12, 1);
      poly(g, '#3f8f5b', 4, 16, 44, 16, 39, 62, 9, 62);
      poly(g, '#2f7147', 30, 16, 44, 16, 39, 62, 29, 62);
      box(g, '#56ad74', 1, 13, 46, 6, 3);
      box(g, '#2f7147', 14, 27, 20, 2);
      poly(g, '#f4efe0', 24, 33, 30, 43, 18, 43);
      poly(g, '#3f8f5b', 24, 37, 27, 41.5, 21, 41.5);
      wheel(g, 12, 61, 5);
      box(g, '#2b3347', 34, 60, 5, 6);
    },
  },
  piano: {
    w: 120,
    h: 56,
    after: 'It was never in tune anyway.',
    back: [
      [30, 16, 1.1],
      [66, 12, 1.2],
      [94, 18, 0.9],
    ],
    front: [
      [20, 34, 0.7],
      [78, 36, 0.9],
    ],
    draw: (g) => {
      poly(g, '#3a2b45', 30, 20, 104, 20, 92, 0, 40, 2);
      poly(g, '#d9a441', 38, 18, 98, 18, 89, 4, 44, 5);
      box(g, '#2c2136', 8, 18, 106, 17, 5);
      box(g, '#4a3857', 28, 18, 86, 3);
      box(g, '#f4efe0', 6, 27, 34, 6);
      for (let i = 0; i < 7; i++) box(g, '#1b1424', 9 + i * 4.4, 27, 2, 3.6);
      for (const x of [16, 62, 104]) {
        poly(g, '#2c2136', x - 3, 35, x + 3, 35, x + 1.6, 52, x - 1.6, 52);
        dot(g, '#d9a441', x, 53, 2.6);
      }
      box(g, '#4a3857', 40, 35, 2, 14);
      box(g, '#d9a441', 36, 48, 10, 2);
    },
  },
  engine: {
    w: 56,
    h: 62,
    after: 'The fire engine would rather not talk about it.',
    back: [
      [16, 18, 0.9],
      [40, 18, 1],
    ],
    front: [
      [14, 52, 0.7],
      [42, 48, 0.8],
    ],
    draw: (g) => {
      box(g, '#c9ced9', 6, 2, 44, 3, 1);
      for (let i = 0; i < 6; i++) box(g, '#c9ced9', 9 + i * 7.4, 2, 1.6, 7);
      box(g, '#c9ced9', 6, 7, 44, 2.4, 1);
      box(g, '#3d7be0', 9, 9, 12, 6, 2);
      box(g, '#3d7be0', 35, 9, 12, 6, 2);
      box(g, '#cf3a34', 3, 14, 50, 42, 5);
      poly(g, '#33405c', 8, 19, 48, 19, 50, 33, 6, 33);
      poly(g, '#5b6d92', 14, 33, 22, 19, 27, 19, 19, 33);
      box(g, '#f4efe0', 3, 36, 50, 4);
      box(g, '#8c2029', 17, 42, 22, 8, 1);
      for (let i = 0; i < 3; i++) box(g, '#c9ced9', 18, 43.4 + i * 2.2, 20, 1);
      dot(g, '#fff0a6', 10, 46, 3.6);
      dot(g, '#fff0a6', 46, 46, 3.6);
      box(g, '#c9ced9', 1, 51, 54, 5, 2);
      box(g, '#1a1e2c', 6, 56, 9, 6, 1);
      box(g, '#1a1e2c', 41, 56, 9, 6, 1);
    },
  },
};

const FLAME_COLORS = ['#e2562a', '#ffa62b', '#fff0a6'];

/** Draws the look, alight in proportion to `heat` (0 to 1). `now` of null holds the flames still. */
export function drawBurning(g: G, look: Look, heat: number, now: number | null): void {
  if (heat > 0) flames(g, look.back, heat, now, 2);
  look.draw(g);
  if (heat > 0) flames(g, look.front, heat, now === null ? null : now + 700, 3);
}

function flames(g: G, at: readonly Flame[], heat: number, now: number | null, layers: number): void {
  const size = 0.35 + 0.65 * heat;
  const wave = (period: number, shift: number) =>
    now === null ? Math.sin(shift) * 0.5 : Math.sin(now / period + shift);
  at.forEach(([x, base, big], i) => {
    for (let k = 0; k < layers; k++) {
      const s = big * size * (1 - k * 0.3);
      const sway = wave(170, i * 2.1 + k) * 3 * s;
      const tall = (34 + 5 * wave(120, i * 1.7)) * s;
      const wide = 11 * s;
      g.fillStyle = FLAME_COLORS[k];
      g.beginPath();
      g.moveTo(x - wide, base - 4 * s);
      g.quadraticCurveTo(x - wide * 0.9, base - tall * 0.5, x + sway, base - tall);
      g.quadraticCurveTo(x + wide * 0.4, base - tall * 0.65, x + wide * 0.6 + sway * 0.4, base - tall * 0.6);
      g.quadraticCurveTo(x + wide * 1.2, base - tall * 0.25, x + wide, base - 4 * s);
      g.quadraticCurveTo(x, base + 5 * s, x - wide, base - 4 * s);
      g.fill();
    }
  });
}
