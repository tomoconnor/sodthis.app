import { apart, FARM, FIELD, HOME_STAR, RIPE, BESIDE, type Space, STARS, STRAY, TURNS, WILD, ATTACKS } from '../sim';
import { dice } from './ground';

type Ctx = CanvasRenderingContext2D;
interface Spot {
  x: number;
  y: number;
}
/** What the panels leave free. */
export interface Room {
  width: number;
  height: number;
  top: number;
  bottom: number;
}
/** The last field: the dark between the stars, in squares of the screen. */
export interface LastField {
  size: number;
  across: number;
  down: number;
  tilled: Uint8Array;
  /** The square with the seed in it, or -1. */
  seed: number;
  /** Seconds since it was sown, and since it began to be picked, or -1. */
  grown: number;
  picking: number;
  /** Whether that one square is left. */
  leave: boolean;
}

const GLOW = ['#ffd76a', '#ff7f5e', '#8cc4ff'] as const;
const SIZE = [7, 5.2, 9] as const;
const BALL = 256;
const smooth = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** The starfield, and the way there from the world map. */
export class Stars {
  /** The world as it was when it was left, and the same curled into a ball. */
  private world: HTMLCanvasElement | null = null;
  private ball: HTMLCanvasElement | null = null;
  /** The ball again, brighter, for when it is only a few pixels across. */
  private mini: HTMLCanvasElement | null = null;
  /** Which farms have signal, worked out once a frame. */
  private touch: boolean[] = [];
  private start = { x: 0, y: 0, r: 1 };
  private readonly glows: HTMLCanvasElement[] = [];

  /** Takes the world's picture off the screen. `x`, `y` and `r` say where it is there; `coast` cuts out the sea. */
  capture(screen: HTMLCanvasElement, dpr: number, x: number, y: number, r: number, coast: (n: number) => Path2D): void {
    this.start = { x, y, r };
    const size = Math.max(2, Math.round(2 * r * dpr));
    const world = document.createElement('canvas');
    world.width = world.height = size;
    const c = world.getContext('2d')!;
    c.drawImage(screen, (x - r) * dpr, (y - r) * dpr, 2 * r * dpr, 2 * r * dpr, 0, 0, size, size);
    c.globalCompositeOperation = 'destination-in';
    c.fill(coast(size));
    this.world = world;
    const ball = document.createElement('canvas');
    ball.width = ball.height = BALL;
    const b = ball.getContext('2d')!;
    b.translate(BALL / 2, BALL / 2);
    this.curl(b, BALL / 2, 1);
    this.ball = ball;
    const mini = document.createElement('canvas');
    mini.width = mini.height = 64;
    const m = mini.getContext('2d')!;
    m.fillStyle = '#86c653';
    m.beginPath();
    m.arc(32, 32, 31, 0, 7);
    m.fill();
    m.globalCompositeOperation = 'source-atop';
    m.fillStyle = '#ffcf4a';
    for (const y of [12, 30, 48]) m.fillRect(0, y, 64, 8);
    m.globalAlpha = 0.45;
    m.drawImage(ball, 0, 0, 64, 64);
    this.mini = mini;
  }
  get ready(): boolean {
    return this.ball !== null;
  }

