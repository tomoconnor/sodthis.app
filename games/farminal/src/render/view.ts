import {
  ANIMALS,
  besideEdge,
  CROPS,
  edge,
  edgeAt,
  type Farm,
  GOODS,
  type Place,
  RECIPES,
  T,
  type Weather,
  TALL,
  WIDE,
  HOME,
  isPlace,
  PLOT,
  plotCorner,
  plotOf,
  SPAN,
  BLOCK,
  BLOCK_SQUARES,
  WORLD,
} from '../sim';
import { Globe, terrain } from './globe';
import { type Area, dice, farmGround, MARGIN, river, stageOf, wild } from './ground';
import { type LastField, Stars } from './stars';
import { box, BOX, boxOf, paintGood, type Sprite, Sprites, SWAYS } from './sprites';

type Ctx = CanvasRenderingContext2D;

/** The farm is the middle square of the world. */
const MIDDLE = WORLD / 2;
const CHUNK = 10;
/** Pixels per tile that drawings are kept at. */
const SIZES = [16, 24, 32, 48, 64, 96];
/** Below this many pixels a tile, everything is a still picture. */
const FAR = 9;
export const ZOOM = { min: 10.5, max: 64 };
const SECONDS = 8;
const UP_SECONDS = 9;
/** Drawings of a crop, from seedling to ripe. */
const STAGES = 4;

interface Chunk {
  canvas: HTMLCanvasElement;
  size: number;
  looks: number;
  used: number;
}
interface Pop {
  x: number;
  y: number;
  text: string;
  colour: string;
  born: number;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  colour: string;
}
/** What is being considered, but not yet done. */
export interface Ghost {
  cells: readonly number[];
  sprite: Sprite | 'road' | 'pipe' | 'paddock';
  good: boolean;
  /** Tiles that would newly be in reach, or watered. */
  gain: readonly number[];
  /** For hedges, the lines it would grow on. For tilling and watering, the outline of the box. */
  edges?: readonly number[];
}
interface Still {
  canvas: HTMLCanvasElement;
  area: Area;
}

export class View {
  readonly canvas = document.createElement('canvas');
  /** Middle of the screen, in tiles, and pixels per tile. */
  x = WIDE / 2;
  y = TALL / 2;
  zoom = 22;
  ghost: Ghost | null = null;
  /** Shade everywhere too far from a road. */
  showReach = false;
  /** Tint everything that wells and pipes water. */
  showWater = false;
  /** Tint everything a hedge shelters. */
  showShelter = false;
  /** Put up signs on land that can be bought. */
  selling = false;
  /** Mark the house: there is money for a better one. */
  callHouse = false;
  selected: number | null = null;
  still = false;
  /** 0 at dawn, 1 at dusk. */
  daylight = 0;
  /** The pull back from the farm, from 0 to 1, or null. */
  /** The block picked on the world map. */
  picked: number | null = null;
  /** What the panels cover while the world is shown. */
  margins = { top: 0, bottom: 0 };
  /** Once there is no more world, stars come out where the sea was. */
  night = false;
  private dusk = 0;
  /** The way up to the stars, from 0 to 1, or null while the world is below. */
  private up: number | null = null;
  readonly stars = new Stars();
  /** The star picked, and one end of a gate being put up. */
  star: number | null = null;
  linking: number | null = null;
  last: LastField | null = null;
  private globe: Globe | null = null;
  private away: { t: number; from: { x: number; y: number; zoom: number }; back: boolean } | null = null;
  private stills: { world: Still; near: Still; farm: Still } | null = null;
  private readonly c: Ctx;
  private readonly sprites = new Sprites();
  private readonly chunks = new Map<string, Chunk>();
  private pops: Pop[] = [];
  private bits: Bit[] = [];
  private readonly walkers: { x: number; y: number; gait: number }[] = [];
  private farm!: Farm;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private seconds = 0;
  private frame = 0;
  private dawn = -9;
  private flash = -9;
  private seen: { version: number; reach: Uint8Array } = { version: -1, reach: new Uint8Array(0) };

  constructor(root: HTMLElement) {
    this.c = this.canvas.getContext('2d', { alpha: false })!;
    root.prepend(this.canvas);
  }

  load(farm: Farm): void {
    this.farm = farm;
    this.chunks.clear();
    this.pops = [];
    this.bits = [];
    this.walkers.length = 0;
    this.seen.version = -1;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    // Three pixels to one looks no better here, and makes a phone warm.
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
  }
  /** The whole width of the farm, with the road in the middle of what the panels leave free. */
  home(top: number, bottom: number): void {
    const free = this.height - top - bottom;
    this.zoom = Math.max(ZOOM.min, Math.min(ZOOM.max, Math.max(24, this.width / this.across, free / this.down)));
    this.x = WIDE / 2;
    this.y = TALL / 2 - (top - bottom) / 2 / this.zoom;
  }
  /** How wide and tall the farm is now. */
  private get across(): number {
    const { x0, x1 } = this.farm.bounds;
    return x1 - x0;
  }
  private get down(): number {
    const { y0, y1 } = this.farm.bounds;
    return y1 - y0;
  }
  get smallest(): number {
    return Math.min(ZOOM.min, this.width / (this.across + 2));
  }
  /** Keeps some of the farm on the screen. */
  clamp(): void {
    this.zoom = Math.max(this.smallest, Math.min(ZOOM.max, this.zoom));
    const { x0, y0, x1, y1 } = this.farm.bounds;
    this.x = Math.max(x0, Math.min(x1, this.x));
    this.y = Math.max(y0, Math.min(y1, this.y));
  }
  /** Zooms about a point on the screen, so that what is under the fingers stays there. */
  zoomAt(px: number, py: number, zoom: number): void {
    const before = this.place(px, py);
    this.zoom = Math.max(this.smallest, Math.min(ZOOM.max, zoom));
    const after = this.place(px, py);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }
  /** Screen to tiles. */
  place(px: number, py: number): { x: number; y: number } {
    return { x: this.x + (px - this.width / 2) / this.zoom, y: this.y + (py - this.height / 2) / this.zoom };
  }
  tileAt(px: number, py: number): number | null {
    const p = this.place(px, py);
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    return this.farm.owns(x, y) ? this.farm.cell(x, y) : null;
  }

