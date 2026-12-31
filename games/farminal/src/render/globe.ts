import {
  BLOCK,
  BLOCK_SQUARES,
  BLOCKS,
  HOME_SQUARE,
  LAND_SQUARES,
  SPREADS,
  TERRAIN,
  TOWNS,
  USES,
  WORLD,
  type World,
} from '../sim';
import { dice } from './ground';
import { box } from './sprites';

type Ctx = CanvasRenderingContext2D;

/** Pixels for one square in the picture of all the farms. */
const EACH = 40;
const ACROSS = WORLD / BLOCK;
export const USE_COLOUR = { food: '#ffc94d', feed: '#c98bd9', machines: '#8fd0e8' } as const;

/** Hills and deserts, over the wild land. One square is `cell` across. */
export function terrain(c: Ctx, cell: number): void {
  const blob = (i: number, colour: string, size: number): void => {
    const x = (i % WORLD) + 0.5;
    const y = Math.floor(i / WORLD) + 0.5;
    c.fillStyle = colour;
    c.beginPath();
    for (let n = 0; n < 3; n++)
      c.ellipse(
        (x + dice(i, n, 80) * 0.5 - 0.25) * cell,
        (y + dice(i, n, 81) * 0.5 - 0.25) * cell,
        size * cell,
        size * cell * 0.85,
        0,
        0,
        7,
      );
    c.fill();
  };
  const all = [...TERRAIN.keys()];
  const [hills, sands] = [all.filter((i) => TERRAIN[i] === 'hill'), all.filter((i) => TERRAIN[i] === 'desert')];
  for (const i of hills) blob(i, '#7f9a56', 0.62);
  for (const i of sands) blob(i, '#cfae68', 0.66);
  for (const i of sands) blob(i, '#e6cc8b', 0.55);
  for (const i of sands) {
    c.strokeStyle = '#c6a45e';
    c.lineWidth = cell * 0.05;
    c.lineCap = 'round';
    for (let n = 0; n < 2; n++) {
      const x = ((i % WORLD) + 0.2 + dice(i, n, 82) * 0.4) * cell;
      const y = (Math.floor(i / WORLD) + 0.25 + n * 0.45) * cell;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + cell * 0.18, y - cell * 0.16, x + cell * 0.36, y);
      c.stroke();
    }
  }
  for (const i of hills) {
    const x = ((i % WORLD) + 0.3 + dice(i, 1, 83) * 0.4) * cell;
    const y = (Math.floor(i / WORLD) + 0.9) * cell;
    const [w, h] = [cell * (0.42 + dice(i, 2, 83) * 0.2), cell * (0.6 + dice(i, 3, 83) * 0.4)];
    for (const [colour, from, to] of [
      ['#6f6a58', -1, 1],
      ['#a39c83', -1, 0.15],
    ] as const) {
      c.fillStyle = colour;
      c.beginPath();
      c.moveTo(x + from * w, y);
      c.quadraticCurveTo(x - w * 0.2, y - h * 0.6, x, y - h);
      c.quadraticCurveTo(x + to * w * 0.5, y - h * 0.5, x + to * w, y);
      c.fill();
    }
    c.fillStyle = '#f4f1e6';
    c.beginPath();
    c.moveTo(x, y - h);
    c.lineTo(x + w * 0.24, y - h * 0.68);
    c.lineTo(x - w * 0.24, y - h * 0.68);
    c.fill();
  }
}

/** What crews have done to the world: every square a copy of the player's own farm. */
export class Globe {
  readonly farms = document.createElement('canvas');
  private readonly looks = Array<string>(BLOCKS).fill('');
  private readonly copies: HTMLCanvasElement[] = [];
  private flashes: { at: number; born: number }[] = [];