  /** The world about 0,0, bent by `k` from flat to a ball. */
  private curl(c: Ctx, r: number, k: number): void {
    const { world } = this;
    if (!world) return;
    const n = world.width;
    const strips = Math.max(24, Math.min(220, Math.round(r)));
    // The sea it was cut out of, so that the ball is whole.
    c.save();
    if (k > 0) {
      c.globalAlpha *= k;
      c.fillStyle = '#35586b';
      c.beginPath();
      c.arc(0, 0, r * 0.995, 0, 7);
      c.fill();
      c.globalAlpha /= k;
    }
    for (let i = 0; i < strips; i++) {
      const [v0, v1] = [(2 * i) / strips - 1, (2 * (i + 1)) / strips - 1];
      const from = (v: number): number => (v * (1 - k) + (Math.asin(v) / (Math.PI / 2)) * k + 1) / 2;
      const mid = (v0 + v1) / 2;
      const wide = r * (1 - k + Math.sqrt(1 - mid * mid) * k);
      const [s0, s1] = [from(v0) * n, from(v1) * n];
      c.drawImage(world, 0, s0, n, Math.max(0.5, s1 - s0), -wide, v0 * r, 2 * wide, (v1 - v0) * r + 0.6);
    }
    if (k > 0) {
      const shade = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
      shade.addColorStop(0, '#ffffff30');
      shade.addColorStop(0.5, '#10203000');
      shade.addColorStop(1, '#060b14d0');
      c.globalAlpha *= k;
      c.fillStyle = shade;
      c.beginPath();
      c.arc(0, 0, r, 0, 7);
      c.fill();
    }
    c.restore();
  }
  private glow(kind: number): HTMLCanvasElement {
    if (!this.glows[kind]) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const c = canvas.getContext('2d')!;
      const g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.16, GLOW[kind]);
      g.addColorStop(0.32, `${GLOW[kind]}66`);
      g.addColorStop(1, `${GLOW[kind]}00`);
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      this.glows[kind] = canvas;
    }
    return this.glows[kind];
  }

  /** Pixels to a cell once everything is in view, and where each star is. The long side goes down on a tall screen. */
  private layout({ width, height, top, bottom }: Room): { k: number; at: (star: number) => Spot } {
    const tall = height - top - bottom >= width * 0.8;
    const [across, down] = tall ? [FIELD.y, FIELD.x] : [FIELD.x, FIELD.y];
    const k = Math.min(width / across, (height - top - bottom) / down);
    const mid = top + (height - top - bottom) / 2;
    return {
      k,
      at: (star) => {
        const { x, y } = STARS[star];
        const [i, j] = tall ? [y, x] : [x, y];
        return { x: width / 2 + (i - across / 2) * k, y: mid + (j - down / 2) * k };
      },
    };
  }
  /** The star nearest a finger, if one is near enough. */
  starAt(room: Room, px: number, py: number): number | null {
    const { at, k } = this.layout(room);
    let best: number | null = null;
    let least = Math.max(24, k * 3);
    STARS.forEach((_, i) => {
      const p = at(i);
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < least) [best, least] = [i, d];
    });
    return best;
  }

  /** `t` goes from 0, the world map, to 1, every star in view. Drawn in pixels of the screen. */
  draw(
    c: Ctx,
    room: Room,
    space: Space,
    t: number,
    now: number,
    still: boolean,
    picked: number | null,
    linking: number | null,
    alpha = 1,
  ): void {
    const { width, height } = room;
    const { k: last, at } = this.layout(room);
    const { start } = this;
    const home = at(HOME_STAR);
    const final = SIZE[0] * this.scale(last);
    // Slow to leave and slow to stop. It curls up first, and only then falls away.
    const s = smooth((t - 0.12) / 0.88);
    const r = Math.exp(Math.log(start.r) * (1 - s) + Math.log(final) * s);
    const k = (last * r) / final;
    const way = s * s;
    const x = start.x * (1 - way) + home.x * way;
    const y = start.y * (1 - way) + home.y * way;
    c.globalAlpha = alpha;
    c.fillStyle = '#0b1220';
    c.fillRect(0, 0, width, height);
    for (let i = 0; i < 90; i++) {
      c.globalAlpha = alpha * (still ? 0.4 : 0.3 + 0.25 * Math.sin(now * (0.6 + dice(i, 3, 95)) + i));
      c.fillStyle = '#fff6e6';
      const size = 1 + dice(i, 4, 95) * 1.1;
      c.fillRect(dice(i, 1, 95) * width, dice(i, 2, 95) * height, size, size);
    }
    c.globalAlpha = alpha;
    // Where everything is now, from the camera's height.
    const spot = (i: number): Spot => {
      const p = at(i);
      return { x: x + ((p.x - home.x) * k) / last, y: y + ((p.y - home.y) * k) / last };
    };
    const there = t >= 1;
    if (there) this.links(c, space, spot, now, still);
    const grow = Math.min(6, k / last) ** 0.5 * this.scale(last);
    for (let i = 0; i < STARS.length; i++) {
      if (i === HOME_STAR) continue;
      const p = spot(i);
      if (p.x < -60 || p.y < -60 || p.x > width + 60 || p.y > height + 60) continue;
      this.star(c, space, i, p, grow, there, now, still);
    }
    c.save();
    c.translate(x, y);
    const curl = smooth(t / 0.3);
    if (curl < 1) this.curl(c, r, curl);
    else if (this.ball) {
      // From far enough away, it is a star like any other.
      c.globalAlpha = alpha * smooth((t - 0.7) / 0.3);
      c.drawImage(this.glow(0), -r * 3.2, -r * 3.2, r * 6.4, r * 6.4);
      c.globalAlpha = alpha;
      c.drawImage(this.ball, -r, -r, 2 * r, 2 * r);
      if (this.mini) {
        c.globalAlpha = alpha * smooth((22 - r) / 12);
        c.drawImage(this.mini, -r, -r, 2 * r, 2 * r);
      }
    }
    c.restore();
    if (!there) return;
    this.ring(c, home, final + 3.5, '#ff6b5e', 2);
    this.marks(c, space, spot, last, now, still, picked, linking);
    c.globalAlpha = 1;
  }
  /** Stars are drawn a little smaller where there is less room. */
  private scale(k: number): number {
    return Math.max(0.8, Math.min(1.5, k / 11));
  }
  private ring(c: Ctx, p: Spot, r: number, colour: string, width: number): void {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.beginPath();
    c.arc(p.x, p.y, r, 0, 7);
    c.stroke();
  }

  private links(c: Ctx, space: Space, spot: (i: number) => Spot, now: number, still: boolean): void {
    const touch = space.touch();
    this.touch = touch;
    c.lineCap = 'round';
    for (const on of [false, true]) {
      c.beginPath();
      for (let a = 0; a < STARS.length; a++)
        for (const b of BESIDE[a]) {
          if (b < a || space.state[a] !== FARM || space.state[b] !== FARM) continue;
          if ((touch[a] && touch[b]) !== on) continue;
          const [p, q] = [spot(a), spot(b)];
          c.moveTo(p.x, p.y);
          c.lineTo(q.x, q.y);
        }
      c.setLineDash(on ? [] : [2, 5]);
      c.strokeStyle = on ? '#8fdc7a90' : '#ffb04d90';
      c.lineWidth = on ? 2 : 1.6;
      c.stroke();
    }
    c.setLineDash([]);
    for (const [a, b] of space.gates) {
      const [p, q] = [spot(a), spot(b)];
      const [mx, my] = [(p.x + q.x) / 2, (p.y + q.y) / 2];
      const bend = 0.14;
      const path = new Path2D();
      path.moveTo(p.x, p.y);
      path.quadraticCurveTo(mx + (q.y - p.y) * bend, my - (q.x - p.x) * bend, q.x, q.y);
      c.strokeStyle = '#b58cff55';
      c.lineWidth = 7;
      c.stroke(path);
      c.strokeStyle = '#d9c2ff';
      c.lineWidth = 2;
      c.setLineDash([7, 6]);
      c.lineDashOffset = still ? 0 : -now * 16;
      c.stroke(path);
      c.setLineDash([]);
    }
  }

  private star(
    c: Ctx,
    space: Space,
    i: number,
    p: Spot,
    grow: number,
    there: boolean,
    now: number,
    still: boolean,
  ): void {
    const { kind } = STARS[i];
    const r = SIZE[kind] * grow;
    const state = space.state[i];
    if (state === STRAY) {
      const spin = still ? 0 : now * 0.5;
      c.fillStyle = '#e0457b';
      c.beginPath();
      for (let n = 0; n < 16; n++) {
        const a = (n / 16) * Math.PI * 2 + spin;
        const far = n % 2 ? r * 1.05 : r * 1.75;
        c.lineTo(p.x + Math.cos(a) * far, p.y + Math.sin(a) * far);
      }
      c.fill();
      return;
    }
    c.drawImage(this.glow(kind), p.x - r * 2.6, p.y - r * 2.6, r * 5.2, r * 5.2);
    if (state === WILD && there && !space.refusal({ act: 'send', star: i })) {
      c.globalAlpha = still ? 0.5 : 0.35 + 0.25 * Math.sin(now * 3);
      this.ring(c, p, r + 5, '#fff6e6', 1.3);
      c.globalAlpha = 1;
    }
    if (state === WILD || !this.mini) return;
    // Another copy of the player's own world.
    const ripe = 0.55 + (0.45 * space.age[i]) / RIPE;
    c.drawImage(this.mini, p.x - r * ripe, p.y - r * ripe, 2 * r * ripe, 2 * r * ripe);
    if (!there) return;
    this.ring(c, p, r + 2.5, this.touch[i] ? '#a8ea90' : '#ffb04d', 1.8);
    if (space.checks[i]) {
      this.ring(c, p, r + 6, '#ffffff', 1.8);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(p.x - r * 0.5, p.y);
      c.lineTo(p.x - r * 0.1, p.y + r * 0.45);
      c.lineTo(p.x + r * 0.6, p.y - r * 0.5);
      c.stroke();
    }
  }

  /** Everything that moves or counts down. */
  private marks(
    c: Ctx,
    space: Space,
    spot: (i: number) => Spot,
    k: number,
    now: number,
    still: boolean,
    picked: number | null,
    linking: number | null,
  ): void {
    const scale = this.scale(k);
    const touch = space.touch();
    const number = (p: Spot, text: string, colour: string): void => {
      c.fillStyle = colour;
      c.beginPath();
      c.arc(p.x, p.y, 8.5, 0, 7);
      c.fill();
      c.fillStyle = '#ffffff';
      c.font = '800 11.5px ui-rounded, system-ui, sans-serif';
      c.textAlign = 'center';
      c.fillText(text, p.x, p.y + 4);
    };
    for (let i = 0; i < STARS.length; i++) {
      const p = spot(i);
      if (space.state[i] === STRAY) {
        const to = space.prey(i, touch);
        if (to !== null) {
          const q = spot(to);
          c.strokeStyle = '#ff5a7f';
          c.lineWidth = 2;
          c.setLineDash([4, 4]);
          c.lineDashOffset = still ? 0 : -now * 14;
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.lineTo(q.x, q.y);
          c.stroke();
          c.setLineDash([]);
        }
        number(p, String(ATTACKS - space.wrath[i]), '#8c1f49');
      } else if (space.state[i] === FARM && space.doubt[i] > 0 && !touch[i]) {
        const left = space.turns - space.doubt[i];
        if (left <= TURNS / 2) number({ x: p.x + 9 * scale, y: p.y - 9 * scale }, String(left), '#b8650f');
      }
    }
    for (const f of space.flights) {
      const [p, q] = [spot(f.from), spot(f.to)];
      const at = 1 - f.left / f.years + (still ? 0 : ((now * 0.4) % 1) * 0.12);
      c.strokeStyle = '#fff6e650';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(q.x, q.y);
      c.stroke();
      const far = Math.max(1, apart(f.from, f.to) * k);
      const [dx, dy] = [(q.x - p.x) / far, (q.y - p.y) / far];
      const [x, y] = [p.x + (q.x - p.x) * at, p.y + (q.y - p.y) * at];
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(x + dx * 7, y + dy * 7);
      c.lineTo(x - dx * 4 - dy * 4, y - dy * 4 + dx * 4);
      c.lineTo(x - dx * 4 + dy * 4, y - dy * 4 - dx * 4);
      c.fill();
    }
    const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(now * 4);
    const call = (stars: readonly number[], colour: string): void => {
      c.globalAlpha = 0.45 + 0.5 * pulse;
      for (const i of stars) this.ring(c, spot(i), SIZE[STARS[i].kind] * scale + 9, colour, 2.6);
      c.globalAlpha = 1;
    };
    if (linking !== null) {
      // Those that would bring signal to more farms, if there are any.
      const ends = STARS.map((_, i) => i).filter((i) => !space.refusal({ act: 'gate', from: linking, to: i }));
      const had = touch.filter(Boolean).length;
      const good = ends.filter((i) => space.touch(-1, [linking, i]).filter(Boolean).length > had);
      call(good.length > 0 ? good : ends, '#d9c2ff');
    } else if (picked !== null) {
      const relays = space.relaysFor(picked);
      const way = space.wayTo(picked);
      call(relays.length > 0 || !way ? relays : [way.star], '#ffffff');
    }
    if (picked !== null) {
      const from = space.state[picked] === FARM ? null : space.from(picked);
      const p = spot(picked);
      if (from !== null && !space.going(picked)) {
        const q = spot(from);
        c.strokeStyle = '#ffc94d';
        c.lineWidth = 2;
        c.setLineDash([3, 5]);
        c.beginPath();
        c.moveTo(q.x, q.y);
        c.lineTo(p.x, p.y);
        c.stroke();
        c.setLineDash([]);
      }
      this.ring(c, p, SIZE[STARS[picked].kind] * scale + 10, '#ffc94d', 3);
    }
  }

  /** The very last field, over everything. `wheat` draws one plant in a square, from seedling at 0 to gold at 1. */
  drawLast(
    c: Ctx,
    f: LastField,
    now: number,
    still: boolean,
    wheat: (x: number, y: number, size: number, ripe: number) => void,
  ): void {
    const { size, across, down } = f;
    const reach = Math.max(across, down);
    const [sx, sy] = [f.seed % across, Math.floor(f.seed / across)];
    for (let j = 0; j < down; j++)
      for (let i = 0; i < across; i++) {
        const at = j * across + i;
        if (!f.tilled[at]) continue;
        const [dx, dy] = [i - sx, j - sy];
        const d = Math.sqrt(dx * dx + dy * dy);
        const [x, y] = [i * size, j * size];
        if (f.picking >= 0) {
          // From the far corners in, so that the first square planted is the last.
          const gone = f.picking * (reach / 3.4) > reach * 1.25 - d;
          if (gone && !(f.leave && at === f.seed)) {
            c.fillStyle = '#05080f';
            c.fillRect(x, y, size + 0.5, size + 0.5);
            continue;
          }
        }
        c.globalAlpha = 0.94;
        c.fillStyle = (i + j) % 2 ? '#8a5638' : '#93603f';
        c.fillRect(x, y, size + 0.5, size + 0.5);
        c.globalAlpha = 0.5;
        c.fillStyle = '#6b3f28';
        for (let n = 0; n < 3; n++) c.fillRect(x + size * 0.1, y + size * (0.2 + n * 0.28), size * 0.8, size * 0.07);
        c.globalAlpha = 1;
        if (f.seed < 0) continue;
        const age = f.grown - d * (7 / reach);
        if (age <= 0) continue;
        const sway = still ? 0 : Math.sin(now * 1.6 + i * 0.7 + j * 0.4) * size * 0.03;
        wheat(x + sway, y, size, Math.min(1, age / 5));
      }
    c.globalAlpha = 1;
  }
}