  /** Land in the valley that is not the farm's. */
  plotAt(px: number, py: number): number | null {
    const p = this.place(px, py);
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= WIDE || y >= TALL || this.farm.owns(x, y)) return null;
    return plotOf(y * WIDE + x);
  }

  pop(at: number, text: string, colour = '#fff6e6'): void {
    if (this.pops.length < 60)
      this.pops.push({ x: (at % WIDE) + 0.5, y: Math.floor(at / WIDE), text, colour, born: this.seconds });
  }
  burst(at: number, colour: string, count = 5): void {
    if (this.still || this.bits.length > 160) return;
    for (let i = 0; i < count; i++)
      this.bits.push({
        x: (at % WIDE) + 0.5,
        y: Math.floor(at / WIDE) + 0.6,
        vx: (Math.random() - 0.5) * 3,
        vy: -1.5 - Math.random() * 2.5,
        born: this.seconds,
        colour,
      });
  }
  newDay(weather: Weather): void {
    this.dawn = this.seconds;
    if (weather === 'storm') this.flash = this.seconds + 0.5;
  }

  /** Whether anything is moving that needs drawing at full speed. */
  get busy(): boolean {
    return (
      (this.away !== null && !this.arrived) ||
      (this.up !== null && this.up < 1) ||
      this.last !== null ||
      this.pops.length > 0 ||
      this.bits.length > 0
    );
  }
  get isAway(): boolean {
    return this.away !== null;
  }
  get inSpace(): boolean {
    return this.up !== null;
  }
  /** Among the stars, with the journey over. */
  get above(): boolean {
    return this.up === 1;
  }
  /** Leaves the world for the stars. It must be on the screen. */
  rise(jump = false): void {
    if (!this.arrived || !this.farm.space) return;
    this.picked = null;
    // One clean picture of the world, to curl up.
    this.drawAway(0);
    const { zoom } = this.far;
    const { top, bottom } = this.margins;
    const r = MIDDLE * this.cellSize * zoom;
    this.stars.capture(this.canvas, this.dpr, this.width / 2, this.height / 2 - (bottom - top) / 2, r, (n) =>
      this.coast(n, 0.014),
    );
    this.up = jump ? 1 : 0;
  }
  fall(): void {
    this.up = null;
  }
  /** Back to the farm at once, for a new one. */
  drop(): void {
    this.up = this.away = this.stills = this.globe = this.last = null;
  }
  private get room(): { width: number; height: number; top: number; bottom: number } {
    return { width: this.width, height: this.height, ...this.margins };
  }
  starAt(px: number, py: number): number | null {
    return this.stars.starAt(this.room, px, py);
  }
  get arrived(): boolean {
    return this.away !== null && !this.away.back && this.away.t >= 1;
  }

  draw(dt: number): void {
    this.seconds += dt;
    this.frame++;
    if (this.up !== null) this.drawUp(dt);
    else if (this.away) this.drawAway(dt);
    else this.drawFarm();
  }

  // The farm, close up.

  private drawFarm(): void {
    const { c, dpr, width, height, zoom, farm } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawChunks();
    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (width / 2 - this.x * zoom), dpr * (height / 2 - this.y * zoom));
    this.drawMarks();
    this.drawStanding();
    this.drawGhost();
    if (this.selling) this.drawSigns();
    this.drawDrones();
    if (this.callHouse) this.drawCall();
    this.drawBits();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSky(farm.weather);
    this.drawPops();
  }

  /** Ground is drawn once in squares and kept until something in it changes. */
  private drawChunks(): void {
    const { c, zoom, width, height } = this;
    const want = zoom * this.dpr;
    const size = SIZES.find((s) => s >= want * 0.95) ?? SIZES[SIZES.length - 1];
    const left = this.x - width / 2 / zoom;
    const top = this.y - height / 2 / zoom;
    const x1 = Math.floor((left + width / zoom) / CHUNK);
    const y1 = Math.floor((top + height / zoom) / CHUNK);
    let made = 0;
    for (let j = Math.floor(top / CHUNK); j <= y1; j++)
      for (let i = Math.floor(left / CHUNK); i <= x1; i++) {
        const key = `${i},${j}`;
        let chunk = this.chunks.get(key);
        const looks = this.looksOf(i, j);
        // While zooming, use the old size for a moment rather than redraw them all in one go.
        const stale = !chunk || chunk.looks !== looks;
        if (stale || (chunk?.size !== size && made < 2)) {
          chunk = this.makeChunk(i, j, size, looks, chunk?.canvas);
          this.chunks.set(key, chunk);
          made++;
        }
        chunk!.used = this.frame;
        // Whole device pixels, or hairlines show between the squares.
        const px = (v: number): number => Math.round(v * this.dpr) / this.dpr;
        const x = px((i * CHUNK - left) * zoom);
        const y = px((j * CHUNK - top) * zoom);
        c.drawImage(
          chunk!.canvas,
          x,
          y,
          px(((i + 1) * CHUNK - left) * zoom) - x,
          px(((j + 1) * CHUNK - top) * zoom) - y,
        );
      }
    if (this.chunks.size > 60)
      for (const [key, k] of this.chunks) if (this.frame - k.used > 200) this.chunks.delete(key);
  }

  /** A number that changes when a square of ground would look different. */
  private looksOf(i: number, j: number): number {
    const { farm } = this;
    if (i < 0 || j < 0 || i * CHUNK >= WIDE || j * CHUNK >= TALL) return 0;
    const flowing = farm.flowing();
    let h = 0;
    for (const on of farm.owned) h = 2 * h + on;
    for (let y = Math.max(0, j * CHUNK - 1); y <= Math.min(farm.tall - 1, (j + 1) * CHUNK); y++)
      for (let x = Math.max(0, i * CHUNK - 1); x <= Math.min(WIDE - 1, (i + 1) * CHUNK); x++) {
        const at = y * WIDE + x;
        const t = farm.tile[at] === T.crop ? T.soil : farm.tile[at];
        h = Math.imul(
          h ^
            (t |
              (farm.can[at] << 4) |
              (flowing[at] << 5) |
              (farm.under[at] << 10) |
              (farm.tile[at] === T.soil ? farm.memory[at] << 6 : 0)),
          0x01000193,
        );
        h ^= h >>> 13;
      }
    return h;
  }

  private makeChunk(i: number, j: number, size: number, looks: number, old?: HTMLCanvasElement): Chunk {
    const canvas = old ?? document.createElement('canvas');
    canvas.width = canvas.height = CHUNK * size;
    const c = canvas.getContext('2d', { alpha: false })!;
    const area = { x0: i * CHUNK, y0: j * CHUNK, x1: (i + 1) * CHUNK, y1: (j + 1) * CHUNK };
    c.scale(size, size);
    c.translate(-area.x0, -area.y0);
    this.paintGround(c, area, true);
    return { canvas, size, looks, used: this.frame };
  }
  private paintGround(c: Ctx, area: Area, fine: boolean): void {
    const { farm } = this;
    // A square is smaller than a plot, so its corners say enough.
    const inside = [area.x0 - 1, area.x1].every((x) => [area.y0 - 1, area.y1].every((y) => farm.owns(x, y)));
    if (!inside) for (const _ of wild(c, area, farm, fine));
    if (area.x1 > -2 && area.y1 > -2 && area.x0 < WIDE + 2 && area.y0 < TALL + 2) farmGround(c, farm, area);
  }

  private drawMarks(): void {
    const { c, farm } = this;
    if (this.seen.version !== farm.version) this.seen = { version: farm.version, reach: farm.reach() };
    if (this.showReach) {
      const { reach } = this.seen;
      c.fillStyle = '#1d3a2e4d';
      for (let y = 0; y < farm.tall; y++) {
        let from = -1;
        for (let x = 0; x <= WIDE; x++) {
          const far = farm.owns(x, y) && !reach[y * WIDE + x];
          if (far && from < 0) from = x;
          if (!far && from >= 0) {
            c.fillRect(from, y, x - from, 1);
            from = -1;
          }
        }
      }
      // And a line round what is near enough, so that the edge is plain on any ground.
      const edge = new Path2D();
      const near = (x: number, y: number): boolean => farm.owns(x, y) && reach[y * WIDE + x] === 1;
      for (let y = 0; y < farm.tall; y++)
        for (let x = 0; x < WIDE; x++) {
          if (!near(x, y)) continue;
          for (const [dx, dy, x1, y1, x2, y2] of [
            [0, -1, 0, 0, 1, 0],
            [0, 1, 0, 1, 1, 1],
            [-1, 0, 0, 0, 0, 1],
            [1, 0, 1, 0, 1, 1],
          ]) {
            if (near(x + dx, y + dy)) continue;
            edge.moveTo(x + x1, y + y1);
            edge.lineTo(x + x2, y + y2);
          }
        }
      c.lineCap = 'round';
      for (const [colour, width] of [
        ['#26343f', 6],
        ['#ffe08a', 3],
      ] as const) {
        c.strokeStyle = colour;
        c.lineWidth = width / this.zoom;
        c.stroke(edge);
      }
    }
    for (const [on, map, colour] of [
      [this.showWater, () => farm.piped(), '#3fb8e85c'],
      [this.showShelter, () => farm.sheltered(), '#fff6e64d'],
    ] as const) {
      if (!on) continue;
      const near = map();
      c.fillStyle = colour;
      for (let i = 0; i < farm.size; i++)
        if (near[i] && farm.tile[i] !== T.wild) c.fillRect((i % WIDE) + 0.04, Math.floor(i / WIDE) + 0.04, 0.92, 0.92);
    }
    if (this.selected !== null) {
      const x = this.selected % WIDE;
      const y = Math.floor(this.selected / WIDE);
      c.strokeStyle = '#2b2f38';
      c.lineWidth = 0.18;
      c.strokeRect(x, y, 1, 1);
      c.strokeStyle = '#fff6e6';
      c.lineWidth = 0.1;
      c.strokeRect(x, y, 1, 1);
    }
  }

  private put(name: Sprite, x: number, y: number, frame = 0): void {
    const want = this.zoom * this.dpr;
    const size = SIZES.find((s) => s >= want * 0.95) ?? SIZES[SIZES.length - 1];
    const b = boxOf(name);
    this.c.drawImage(this.sprites.get(name, frame, size), x - b.left, y - b.top, b.width, b.height);
  }

  private drawStanding(): void {
    const { farm, zoom, width, height } = this;
    const x0 = Math.max(0, Math.floor(this.x - width / 2 / zoom) - 1);
    const x1 = Math.min(WIDE - 1, Math.ceil(this.x + width / 2 / zoom));
    const y0 = Math.max(0, Math.floor(this.y - height / 2 / zoom) - 1);
    const y1 = Math.min(farm.tall, Math.ceil(this.y + height / 2 / zoom) + 2);
    this.moveHands();
    const wind = farm.weather === 'storm' ? 2.4 : farm.weather === 'rain' ? 1.4 : 0.8;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1 + 1; x++) this.hedgesFrom(x, y, (name) => this.put(name, x, y));
      if (y === farm.tall) break;
      for (const p of farm.places) if (Math.floor(p.at / WIDE) + SPAN[p.kind] - 1 === y) this.drawPlace(p);
      for (let x = x0; x <= x1; x++) {
        const at = y * WIDE + x;
        const t = farm.tile[at];
        if (t === T.crop) {
          // A breeze crosses the field from left to right.
          const sway = this.still ? 0 : Math.floor(this.seconds * wind * SWAYS * 0.5 - x * 0.7 - y * 0.3);
          this.put(`${CROPS[farm.crop[at]]}${stageOf(farm, at)}`, x, y, ((sway % SWAYS) + SWAYS) % SWAYS);
        } else if (t === T.well) this.put('well', x, y);
        else if (t === T.silo) {
          this.put(farm.byRoad(at) ? 'silo' : 'silo-off', x, y);
          if (farm.holds[at]) paintGood(this.c, GOODS[farm.holds[at] - 1], x + 0.14, y - 0.2, 0.68);
        } else if (at === farm.houseAt + WIDE) this.put(`house${farm.house}`, x, y - 1);
      }
      for (const w of this.walkers)
        if (Math.floor(w.y + 0.5) === y) this.put('hand', w.x, w.y, Math.floor(w.gait) % SWAYS);
    }
  }
  /** The hedges that start from one corner. */
  private hedgesFrom(x: number, y: number, put: (name: Sprite) => void): void {
    const { farm } = this;
    for (const down of [false, true]) {
      const id = edge(x, y, down);
      if (!farm.hedges[id]) continue;
      const beside = besideEdge(id, farm.tall);
      const crossing = beside.length === 2 && beside.every((at) => farm.tile[at] === T.road);
      put(`${crossing ? 'gate' : 'hedge'}${down ? '-down' : ''}`);
    }
  }
  /** Over whatever they are set to grow, up and down the rows. The rest hang about the house. */
  private drawDrones(): void {
    const { c, farm } = this;
    const all = Math.min(farm.droneCount, 36);
    if (all === 0) return;
    const fields = [...farm.plans.keys()].filter((plot) => farm.plans[plot] > 0 && farm.owned[plot]);
    const busy = fields.length > 0 ? Math.round((all * farm.drones[0]) / farm.droneCount) : 0;
    const t = this.still ? 0 : this.seconds;
    const frame = this.still ? 1 : this.frame % SWAYS;
    // A few at home are enough to show that they are there.
    for (let i = 0; i < Math.min(all, busy + 6); i++) {
      let x: number;
      let y: number;
      if (i < busy) {
        const [px, py] = plotCorner(fields[i % fields.length]);
        const along = (t * (1.6 + dice(i, 1, 70) * 0.8) + dice(i, 2, 70) * 210) % 210;
        const row = Math.floor(along / 14);
        const k = along - row * 14;
        x = px + (row % 2 ? 14 - k : k);
        // Slide over to the next row at the end of each.
        y = py + Math.min(14, row + Math.max(0, k - 13));
      } else {
        const a = t * (0.3 + dice(i, 3, 70) * 0.3) + dice(i, 4, 70) * 7;
        x = (farm.houseAt % WIDE) + 0.5 + Math.cos(a) * (2 + dice(i, 5, 70) * 2);
        y = Math.floor(farm.houseAt / WIDE) + 0.8 + Math.sin(a) * (1.5 + dice(i, 6, 70) * 1.5);
      }
      c.fillStyle = '#24342038';
      c.beginPath();
      c.ellipse(x + 0.6, y + 0.7, 0.3, 0.14, 0, 0, 7);
      c.fill();
      this.put('drone', x, y - 0.9 + Math.sin(t * 2.5 + i) * 0.05, frame);
    }
  }
  /** On every plot that touches the farm, just over the fence. */
  private drawSigns(): void {
    const { c, farm } = this;
    farm.owned.forEach((on, plot) => {
      if (on) return;
      const [x, y] = plotCorner(plot);
      const half = PLOT / 2;
      const at = [
        [x - 1, y + half, x + 2.6, y + half],
        [x + PLOT, y + half, x + PLOT - 2.6, y + half],
        [x + half, y - 1, x + half, y + 2.6],
        [x + half, y + PLOT, x + half, y + PLOT - 2.6],
      ].find(([a, b]) => farm.owns(Math.floor(a), Math.floor(b)));
      if (!at) return;
      const [, , sx, sy] = at;
      box(c, sx - 0.09, sy - 0.2, 0.18, 1.3, 0.04, '#7b5233');
      box(c, sx - 1.5, sy - 1.1, 3, 1.2, 0.16, '#7b5233');
      box(c, sx - 1.42, sy - 1.06, 2.84, 1.02, 0.12, '#fff0d8');
      c.fillStyle = '#26343f';
      c.font = '800 0.66px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText('For sale', sx, sy - 0.32);
    });
  }
  private drawPlace(p: Place): void {
    const { c, farm } = this;
    const x = p.at % WIDE;
    const y = Math.floor(p.at / WIDE);
    const t = this.still ? 0 : this.seconds;
    if (p.kind === 'depot') {
      this.put('depot', x, y);
      if (!farm.joined(p)) this.note(x + 1, y + 0.2, '!');
      return;
    }
    if (p.kind === 'factory') {
      this.put('factory', x, y);
      if (p.makes >= 0) paintGood(c, RECIPES[p.makes].makes, x + 0.25, y + 0.95, 0.6);
      else this.note(x + 0.55, y + 1.25, '?');
      if (farm.jammed(p)) this.note(x + 1, y + 0.2, '!');
      if (p.makes >= 0 && farm.canMake(p))
        for (let i = 0; i < 3; i++) {
          const k = (t * 0.35 + i / 3 + x * 0.17) % 1;
          c.globalAlpha = 0.5 * (1 - k);
          c.fillStyle = '#e9e4da';
          c.beginPath();
          c.arc(x + 1.6 + k * 0.6, y - 0.7 - k * 1.3, 0.16 + k * 0.3, 0, 7);
          c.fill();
          c.globalAlpha = 1;
        }
      if (!farm.joined(p)) this.note(x + 1, y + 0.2, '!');
      return;
    }
    if (p.count === 0) this.note(x + 1.5, y + 1.5, '?');
    if (!farm.joined(p)) this.note(x + 1.5, y + 0.3, '!');
    // Each wanders on a slow path of its own, and stops for a while at each end.
    const herd = Array.from({ length: p.count }, (_, i) => {
      const a = t * (0.16 + dice(i, p.at, 60) * 0.1) + dice(i, p.at, 61) * 7;
      const b = t * (0.13 + dice(i, p.at, 62) * 0.1) + dice(i, p.at, 63) * 7;
      const rest = (v: number): number => Math.max(-1, Math.min(1, Math.sin(v) * 1.5));
      const step = Math.cos(a) * (Math.abs(Math.sin(a) * 1.5) < 1 ? 1 : 0);
      return { x: x + 1 + rest(a) * 0.86, y: y + 1.2 + rest(b) * 0.72, step };
    }).sort((a, b) => a.y - b.y);
    for (const h of herd) {
      const gait = h.step === 0 ? 0 : Math.floor(t * 9) % SWAYS;
      if (h.step > 0) {
        c.save();
        c.translate(2 * h.x + 1, 0);
        c.scale(-1, 1);
        this.put(ANIMALS[p.animal], h.x, h.y, gait);
        c.restore();
      } else this.put(ANIMALS[p.animal], h.x, h.y, gait);
    }
  }
  /** An arrow over the house, big enough to see from far out. */
  private drawCall(): void {
    const { houseAt, house } = this.farm;
    const bob = this.still ? 0 : Math.abs(Math.sin(this.seconds * 3)) * 0.25;
    const y = Math.floor(houseAt / WIDE) - (house > 4 ? 1.9 : 0.8) - bob;
    this.note((houseAt % WIDE) + 1, y, '↑', Math.max(1, 34 / this.zoom));
  }
  /** A round mark over something that wants attention. */
  private note(x: number, y: number, text: string, size = 1): void {
    const { c } = this;
    c.fillStyle = '#26343f';
    c.beginPath();
    c.arc(x, y, 0.42 * size, 0, 7);
    c.fill();
    c.fillStyle = '#ffc94d';
    c.font = `800 ${0.6 * size}px ui-rounded, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.fillText(text, x, y + 0.21 * size);
  }
  /** Farmhands jump from job to job in the rules, so walk them there. */
  private moveHands(): void {
    const { hands } = this.farm;
    while (this.walkers.length < hands.length) this.walkers.push({ ...hands[this.walkers.length], gait: 0 });
    hands.forEach((h, i) => {
      const w = this.walkers[i];
      // Two on the same tile would hide each other.
      const dx = h.x + (i % 2 ? 0.25 : -0.2) - w.x;
      const dy = h.y + (i % 3) * 0.12 - w.y;
      const far = Math.hypot(dx, dy);
      if (far < 0.03) {
        w.gait = 0;
        return;
      }
      const k = this.still ? 1 : Math.min(1, 0.12 + 0.05 / far);
      w.x += dx * k;
      w.y += dy * k;
      w.gait += 0.35;
    });
  }

  private drawGhost(): void {
    const { c, ghost } = this;
    if (!ghost) return;
    if (ghost.edges) {
      const hedge = ghost.sprite === 'hedge';
      c.fillStyle = hedge ? '#fff6e659' : ghost.sprite === 'pipe' ? '#5fd0e8a0' : '#9a6440c0';
      for (const at of ghost.gain) c.fillRect((at % WIDE) + 0.04, Math.floor(at / WIDE) + 0.04, 0.92, 0.92);
      const lines = new Path2D();
      for (const id of ghost.edges) {
        const { x, y, down } = edgeAt(id);
        lines.moveTo(x, y);
        lines.lineTo(x + (down ? 0 : 1), y + (down ? 1 : 0));
      }
      c.lineCap = 'round';
      c.strokeStyle = '#26343f';
      c.lineWidth = hedge ? 0.34 : 0.2;
      c.stroke(lines);
      c.strokeStyle = ghost.good ? (hedge ? '#8fd163' : '#fff6e6') : '#d8344f';
      c.lineWidth = hedge ? 0.2 : 0.1;
      c.stroke(lines);
      return;
    }
    c.fillStyle = ghost.sprite !== 'well' && ghost.sprite !== 'pipe' ? '#fff6e659' : '#5fd0e880';
    for (const at of ghost.gain) c.fillRect((at % WIDE) + 0.08, Math.floor(at / WIDE) + 0.08, 0.84, 0.84);
    if (isPlace(ghost.sprite)) {
      const n = SPAN[ghost.sprite];
      const x = ghost.cells[0] % WIDE;
      const y = Math.floor(ghost.cells[0] / WIDE);
      c.fillStyle = ghost.good ? '#fff6e6b0' : '#d8344fcc';
      c.beginPath();
      c.roundRect(x + 0.05, y + 0.05, n - 0.1, n - 0.1, 0.25);
      c.fill();
      if (ghost.sprite !== 'paddock') this.put(ghost.sprite, x, y);
      c.strokeStyle = ghost.good ? '#2b2f38' : '#7d1c25';
      c.lineWidth = 0.1;
      c.stroke();
      return;
    }
    for (const at of ghost.cells) {
      const x = at % WIDE;
      const y = Math.floor(at / WIDE);
      c.fillStyle = !ghost.good
        ? '#d8344fcc'
        : ghost.sprite === 'pipe'
          ? '#2b7391'
          : ghost.sprite === 'road'
            ? '#ecd2a0'
            : '#fff6e6b0';
      c.beginPath();
      c.roundRect(x + 0.05, y + 0.05, 0.9, 0.9, 0.2);
      c.fill();
      if (ghost.sprite !== 'road' && ghost.sprite !== 'pipe') this.put(ghost.sprite, x, y);
      c.strokeStyle = ghost.good ? '#2b2f38' : '#7d1c25';
      c.lineWidth = 0.08;
      c.stroke();
    }
  }

  private drawBits(): void {
    const { c } = this;
    this.bits = this.bits.filter((b) => this.seconds - b.born < 0.55);
    for (const b of this.bits) {
      const t = this.seconds - b.born;
      c.fillStyle = b.colour;
      const r = 0.1 * (1 - t);
      c.fillRect(b.x + b.vx * t - r, b.y + b.vy * t + 6 * t * t - r, 2 * r, 2 * r);
    }
  }
  private drawPops(): void {
    const { c, zoom, width, height } = this;
    this.pops = this.pops.filter((p) => this.seconds - p.born < 0.9);
    c.textAlign = 'center';
    c.font = '800 17px ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
    c.lineJoin = 'round';
    c.lineWidth = 4;
    c.strokeStyle = '#26343f';
    for (const p of this.pops) {
      const t = (this.seconds - p.born) / 0.9;
      const x = (p.x - this.x) * zoom + width / 2;
      const y = (p.y - this.y) * zoom + height / 2 - (this.still ? 6 : 30 * t);
      c.globalAlpha = Math.min(1, 3 * (1 - t));
      c.strokeText(p.text, x, y);
      c.fillStyle = p.colour;
      c.fillText(p.text, x, y);
    }
    c.globalAlpha = 1;
  }

  /** Weather and the time of day, over everything. */
  private drawSky(weather: Weather): void {
    const { c, width, height, seconds } = this;
    const wash = (colour: string, alpha: number): void => {
      if (alpha <= 0.004) return;
      c.globalAlpha = alpha;
      c.fillStyle = colour;
      c.fillRect(0, 0, width, height);
      c.globalAlpha = 1;
    };
    wash('#ff9a4d', Math.max(0, this.daylight - 0.45) * 0.34);
    // Smoke dulls the colours a little for each factory at work.
    wash('#7f858c', Math.min(0.16, this.farm.places.filter((p) => p.makes >= 0).length * 0.02));
    // The more it owns, the colder it looks.
    wash('#4a6580', Math.max(0, this.farm.plotCount - HOME.length) * 0.013);
    if (weather === 'drought') wash('#ffc46b', 0.16);
    if (weather === 'frost') wash('#cfe8ff', 0.3);
    if (weather === 'rain') wash('#34587a', 0.16);
    if (weather === 'storm') wash('#1f2c48', 0.32);
    if (weather === 'rain' || weather === 'storm') {
      c.strokeStyle = '#d8efff8c';
      c.lineWidth = 1.5;
      c.beginPath();
      const slant = weather === 'storm' ? 9 : 4;
      const fall = this.still ? 0 : seconds * 620;
      for (let i = 0; i < (weather === 'storm' ? 110 : 65); i++) {
        const y = ((dice(i, 1) * 900 + fall * (0.8 + dice(i, 2) * 0.4)) % (height + 40)) - 20;
        const x = (dice(i, 3) * (width + 60) - y * 0.02 * slant + width) % (width + 60);
        c.moveTo(x, y);
        c.lineTo(x - slant * 0.5, y + 13);
      }
      c.stroke();
    }
    if (weather === 'frost' || weather === 'drought') {
      c.fillStyle = weather === 'frost' ? '#ffffff' : '#ffe9b8';
      for (let i = 0; i < 26; i++) {
        const t = this.still ? 0 : seconds;
        c.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + i);
        const y =
          weather === 'frost'
            ? (dice(i, 5) * height + t * 22) % height
            : height - ((dice(i, 5) * height + t * 14) % height);
        c.fillRect((dice(i, 4) * width + Math.sin(t + i) * 8) % width, y, 3, 3);
      }
      c.globalAlpha = 1;
    }
    const since = seconds - this.dawn;
    wash('#141f3d', since < 0.5 ? 0.55 * (1 - since / 0.5) : 0);
    if (!this.still) wash('#ffffff', seconds > this.flash && seconds < this.flash + 0.18 ? 0.5 : 0);
  }

  // Pulling back from the farm to the whole world.

  /** One world cell, in tiles. */
  private get cellSize(): number {
    return Math.max(WIDE, TALL) + 2 * MARGIN;
  }
  /** The corner of the farm's own cell. */
  private get corner(): { x: number; y: number } {
    return { x: (WIDE - this.cellSize) / 2, y: (this.farm.tall - this.cellSize) / 2 };
  }

  /** Draws the far pictures a little at a time. Call until it is done, before `leave`. */
  *prepare(): Generator<void> {
    const cell = this.cellSize;
    const { x, y } = this.corner;
    const area = (cells: number): Area => ({
      x0: x - cells * cell,
      y0: y - cells * cell,
      x1: x + (cells + (cells === MIDDLE ? 0 : 1)) * cell,
      y1: y + (cells + (cells === MIDDLE ? 0 : 1)) * cell,
    });
    const make = function* (a: Area, pixels: number, of: Farm, fine: boolean): Generator<void, Still> {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = pixels;
      const c = canvas.getContext('2d')!;
      c.scale(pixels / (a.x1 - a.x0), pixels / (a.y1 - a.y0));
      c.translate(-a.x0, -a.y0);
      yield* wild(c, a, of, fine);
      return { canvas, area: a };
    };
    const { tall } = this.farm;
    const near = yield* make(area(2), 1500, this.farm, true);
    const world = yield* make(area(MIDDLE), 1800, this.farm, false);
    {
      const c = world.canvas.getContext('2d')!;
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      const each = world.canvas.width / WORLD;
      terrain(c, each);
      c.restore();
      river(c, world.area);
      yield;
    }
    this.shore(world);
    // The real farm, crops and all.
    const size = 24;
    const canvas = document.createElement('canvas');
    const a = { x0: -1, y0: -2, x1: WIDE + 1, y1: tall + 1 };
    canvas.width = (a.x1 - a.x0) * size;
    canvas.height = (a.y1 - a.y0) * size;
    const c = canvas.getContext('2d')!;
    c.scale(size, size);
    c.translate(-a.x0, -a.y0);
    farmGround(c, this.farm, a);
    for (let at = 0; at < this.farm.size; at++) {
      const t = this.farm.tile[at];
      const name: Sprite | null =
        t === T.crop
          ? `${CROPS[this.farm.crop[at]]}${stageOf(this.farm, at)}`
          : t === T.well
            ? 'well'
            : t === T.silo
              ? 'silo'
              : null;
      if (name)
        c.drawImage(
          this.sprites.get(name, 0, size),
          (at % WIDE) - BOX.left,
          Math.floor(at / WIDE) - BOX.top,
          BOX.width,
          BOX.height,
        );
    }
    for (let y = 0; y <= tall; y++)
      for (let x = 0; x <= WIDE; x++)
        this.hedgesFrom(x, y, (name) =>
          c.drawImage(this.sprites.get(name, 0, size), x - BOX.left, y - BOX.top, BOX.width, BOX.height),
        );
    const h = this.farm.houseAt;
    const b = boxOf('house0');
    c.drawImage(
      this.sprites.get(`house${this.farm.house}`, 0, size),
      (h % WIDE) - b.left,
      Math.floor(h / WIDE) - b.top,
      b.width,
      b.height,
    );
    for (const p of this.farm.places)
      if (p.kind !== 'paddock')
        c.drawImage(
          this.sprites.get(p.kind, 0, size),
          (p.at % WIDE) - b.left,
          Math.floor(p.at / WIDE) - b.top,
          b.width,
          b.height,
        );
    this.globe = new Globe(canvas);
    // Browsers put off the real work until a picture is first used, which would make the journey stutter.
    for (const ready of [world.canvas, near.canvas, canvas]) {
      this.c.drawImage(ready, 0, 0, 64, 64);
      this.c.getImageData(0, 0, 1, 1);
      yield;
    }
    this.stills = { world, near, farm: { canvas, area: a } };
  }
  /** A wobbly coast, between a square and a circle, round a world `n` across with its corner at 0,0. */
  private coast(n: number, inset: number): Path2D {
    const path = new Path2D();
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const square = 1 / Math.max(Math.abs(cos), Math.abs(sin));
      const wobble = Math.sin(a * 9) * 0.013 + Math.sin(a * 23 + 1) * 0.008;
      const far = Math.min((square * 0.62 + 0.4256 + wobble) * (0.5 - inset), 0.499 * square) * n;
      path.lineTo(n / 2 + cos * far, n / 2 + sin * far);
    }
    path.closePath();
    return path;
  }
  /** Leaves only what is inside the coast, with sand round it. */
  private shore({ canvas }: Still): void {
    const c = canvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.strokeStyle = '#e6d29a';
    c.lineWidth = 16;
    c.stroke(this.coast(canvas.width, 0.018));
    c.globalCompositeOperation = 'destination-in';
    c.fill(this.coast(canvas.width, 0.014));
  }

  /** Starts pulling back. `prepare` must have finished. */
  leave(): void {
    if (this.stills) this.away = { t: 0, from: { x: this.x, y: this.y, zoom: this.zoom }, back: false };
  }
  /** Straight to the world, with no journey. */
  arrive(): void {
    this.leave();
    if (this.away) this.away.t = 1;
  }
  /** The block of the world under a finger, if there is any land in it. */
  blockAt(px: number, py: number): number | null {
    const { zoom, x, y } = this.far;
    const { corner, cellSize } = this;
    const at = (p: number, size: number, mid: number, from: number): number =>
      Math.floor((((p - size / 2) / zoom + mid - from) / cellSize + MIDDLE) / BLOCK);
    const i = at(px, this.width, x, corner.x);
    const j = at(py, this.height, y, corner.y);
    const across = WORLD / BLOCK;
    if (i < 0 || j < 0 || i >= across || j >= across) return null;
    return BLOCK_SQUARES[j * across + i].length > 0 ? j * across + i : null;
  }
  lightUp(square: number): void {
    this.globe?.flash(square, this.seconds);
  }
  /** Where the whole world fits between the panels. */
  private get far(): { x: number; y: number; zoom: number } {
    const { width, height, corner, cellSize } = this;
    const { top, bottom } = this.margins;
    const zoom = Math.min(width, height - top - bottom) / (WORLD * cellSize * 1.02);
    return { x: corner.x, y: corner.y + (bottom - top) / 2 / zoom, zoom };
  }
  /** Straight to the end of whichever way it is going. */
  skip(): void {
    if (this.up !== null) {
      this.up = 1;
      return;
    }
    if (this.away) this.away.t = this.away.back ? 0 : 1;
  }
  comeBack(): void {
    if (this.away) this.away.back = true;
  }

  private drawUp(dt: number): void {
    const { c, dpr, seconds, still } = this;
    const { space } = this.farm;
    if (!space || this.up === null) return;
    this.up = Math.min(1, this.up + dt / UP_SECONDS);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const show = (t: number, alpha = 1): void =>
      this.stars.draw(c, this.room, space, t, seconds, still, this.star, this.linking, alpha);
    if (still && this.up < 1) {
      // Three still views, each fading into the next.
      const stops = [0, 0.5, 0.999];
      const at = this.up * 2;
      const i = Math.min(1, Math.floor(at));
      const mix = Math.min(1, Math.max(0, (at - i - 0.3) / 0.5));
      show(stops[i]);
      if (mix > 0) show(stops[i + 1], mix);
    } else show(this.up);
    c.globalAlpha = 1;
    if (this.last) {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const { last } = this;
      const size = SIZES.find((s) => s >= last.size * dpr * 0.95) ?? SIZES[SIZES.length - 1];
      this.stars.drawLast(c, last, seconds, still, (x, y, cell, ripe) => {
        const stage = Math.min(STAGES - 1, Math.floor(ripe * STAGES));
        c.drawImage(
          this.sprites.get(`wheat${stage}` as Sprite, 0, size),
          x - BOX.left * cell,
          y - BOX.top * cell,
          BOX.width * cell,
          BOX.height * cell,
        );
      });
    }
  }
  private drawAway(dt: number): void {
    const { away, stills, width, cellSize } = this;
    if (!away || !stills) return;
    away.t = Math.max(0, Math.min(1, away.t + (away.back ? -2.2 : 1) * (dt / SECONDS)));
    if (away.back && away.t === 0) {
      Object.assign(this, away.from);
      this.away = null;
      this.stills = null;
      this.globe = null;
      this.drawFarm();
      return;
    }
    const { zoom: last, ...middle } = this.far;
    if (this.still) {
      // No movement: three still views, each fading into the next.
      const stops = [away.from.zoom, Math.min(away.from.zoom, width / (cellSize * 3.4)), last];
      const at = away.t * 2;
      const i = Math.min(1, Math.floor(at));
      const mix = Math.min(1, Math.max(0, (at - i - 0.3) / 0.5));
      this.drawFrom(i === 0 ? away.from : { x: WIDE / 2, y: this.farm.tall / 2 }, stops[i], 1, away.t);
      if (mix > 0) this.drawFrom(i === 0 ? { x: WIDE / 2, y: this.farm.tall / 2 } : middle, stops[i + 1], mix, away.t);
      return;
    }
    // Slow to leave and slow to stop, and an even pull in between.
    const s = away.t * away.t * away.t * (away.t * (away.t * 6 - 15) + 10);
    const zoom = Math.exp(Math.log(away.from.zoom) * (1 - s) + Math.log(last) * s);
    const k = s * s;
    this.drawFrom(
      { x: away.from.x * (1 - k) + middle.x * k, y: away.from.y * (1 - k) + middle.y * k },
      zoom,
      1,
      away.t,
    );
    this.drawClouds(zoom, away.t);
  }

  private drawFrom(at: { x: number; y: number }, zoom: number, alpha: number, t: number): void {
    const { c, dpr, width, height, stills } = this;
    if (!stills) return;
    if (zoom >= FAR) {
      const was = { x: this.x, y: this.y, zoom: this.zoom };
      Object.assign(this, { x: at.x, y: at.y, zoom });
      this.drawFarm();
      Object.assign(this, was);
      return;
    }
    c.globalAlpha = alpha;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { world: people } = this.farm;
    const cold = people ? Globe.cold(people) : 0;
    c.fillStyle = '#4796b4';
    c.fillRect(0, 0, width, height);
    if (cold > 0) {
      c.globalAlpha = alpha * cold * 0.7;
      c.fillStyle = '#39505f';
      c.fillRect(0, 0, width, height);
      c.globalAlpha = alpha;
    }
    this.dusk = this.night ? Math.min(1, this.dusk + 0.012) : 0;
    if (this.dusk > 0) {
      c.globalAlpha = alpha * this.dusk;
      c.fillStyle = '#0b1220';
      c.fillRect(0, 0, width, height);
      for (let i = 0; i < 90; i++) {
        const twinkle = this.still ? 0.7 : 0.6 + 0.4 * Math.sin(this.seconds * (0.6 + dice(i, 3, 95)) + i);
        c.globalAlpha = alpha * this.dusk * twinkle;
        c.fillStyle = '#fff6e6';
        const size = 1 + dice(i, 4, 95) * 1.6;
        c.fillRect(dice(i, 1, 95) * width, dice(i, 2, 95) * height, size, size);
      }
      c.globalAlpha = alpha;
    }
    c.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (width / 2 - at.x * zoom), dpr * (height / 2 - at.y * zoom));
    const { world, near, farm } = stills;
    const show = (s: Still): void =>
      c.drawImage(s.canvas, s.area.x0, s.area.y0, s.area.x1 - s.area.x0, s.area.y1 - s.area.y0);
    c.imageSmoothingQuality = 'high';
    show(world);
    // The finer picture only while it is bigger than the coarse one can show.
    const fine = Math.min(1, Math.max(0, (zoom - 1.1) / 0.9));
    if (fine > 0) {
      c.globalAlpha = alpha * fine;
      show(near);
    }
    const lines = Math.min(1, Math.max(0, (1.6 - zoom) / 0.9));
    const { corner, cellSize, globe } = this;
    const half = MIDDLE * cellSize;
    if (people && globe) {
      globe.update(people);
      c.globalAlpha = alpha;
      c.drawImage(globe.farms, corner.x - half, corner.y - half, 2 * half, 2 * half);
    }
    if (lines > 0) this.drawCells(zoom, alpha * lines);
    c.globalAlpha = alpha;
    show(farm);
    if (cold > 0) {
      c.save();
      c.translate(corner.x - half, corner.y - half);
      c.globalAlpha = alpha * cold * 0.3;
      c.fillStyle = '#3d5568';
      c.fill(this.coast(2 * half, 0.014));
      c.restore();
    }
    if (people && globe && t >= 1) {
      c.save();
      c.translate(corner.x - half, corner.y - half);
      c.scale(cellSize, cellSize);
      globe.marks(c, people, this.picked, 1 / (zoom * cellSize), this.seconds, this.still);
      c.restore();
    }
    if (lines > 0) this.drawFlag(zoom, alpha * lines, people && people.count > 12 ? 0 : t);
    c.globalAlpha = 1;
  }
  /** Hedges between the farms that are not there yet. */
  private drawCells(zoom: number, alpha: number): void {
    const { c, corner, cellSize } = this;
    const half = MIDDLE * cellSize;
    c.save();
    c.translate(corner.x - half, corner.y - half);
    c.clip(this.coast(2 * half, 0.022));
    c.globalAlpha = alpha * 0.28;
    c.strokeStyle = '#1d4a35';
    c.lineWidth = 1 / zoom;
    c.beginPath();
    for (let i = 1; i < WORLD; i++) {
      c.moveTo(i * cellSize, 0);
      c.lineTo(i * cellSize, 2 * half);
      c.moveTo(0, i * cellSize);
      c.lineTo(2 * half, i * cellSize);
    }
    c.stroke();
    c.restore();
  }
  private drawFlag(zoom: number, alpha: number, t: number): void {
    const { c, corner, cellSize } = this;
    c.globalAlpha = alpha;
    const px = 1 / zoom;
    c.strokeStyle = '#ec4a3f';
    c.lineWidth = 2 * px;
    c.strokeRect(corner.x, corner.y, cellSize, cellSize);
    if (t < 1) return;
    const pulse = this.still ? 0.4 : (this.seconds * 0.7) % 1;
    c.globalAlpha = alpha * (1 - pulse);
    c.strokeStyle = '#ffc94d';
    c.lineWidth = 3 * px;
    c.beginPath();
    c.arc(corner.x + cellSize / 2, corner.y + cellSize / 2, (12 + 26 * pulse) * px, 0, 7);
    c.stroke();
    c.globalAlpha = 1;
  }
  /** Clouds pass on the way up, so that it feels high. */
  private drawClouds(zoom: number, t: number): void {
    const { c, dpr, width, height } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sheet = this.sprites.get('cloud', 0, 96);
    for (let i = 0; i < 9; i++) {
      // Each is met at its own height, then falls away below.
      const met = 6 - i * 0.62;
      const size = (zoom / met) * (70 + dice(i, 50) * 45) * 2;
      if (zoom > met * 2.6 || size < 3) continue;
      const near = Math.min(1, (met * 2.6 - zoom) / (met * 0.9));
      c.globalAlpha = 0.85 * near * Math.min(1, size / 30) * (t > 0.97 ? (1 - t) / 0.03 : 1);
      const a = i * 2.4 + dice(i, 51);
      // Never in front of the farm.
      const away = (zoom / met) * (215 + dice(i, 52) * 170);
      c.drawImage(
        sheet,
        width / 2 + Math.cos(a) * away - size,
        height / 2 + Math.sin(a) * away * 1.5 - size,
        size * 2,
        size * 2.6,
      );
    }
    c.globalAlpha = 1;
  }
}