  /** `farm` is a picture of the farm, one square of the world across. */
  constructor(farm: HTMLCanvasElement) {
    this.farms.width = this.farms.height = WORLD * EACH;
    for (const use of [...USES, null]) {
      const copy = document.createElement('canvas');
      copy.width = copy.height = EACH;
      const c = copy.getContext('2d')!;
      c.imageSmoothingQuality = 'high';
      c.fillStyle = '#86bd5e';
      c.fillRect(0, 0, EACH, EACH);
      c.drawImage(farm, 1, 1, EACH - 2, EACH - 2);
      // A strong tint, so that what land is for can be told at a glance.
      c.globalAlpha = use === 'food' ? 0 : 0.5;
      c.fillStyle = use === 'feed' ? '#8a4f9c' : use === 'machines' ? '#4b7f9c' : '#4a4038';
      c.fillRect(0, 0, EACH, EACH);
      c.globalAlpha = 1;
      this.copies.push(copy);
    }
  }
  flash(at: number, now: number): void {
    this.flashes.push({ at, born: now });
  }
  /** Paints any block that has changed. */
  update(world: World): void {
    const c = this.farms.getContext('2d')!;
    for (let b = 0; b < BLOCKS; b++) {
      const look = `${world.countIn(b)} ${world.uses[b]} ${world.rest[b] > 0}`;
      if (look === this.looks[b]) continue;
      this.looks[b] = look;
      const copy = this.copies[world.rest[b] > 0 ? USES.length : world.uses[b]];
      // Blight can give land back, so start from nothing.
      c.clearRect((b % ACROSS) * BLOCK * EACH, Math.floor(b / ACROSS) * BLOCK * EACH, BLOCK * EACH, BLOCK * EACH);
      for (const i of BLOCK_SQUARES[b])
        if (world.farmed[i] && i !== HOME_SQUARE) c.drawImage(copy, (i % WORLD) * EACH, Math.floor(i / WORLD) * EACH);
    }
  }

