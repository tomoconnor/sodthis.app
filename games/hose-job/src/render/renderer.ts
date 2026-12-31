import { aimVelocity, BALL_RADIUS, FULL, SUB, type Sim } from '../sim';
import { drawBrick, drawPickup } from './bricks';
import { drawBurning, LOOKS, type Look } from './burning';
import { Particles } from './particles';

const FLASH_MS = 130;
const MAX_DPR = 2.5;

/** Draws the sim. Reads it, never changes it. */
export class Renderer {
  private readonly g: CanvasRenderingContext2D;
  /** Bricks are redrawn only when their number changes. */
  private readonly bricks = document.createElement('canvas');
  private shown: number[] = [];
  private readonly flashAt: Float64Array;
  /** Device pixels per brick, and the board's top left corner. */
  private scale = 1;
  private left = 0;
  private top = 0;
  private dpr = 1;
  private readonly particles = new Particles();
  private readonly look: Look;
  private lastDraw = 0;
  private lastUsed = 0;
  /** No flashing, shards or steam, and flames that stand still. */
  calm = false;
  /** How much water was falling, and being used by the fire, in the last frame: 0 to 1. For the sound. */
  rush = 0;
  hiss = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly sim: Sim,
  ) {
    this.g = canvas.getContext('2d')!;
    this.flashAt = new Float64Array(sim.level.bricks.length).fill(-Infinity);
    this.look = LOOKS[sim.level.fire.look] ?? LOOKS.hatchback;
  }

  flash(brick: number): void {
    this.flashAt[brick] = performance.now();
  }

  shatter(brick: number): void {
    if (this.calm) return;
    const { x, y, w, h, kind } = this.sim.level.bricks[brick];
    const colors =
      kind === 'door'
        ? ['#c23a3a', '#8f2430', '#ffd3a8']
        : kind === 'bomb'
          ? ['#ffb52e', '#e2562a', '#23262f']
          : ['#626b85', '#7b85a2'];
    this.particles.shatter(x, y, w, h, colors);
  }

  /** Forgets effects in progress, after an undo or restart. */
  settle(): void {
    this.particles.clear();
    this.flashAt.fill(-Infinity);
    this.lastUsed = this.sim.water.used;
  }

  resize(): void {
    const { cols, rows } = this.sim.level;
    const box = this.canvas.parentElement!.getBoundingClientRect();
    this.dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(box.width * this.dpr));
    const h = Math.max(1, Math.round(box.height * this.dpr));
    this.canvas.width = w;
    this.canvas.height = h;
    // Whole pixels per water cell, so that cells meet without gaps.
    this.scale = Math.max(SUB, Math.floor(Math.min(w / cols, h / rows) / SUB) * SUB);
    this.left = Math.floor((w - this.scale * cols) / 2);
    this.top = Math.floor((h - this.scale * rows) / 2);
    this.bricks.width = this.scale * cols;
    this.bricks.height = this.scale * rows;
    this.shown = [];
  }

  /** Client coordinates to board coordinates. */
  toBoard(clientX: number, clientY: number): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - box.left) * this.dpr - this.left) / this.scale,
      y: ((clientY - box.top) * this.dpr - this.top) / this.scale,
    };
  }

  /** `between` is how far the display is from the last tick towards the next, 0 to 1. */
  draw(now: number, between: number, aim: number | null): void {
    const { g, sim, scale } = this;
    const { cols, rows } = sim.level;
    const dt = Math.min(0.1, Math.max(0, now - this.lastDraw) / 1000);
    this.lastDraw = now;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#141a2c';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    g.translate(this.left, this.top);
    g.save();
    g.beginPath();
    g.rect(0, 0, cols * scale, this.canvas.height);
    g.clip();
    this.background();
    this.burning(now);
    this.water();
    // Again, faintly: whatever is burning shows through the water in front of it.
    g.globalAlpha = 0.4;
    this.burning(now);
    g.globalAlpha = 1;
    this.pickups(now);
    this.updateBricks();
    g.drawImage(this.bricks, 0, 0);
    this.flashes(now);
    g.scale(scale, scale);
    this.steam();
    this.particles.draw(g, dt);
    if (aim !== null) this.aimLine(aim);
    this.balls(between);
    this.launcher(aim ?? sim.aim);
    g.restore();
    g.fillStyle = '#46507a';
    for (const x of [-2, cols * scale]) g.fillRect(x, 0, 2, rows * scale);
    g.fillRect(-2, -2, cols * scale + 4, 2);
  }

  private background(): void {
    const { g, scale } = this;
    const { cols, rows } = this.sim.level;
    g.fillStyle = '#1b2238';
    g.fillRect(0, 0, cols * scale, this.canvas.height);
    g.fillStyle = '#232c48';
    const dot = Math.max(1, Math.round(scale / 16));
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) g.fillRect((x + 0.5) * scale - dot / 2, (y + 0.5) * scale - dot / 2, dot, dot);
    }
  }

  private burning(now: number): void {
    const { g, scale, sim, look } = this;
    const { x, y, w, h, need } = sim.level.fire;
    const heat = 1 - sim.water.used / need;
    const unit = Math.min((w * scale * 0.96) / look.w, (h * scale * 0.86) / look.h);
    g.save();
    g.translate((x + w / 2) * scale - (look.w / 2) * unit, (y + h) * scale - look.h * unit);
    g.scale(unit, unit);
    drawBurning(g, look, heat, this.calm ? null : now);
    g.restore();
  }

  private steam(): void {
    const { used } = this.sim.water;
    const { x, y, w, h } = this.sim.level.fire;
    const gained = Math.max(0, used - this.lastUsed) / FULL;
    this.lastUsed = used;
    this.hiss = Math.min(1, gained / 3);
    if (this.calm) return;
    for (let n = Math.min(2, gained / 2); n > Math.random(); n--) {
      this.particles.steam(x + Math.random() * w, y + h * (0.2 + 0.5 * Math.random()));
    }
  }

  private pickups(now: number): void {
    const { g, sim, scale } = this;
    sim.level.pickups.forEach((p, i) => {
      if (sim.pickups[i] === 2) return;
      const active = sim.pickups[i] === 1;
      const size = active && !this.calm ? scale * (1.05 + 0.06 * Math.sin(now / 90)) : scale;
      g.save();
      g.translate(p.x * scale, p.y * scale);
      drawPickup(g, p.kind, active, size);
      g.restore();
    });
  }

  private water(): void {
    const { g, sim } = this;
    const { vol, falling, w, h } = sim.water;
    const px = this.scale / SUB;
    const line = Math.max(1, Math.round(px * 0.5));
    const surfaces: number[] = [];
    const mist: number[] = [];
    const spray: number[] = [];
    let fallingCells = 0;
    g.fillStyle = '#35b6c9';
    for (let x = 0; x < w; x++) {
      let bottom = -1;
      let top = 0;
      const flush = (still: boolean) => {
        if (bottom < 0) return;
        g.fillRect(x * px, top, px, bottom - top);
        if (still) surfaces.push(x * px, top);
        bottom = -1;
      };
      for (let y = h - 1; y >= 0; y--) {
        const i = y * w + x;
        if (vol[i] === 0) {
          flush(y < h - 1 && !falling[i + w]);
          continue;
        }
        // Falling water fills its cell, fainter where it is thin; still water stands on the floor of it.
        if (falling[i]) fallingCells++;
        if (falling[i] && vol[i] < FULL * 0.6) {
          flush(false);
          (vol[i] < FULL * 0.2 ? mist : spray).push(x * px, y * px);
          continue;
        }
        if (bottom < 0) bottom = (y + 1) * px;
        const covered = y > 0 && vol[i - w] > 0;
        const height = falling[i] || covered ? px : Math.max(1, Math.round((vol[i] / FULL) * px));
        top = (y + 1) * px - height;
        if (height < px) flush(!falling[i]);
      }
      flush(false);
    }
    this.rush = Math.min(1, fallingCells / 260);
    for (const [cells, alpha] of [
      [mist, 0.3],
      [spray, 0.65],
    ] as const) {
      g.globalAlpha = alpha;
      for (let i = 0; i < cells.length; i += 2) g.fillRect(cells[i], cells[i + 1], px, px);
    }
    g.globalAlpha = 1;
    g.fillStyle = '#b8f0ee';
    for (let i = 0; i < surfaces.length; i += 2) g.fillRect(surfaces[i], surfaces[i + 1], px, line);
  }

  private updateBricks(): void {
    const { sim, scale: s } = this;
    const b = this.bricks.getContext('2d')!;
    sim.level.bricks.forEach((brick, i) => {
      if (this.shown[i] === sim.hp[i]) return;
      this.shown[i] = sim.hp[i];
      b.clearRect(brick.x * s, brick.y * s, brick.w * s, brick.h * s);
      if (sim.stands(i)) drawBrick(b, brick, sim.hp[i], s);
    });
  }

  private flashes(now: number): void {
    const { g, sim, scale } = this;
    if (this.calm) return;
    sim.level.bricks.forEach((b, i) => {
      const left = 1 - (now - this.flashAt[i]) / FLASH_MS;
      if (left <= 0 || !sim.stands(i)) return;
      g.fillStyle = `rgba(255, 246, 214, ${Math.min(1, left) * 0.35})`;
      g.fillRect(b.x * scale, b.y * scale, b.w * scale, b.h * scale);
    });
  }

  private aimLine(aim: number): void {
    const { g } = this;
    const path = this.sim.preview(aim);
    g.strokeStyle = '#fff4cf';
    g.lineWidth = 0.09;
    g.lineCap = 'round';
    g.setLineDash([0.01, 0.34]);
    g.beginPath();
    for (const p of path) g.lineTo(p.x, p.y);
    g.stroke();
    g.setLineDash([]);
    if (path.length > 2) {
      g.lineWidth = 0.06;
      g.beginPath();
      g.arc(path[1].x, path[1].y, BALL_RADIUS, 0, Math.PI * 2);
      g.stroke();
    }
  }

  private balls(between: number): void {
    const { g, sim } = this;
    const strong = sim.effect('double');
    g.fillStyle = sim.effect('pierce') ? '#8ff0c8' : strong ? '#ffc04d' : '#fff4cf';
    g.beginPath();
    for (const b of sim.balls) {
      const x = b.px + (b.x - b.px) * between;
      const y = b.py + (b.y - b.py) * between;
      g.moveTo(x + BALL_RADIUS, y);
      g.arc(x, y, BALL_RADIUS, 0, Math.PI * 2);
    }
    g.fill();
    if (!strong) return;
    // A dark core, so doubled balls differ in more than colour.
    g.fillStyle = '#7a3b00';
    g.beginPath();
    for (const b of sim.balls) {
      const x = b.px + (b.x - b.px) * between;
      const y = b.py + (b.y - b.py) * between;
      g.moveTo(x + 0.08, y);
      g.arc(x, y, 0.08, 0, Math.PI * 2);
    }
    g.fill();
  }

  /** A brass nozzle on a coupling. */
  private launcher(aim: number): void {
    const { g, sim } = this;
    const { x, y } = sim.level.launcher;
    const { vx, vy } = aimVelocity(aim);
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(vx, -vy));
    g.fillStyle = '#d9a441';
    g.beginPath();
    g.moveTo(-0.3, 0.2);
    g.lineTo(-0.19, -0.62);
    g.lineTo(0.19, -0.62);
    g.lineTo(0.3, 0.2);
    g.fill();
    g.fillStyle = '#f3cf7a';
    g.fillRect(-0.25, -0.78, 0.5, 0.2);
    g.restore();
    g.fillStyle = '#8f3140';
    g.beginPath();
    g.arc(x, y + 0.18, 0.4, 0, Math.PI * 2);
    g.fill();
  }
}
