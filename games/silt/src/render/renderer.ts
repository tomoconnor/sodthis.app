import { COLORS, GRAINS_PER_CELL as G, UNITS_PER_CELL as U, type Sim, type SimListener } from '../sim';
import { GrainImage } from './grains';
import { BOARD, css } from './palette';
import { Particles } from './particles';
import { SYMBOL_SIZE, symbolAt } from './symbols';

const POP_SECONDS = 0.34;
/** How quickly a drawn block catches up with its true position, in seconds. */
const FOLLOW_HELD = 0.012;
const FOLLOW_SNAP = 0.035;
/** Block wall thickness and board frame, in cells. */
const RIM = 0.09;
const FRAME = 0.16;
/** Cells of ready-made sand texture used to fill blocks. */
const TEXTURE = 8;

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

interface Pop {
  block: number;
  x: number;
  y: number;
  age: number;
}

/** Draws a sim. Only ever reads from it. */
export class Renderer {
  readonly particles = new Particles();
  private readonly ctx: CanvasRenderingContext2D;
  private readonly backdrop = document.createElement('canvas');
  private readonly trays: GrainImage[];
  private readonly textures: GrainImage[];
  private symbols = false;
  private drawnTick = -1;
  private pops: Pop[] = [];
  /** Where each block is currently drawn, in cells. */
  private readonly drawnX: Float64Array;
  private readonly drawnY: Float64Array;
  private gliding = false;
  /** Device pixels per CSS pixel, per cell, and to the board's corner. */
  private dpr = 1;
  private cell = 1;
  private left = 0;
  private top = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly sim: Sim,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.trays = sim.level.trays.map((t) => new GrainImage(t.w * G, t.h * G));
    this.textures = COLORS.map(() => new GrainImage(TEXTURE * G, TEXTURE * G));
    this.setSymbols(false);
    this.drawnX = Float64Array.from(sim.blockX);
    this.drawnY = Float64Array.from(sim.blockY);
  }

  /** Marks each colour with its own symbol, on sand and blocks alike. */
  setSymbols(on: boolean): void {
    this.symbols = on;
    this.drawnTick = -1;
    this.textures.forEach((t, i) => t.update(new Uint8Array(TEXTURE * G * TEXTURE * G).fill(i + 1), on));
  }

  readonly listener: SimListener = {
    onDrain: (b, t, grainX, color) => {
      const tray = this.sim.level.trays[t];
      const { h, capacity } = this.sim.level.blocks[b];
      const x0 = this.sim.blockX[b] + RIM * 1.5;
      const x1 = this.sim.blockX[b] + this.sim.level.blocks[b].w - RIM * 1.5;
      const y = tray.y + tray.h;
      const surface = y + (h - RIM) * (1 - this.sim.fill[b] / capacity);
      this.particles.pour(Math.min(x1, Math.max(x0, tray.x + (grainX + 0.5) / G)), y, surface, color);
    },
    onSweep: (b, t, index, color) => {
      const tray = this.sim.level.trays[t];
      const { w, h } = this.sim.level.blocks[b];
      const width = tray.w * G;
      this.particles.fly(
        tray.x + ((index % width) + 0.5) / G,
        tray.y + (Math.floor(index / width) + 0.5) / G,
        this.sim.blockX[b] + w / 2,
        this.sim.blockY[b] + h / 2,
        color,
      );
    },
    onPop: (b) => {
      const { w, h, color } = this.sim.level.blocks[b];
      const x = this.sim.blockX[b];
      const y = this.sim.blockY[b];
      this.pops.push({ block: b, x, y, age: 0 });
      if (!REDUCED_MOTION.matches) this.particles.burst(x, y, w, h, color);
    },
  };

  /** True while something cosmetic is still moving. */
  get animating(): boolean {
    return this.particles.active || this.pops.length > 0 || this.gliding;
  }

  /** Call after undo or restart. Blocks glide to their new places. */
  refresh(): void {
    this.particles.clear();
    this.pops = [];
    this.drawnTick = -1;
  }

  resize(cssWidth: number, cssHeight: number): void {
    const { cols, rows } = this.sim.level;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(cssWidth * this.dpr);
    this.canvas.height = Math.round(cssHeight * this.dpr);
    const fit = Math.min(this.canvas.width / (cols + FRAME * 2.5), this.canvas.height / (rows + FRAME * 2.5));
    const limit = Math.min(fit, 84 * this.dpr);
    // Whole pixels per grain look cleanest; give up a little size for it, but not a lot.
    const whole = Math.floor(limit / G) * G;
    this.cell = whole >= limit * 0.9 ? whole : Math.max(1, Math.floor(limit));
    this.left = Math.round((this.canvas.width - cols * this.cell) / 2);
    this.top = Math.round((this.canvas.height - rows * this.cell) / 2);
    this.drawBackdrop();
  }

  /** Converts a page position to board cells. */
  toBoard(clientX: number, clientY: number): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - box.left) * this.dpr - this.left) / this.cell,
      y: ((clientY - box.top) * this.dpr - this.top) / this.cell,
    };
  }

  private drawBackdrop(): void {
    const { cols, rows, walls, trays } = this.sim.level;
    const c = this.cell;
    this.backdrop.width = this.canvas.width;
    this.backdrop.height = this.canvas.height;
    const ctx = this.backdrop.getContext('2d')!;
    ctx.translate(this.left, this.top);

    const f = FRAME * c;
    ctx.fillStyle = BOARD.frameEdge;
    ctx.beginPath();
    ctx.roundRect(-f, -f + c * 0.06, cols * c + f * 2, rows * c + f * 2, c * 0.2);
    ctx.fill();
    ctx.fillStyle = BOARD.frame;
    ctx.beginPath();
    ctx.roundRect(-f, -f, cols * c + f * 2, rows * c + f * 2, c * 0.2);
    ctx.fill();

    // Walls are simply where the frame shows through.
    const inTray = (x: number, y: number): boolean =>
      trays.some((t) => x >= t.x && x < t.x + t.w && y >= t.y && y < t.y + t.h);
    const open = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < cols && y < rows && !walls[y * cols + x] && !inTray(x, y);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!open(x, y)) continue;
        ctx.fillStyle = BOARD.floor;
        ctx.fillRect(x * c, y * c, c, c);
        ctx.fillStyle = BOARD.floorMark;
        const dot = c * 0.07;
        ctx.fillRect((x + 0.5) * c - dot / 2, (y + 0.5) * c - dot / 2, dot, dot);
      }
    }
    for (const t of trays) {
      ctx.fillStyle = BOARD.tray;
      ctx.fillRect(t.x * c, t.y * c, t.w * c, t.h * c);
    }
  }

  draw(dt: number): void {
    const { sim, ctx, cell: c } = this;
    this.particles.update(dt);
    for (const p of this.pops) p.age += dt;
    this.pops = this.pops.filter((p) => p.age < POP_SECONDS);
    this.follow(dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.backdrop, 0, 0);
    ctx.setTransform(1, 0, 0, 1, this.left, this.top);
    ctx.imageSmoothingEnabled = false;

    sim.level.trays.forEach((t, i) => {
      if (this.drawnTick !== sim.tick) this.trays[i].update(sim.sand[i], this.symbols);
      ctx.drawImage(this.trays[i].canvas, t.x * c, t.y * c, t.w * c, t.h * c);
    });
    this.drawnTick = sim.tick;
    this.drawTrayWalls();

    for (let b = 0; b < sim.alive.length; b++) {
      if (sim.alive[b] && b !== sim.held) this.drawBlock(b, this.drawnX[b], this.drawnY[b]);
    }
    this.drawTrayFloors();
    this.particles.draw(ctx, c, Math.max(2, (c / G) * 1.2));
    if (sim.held !== -1) this.drawHeld(sim.held);

    for (const p of this.pops) this.drawPop(p);
  }

  /** The full block swells, flashes and fades while a ring spreads out from it. */
  private drawPop(p: Pop): void {
    const { ctx, cell: c } = this;
    const { w, h, color } = this.sim.level.blocks[p.block];
    const k = p.age / POP_SECONDS;
    const ease = 1 - (1 - k) ** 3;
    const grow = REDUCED_MOTION.matches ? 1 : 1 + 0.22 * ease;
    ctx.save();
    ctx.translate((p.x + w / 2) * c, (p.y + h / 2) * c);
    ctx.save();
    ctx.scale(grow, grow);
    ctx.globalAlpha = 1 - k * k;
    this.drawBlock(p.block, -w / 2, -h / 2);
    ctx.globalAlpha = 0.75 * (1 - k) ** 2;
    ctx.fillStyle = '#fff8ea';
    ctx.beginPath();
    ctx.roundRect((-w / 2) * c, (-h / 2) * c, w * c, h * c, c * 0.13);
    ctx.fill();
    ctx.restore();
    if (!REDUCED_MOTION.matches) {
      const out = 0.55 * ease;
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = css(color, 1.25);
      ctx.lineWidth = c * 0.1 * (1 - k) + 1;
      ctx.beginPath();
      ctx.roundRect((-w / 2 - out) * c, (-h / 2 - out) * c, (w + out * 2) * c, (h + out * 2) * c, c * (0.13 + out));
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Eases drawn positions, which hides the small jumps from snapping and lining up. */
  private follow(dt: number): void {
    this.gliding = false;
    for (let b = 0; b < this.drawnX.length; b++) {
      const held = b === this.sim.held;
      const x = held ? this.sim.heldX / U : this.sim.blockX[b];
      const y = held ? this.sim.heldY / U : this.sim.blockY[b];
      const k = 1 - Math.exp(-dt / (held ? FOLLOW_HELD : FOLLOW_SNAP));
      this.drawnX[b] += (x - this.drawnX[b]) * k;
      this.drawnY[b] += (y - this.drawnY[b]) * k;
      if (Math.abs(x - this.drawnX[b]) + Math.abs(y - this.drawnY[b]) < 0.004) {
        this.drawnX[b] = x;
        this.drawnY[b] = y;
      } else {
        this.gliding = true;
      }
    }
  }

  private drawHeld(b: number): void {
    const { ctx, cell: c } = this;
    const { w, h } = this.sim.level.blocks[b];
    const x = this.drawnX[b] * c;
    const y = this.drawnY[b] * c;
    ctx.fillStyle = 'rgb(0 0 0 / 0.28)';
    ctx.beginPath();
    ctx.roundRect(x + c * 0.03, y + c * 0.08, w * c, h * c, c * 0.14);
    ctx.fill();
    this.drawBlock(b, this.drawnX[b], this.drawnY[b]);
    ctx.strokeStyle = '#fff8ea';
    ctx.lineWidth = Math.max(2, c * 0.035);
    ctx.beginPath();
    ctx.roundRect(x + c * 0.02, y + c * 0.02, (w - 0.04) * c, (h - 0.04) * c, c * 0.12);
    ctx.stroke();
  }

  /** An open-topped cup: base colour walls and floor, dark inside, sand from the bottom up. */
  private drawBlock(b: number, cx: number, cy: number): void {
    const { ctx, cell: c } = this;
    const { w, h, color, capacity } = this.sim.level.blocks[b];
    const gap = c * 0.025;
    const x = cx * c + gap;
    const y = cy * c + gap;
    const width = w * c - gap * 2;
    const height = h * c - gap * 2;
    const rim = RIM * c;
    const corner = c * 0.13;

    ctx.fillStyle = css(color, 0.92);
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, [c * 0.04, c * 0.04, corner, corner]);
    ctx.fill();
    const ix = x + rim;
    const iw = width - rim * 2;
    const ih = height - rim;
    ctx.fillStyle = css(color, 0.36);
    ctx.fillRect(ix, y, iw, ih);

    const fraction = this.sim.fill[b] / capacity;
    if (fraction > 0) {
      const sh = Math.max(1, ih * fraction);
      const scale = G / c;
      ctx.drawImage(
        this.textures[color - 1].canvas,
        0,
        0,
        Math.min(TEXTURE * G, iw * scale),
        Math.min(TEXTURE * G, sh * scale),
        ix,
        y + ih - sh,
        iw,
        sh,
      );
    }

    // Rounded down, so only a truly full block could ever read 100%.
    const middle = x + width / 2;
    const textY = this.symbols ? y + ih / 2 + c * 0.2 : y + ih / 2;
    if (this.symbols) this.drawSymbol(color, middle, y + ih / 2 - c * 0.17);
    const label = `${Math.floor(fraction * 100)}%`;
    ctx.font = `700 ${Math.round(c * 0.27)}px ui-rounded, 'SF Pro Rounded', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = c * 0.09;
    ctx.strokeStyle = css(color, 0.25);
    ctx.strokeText(label, middle, textY);
    ctx.fillStyle = '#fffaf0';
    ctx.fillText(label, middle, textY);
  }

  private drawSymbol(color: number, middleX: number, middleY: number): void {
    const { ctx } = this;
    const dot = Math.max(1, Math.round((this.cell * 0.3) / SYMBOL_SIZE));
    const half = (SYMBOL_SIZE * dot) / 2;
    // Whole device pixels, or hairlines show between the dots.
    const cx = Math.round(middleX - half) + half;
    const cy = Math.round(middleY - half) + half;
    ctx.fillStyle = css(color, 0.25);
    ctx.beginPath();
    ctx.roundRect(cx - half - dot, cy - half - dot, half * 2 + dot * 2, half * 2 + dot * 2, dot * 1.5);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    for (let y = 0; y < SYMBOL_SIZE; y++) {
      for (let x = 0; x < SYMBOL_SIZE; x++) {
        if (symbolAt(color, x, y)) ctx.fillRect(cx - half + x * dot, cy - half + y * dot, dot, dot);
      }
    }
  }

  /** Thin sides and lids, so that neighbouring trays read as separate. */
  private drawTrayWalls(): void {
    const { ctx, cell: c } = this;
    const thick = Math.max(2, c * 0.06);
    ctx.fillStyle = BOARD.frame;
    for (const t of this.sim.level.trays) {
      const x = t.x * c;
      const y = t.y * c;
      ctx.fillRect(x - thick / 2, y - thick / 2, thick, t.h * c + thick);
      ctx.fillRect(x + t.w * c - thick / 2, y - thick / 2, thick, t.h * c + thick);
      ctx.fillRect(x - thick / 2, y - thick / 2, t.w * c + thick, thick);
    }
  }

  /**
   * The solid floor of each tray. Above a matching block it is open, apart from
   * under grains of other colours, which shows exactly what is in the way.
   */
  private drawTrayFloors(): void {
    const { sim, ctx, cell: c } = this;
    const thick = Math.max(2, c * 0.06);
    ctx.fillStyle = BOARD.trayFloor;
    sim.level.trays.forEach((t, i) => {
      const sand = sim.sand[i];
      const width = t.w * G;
      const row = sand.length - width;
      const y = (t.y + t.h) * c;
      let from = -1;
      for (let x = 0; x <= width; x++) {
        let closed = false;
        if (x < width) {
          const b = sim.blockAt(t.x + Math.floor(x / G), t.y + t.h);
          const grain = sand[row + x];
          closed = b === -1 || (grain !== 0 && grain !== sim.level.blocks[b].color);
        }
        if (closed && from === -1) from = x;
        if (!closed && from !== -1) {
          ctx.fillRect(t.x * c + (from * c) / G, y, ((x - from) * c) / G, thick);
          from = -1;
        }
      }
    });
  }
}