  /** Over the map: who is where. Drawn with one square as one unit, and `px` as one pixel. */
  marks(c: Ctx, world: World, picked: number | null, px: number, now: number, still: boolean): void {
    const working = world.working;
    c.lineJoin = 'round';
    c.strokeStyle = '#1b262f40';
    c.lineWidth = 1.2 * px;
    c.beginPath();
    for (let i = 1; i < ACROSS; i++) {
      c.moveTo(i * BLOCK, 0.6);
      c.lineTo(i * BLOCK, WORLD - 0.6);
      c.moveTo(0.6, i * BLOCK);
      c.lineTo(WORLD - 0.6, i * BLOCK);
    }
    c.stroke();
    const corner = (b: number): [number, number] => [(b % ACROSS) * BLOCK, Math.floor(b / ACROSS) * BLOCK];
    for (const b of world.list) {
      const [x, y] = corner(b);
      const busy = working.includes(b);
      c.setLineDash(busy ? [] : [5 * px, 4 * px]);
      c.strokeStyle = busy ? '#fff6e6' : '#fff6e6b0';
      c.lineWidth = (busy ? 2.5 : 1.5) * px;
      c.strokeRect(x + 2 * px, y + 2 * px, BLOCK - 4 * px, BLOCK - 4 * px);
    }
    c.setLineDash([]);
    for (let b = 0; b < BLOCKS; b++) if (world.blight[b] > 0) this.blight(c, world, b, corner, px, now, still);
    if (picked !== null) {
      const [x, y] = corner(picked);
      c.strokeStyle = '#1b262f';
      c.lineWidth = 6 * px;
      c.strokeRect(x, y, BLOCK, BLOCK);
      c.strokeStyle = '#ffc94d';
      c.lineWidth = 3.5 * px;
      c.strokeRect(x, y, BLOCK, BLOCK);
    }
    // The square each crew is on, filling as they go.
    for (const b of working) {
      const at = world.next(b);
      if (at === null) continue;
      const share = world.done[b] / world.costOf(TERRAIN[at]).work;
      const [x, y] = [at % WORLD, Math.floor(at / WORLD)];
      c.fillStyle = '#1b262f80';
      c.fillRect(x, y, 1, 1);
      c.fillStyle = '#ffc94d';
      c.fillRect(x, y + 1 - share, 1, share);
      const short = world.short(b) !== null && share === 0;
      const bob = still ? 0 : Math.abs(Math.sin(now * 5 + b)) * 0.25;
      this.crew(c, x + 0.5, y + 0.1 - (short ? 0 : bob), Math.max(1.5, 17 * px), short);
    }
    for (const b of TOWNS.keys()) if (world.towns[b]) this.town(c, corner(b), px);
    this.flashes = this.flashes.filter((f) => now - f.born < 0.7);
    for (const f of this.flashes) {
      c.globalAlpha = 0.8 * (1 - (now - f.born) / 0.7);
      c.fillStyle = '#fffbe8';
      c.fillRect(f.at % WORLD, Math.floor(f.at / WORLD), 1, 1);
    }
    c.globalAlpha = 1;
  }
  /** Brown blotches that grow, the months left before it spreads, and a red line round whoever is next. */
  private blight(
    c: Ctx,
    world: World,
    b: number,
    corner: (b: number) => [number, number],
    px: number,
    now: number,
    still: boolean,
  ): void {
    const [x, y] = corner(b);
    const months = SPREADS + 1 - world.blight[b];
    const grown = Math.min(1, 0.45 + world.blight[b] / (2 * SPREADS));
    const burning = world.burning.includes(b);
    c.fillStyle = '#3a2415';
    for (const i of BLOCK_SQUARES[b]) {
      if (!world.farmed[i]) continue;
      c.globalAlpha = 0.5 + 0.3 * dice(i, 1, 90);
      c.beginPath();
      c.arc((i % WORLD) + 0.5, Math.floor(i / WORLD) + 0.5, 0.35 + 0.35 * grown * dice(i, 2, 90) + 0.1, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    if (!burning && months > 0) {
      c.strokeStyle = '#ff5a4a';
      c.lineWidth = 2.5 * px;
      c.setLineDash([4 * px, 4 * px]);
      c.lineDashOffset = still ? 0 : -now * 14 * px;
      for (const to of world.threatens(b)) {
        const [tx, ty] = corner(to);
        c.strokeRect(tx + 3 * px, ty + 3 * px, BLOCK - 6 * px, BLOCK - 6 * px);
      }
      c.setLineDash([]);
    }
    const [mx, my, r] = [x + BLOCK / 2, y + BLOCK / 2, 13 * px];
    if (burning) {
      const flick = still ? 0 : Math.sin(now * 11) * 0.12;
      for (const [colour, k] of [
        ['#ec4a3f', 1.5],
        ['#ff9a3d', 1.05],
        ['#ffe08a', 0.55],
      ] as const) {
        c.fillStyle = colour;
        c.beginPath();
        c.moveTo(mx, my - r * k * (1.2 + flick));
        c.quadraticCurveTo(mx + r * k * 1.1, my + r * 0.1, mx, my + r * 0.9);
        c.quadraticCurveTo(mx - r * k * 1.1, my + r * 0.1, mx, my - r * k * (1.2 + flick));
        c.fill();
      }
      return;
    }
    c.fillStyle = '#d8344f';
    c.beginPath();
    c.arc(mx, my, r, 0, 7);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = `800 ${15 * px}px ui-rounded, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.fillText(months > 0 ? String(months) : '!', mx, my + 5.4 * px);
  }
  /** A small yellow tractor, or a red one if it is waiting for something. */
  private crew(c: Ctx, x: number, y: number, size: number, waits: boolean): void {
    c.save();
    c.translate(x - size / 2, y - size / 2);
    c.scale(size, size);
    box(c, 0.08, 0.3, 0.84, 0.42, 0.1, '#1b262f');
    box(c, 0.42, 0.04, 0.44, 0.5, 0.08, '#1b262f');
    box(c, 0.14, 0.36, 0.72, 0.3, 0.06, waits ? '#ec4a3f' : '#ffc94d');
    box(c, 0.48, 0.1, 0.32, 0.3, 0.05, '#cdeaf5');
    for (const [wx, r] of [
      [0.26, 0.17],
      [0.7, 0.23],
    ]) {
      c.fillStyle = '#1b262f';
      c.beginPath();
      c.arc(wx, 0.76, r, 0, 7);
      c.fill();
      c.fillStyle = '#e9e4da';
      c.beginPath();
      c.arc(wx, 0.76, r * 0.42, 0, 7);
      c.fill();
    }
    c.restore();
  }
  private town(c: Ctx, [x, y]: [number, number], px: number): void {
    const s = Math.max(1, 13 * px);
    const mid = BLOCK / 2;
    for (const [dx, dy, roof] of [
      [-0.9, 0.1, '#c9452f'],
      [0.75, 0.2, '#2f6f8f'],
      [0, -0.35, '#c9452f'],
    ] as const) {
      const hx = x + mid + dx * s;
      const hy = y + mid + dy * s;
      box(c, hx - 0.5 * s, hy - 0.3 * s, s, 0.8 * s, 0.05, '#fff0d8');
      c.fillStyle = roof;
      c.beginPath();
      c.moveTo(hx - 0.65 * s, hy - 0.25 * s);
      c.lineTo(hx, hy - 0.85 * s);
      c.lineTo(hx + 0.65 * s, hy - 0.25 * s);
      c.fill();
      box(c, hx - 0.13 * s, hy + 0.05 * s, 0.26 * s, 0.45 * s, 0.02, '#7b5233');
    }
  }
  /** How cold it has all become, from 0 to 1. */
  static cold(world: World): number {
    return world.count / LAND_SQUARES;
  }
}
