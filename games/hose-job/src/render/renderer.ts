import { aimVelocity, BALL_RADIUS, FULL, SUB, type Sim } from '../sim';
import { drawHatchback } from './hatchback';

const FLASH_MS = 130;
const FONT = '800 1px system-ui, -apple-system, "Segoe UI", sans-serif';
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

  constructor(private readonly canvas: HTMLCanvasElement, private readonly sim: Sim) {
    this.g = canvas.getContext('2d')!;
    this.flashAt = new Float64Array(sim.level.bricks.length).fill(-Infinity);
  }

  flash(brick: number): void {
    this.flashAt[brick] = performance.now();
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
    this.updateBricks();
    g.drawImage(this.bricks, 0, 0);
    this.flashes(now);
    g.scale(scale, scale);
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
    const { g, scale, sim } = this;
    const { x, y, w, h, need } = sim.level.fire;
    const heat = 1 - sim.water.used / need;
    const unit = Math.min((w * scale) / 104, (h * scale) / 70);
    g.save();
    g.translate((x + w / 2) * scale - 50 * unit, (y + h) * scale - 50 * unit);
    g.scale(unit, unit);
    if (heat > 0) this.flames(now, heat, [[18, 20, 1], [62, 26, 1.1]], ['#d8472b', '#f2802b']);
    drawHatchback(g);
    if (heat > 0) this.flames(now + 700, heat, [[33, 40, 1.05], [50, 34, 0.8], [80, 32, 0.9]], ['#ee6a26', '#ffb52e', '#fff0a6']);
    g.restore();
  }

  private flames(now: number, heat: number, at: readonly (readonly [number, number, number])[], colors: readonly string[]): void {
    const { g } = this;
    const size = 0.35 + 0.65 * heat;
    at.forEach(([x, base, big], i) => {
      colors.forEach((color, k) => {
        const s = big * size * (1 - k * 0.3);
        const sway = Math.sin(now / 170 + i * 2.1 + k) * 3 * s;
        const tall = (34 + 5 * Math.sin(now / 120 + i * 1.7)) * s;
        const wide = 11 * s;
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(x - wide, base - 4 * s);
        g.quadraticCurveTo(x - wide * 0.9, base - tall * 0.5, x + sway, base - tall);
        g.quadraticCurveTo(x + wide * 0.4, base - tall * 0.65, x + wide * 0.6 + sway * 0.4, base - tall * 0.6);
        g.quadraticCurveTo(x + wide * 1.2, base - tall * 0.25, x + wide, base - 4 * s);
        g.quadraticCurveTo(x, base + 5 * s, x - wide, base - 4 * s);
        g.fill();
      });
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
    for (const [cells, alpha] of [[mist, 0.3], [spray, 0.65]] as const) {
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
      const x = brick.x * s;
      const y = brick.y * s;
      const w = brick.w * s;
      const h = brick.h * s;
      b.clearRect(x, y, w, h);
      if (!sim.stands(i)) return;
      const gap = Math.max(1, Math.round(s * 0.03));
      const door = brick.kind === 'door';
      b.save();
      b.beginPath();
      b.roundRect(x + gap, y + gap, w - gap * 2, h - gap * 2, s * 0.1);
      b.clip();
      b.fillStyle = door ? '#c23a3a' : '#626b85';
      b.fillRect(x, y, w, h);
      if (door) {
        // Stripes, so doors do not depend on colour alone.
        b.strokeStyle = '#8f2430';
        b.lineWidth = s * 0.2;
        for (let d = -h; d < w; d += s * 0.5) {
          b.beginPath();
          b.moveTo(x + d, y + h);
          b.lineTo(x + d + h, y);
          b.stroke();
        }
        b.strokeStyle = '#ffd3a8';
        b.lineWidth = s * 0.12;
        b.strokeRect(x + gap, y + gap, w - gap * 2, h - gap * 2);
      } else {
        b.fillStyle = '#7b85a2';
        b.fillRect(x, y, w, s * 0.1);
        b.fillStyle = '#4c546c';
        b.fillRect(x, y + h - s * 0.12, w, s * 0.12);
      }
      b.restore();
      b.font = FONT.replace('1px', `${Math.round(s * (door ? 0.62 : 0.4))}px`);
      b.textAlign = 'center';
      b.textBaseline = 'middle';
      b.lineJoin = 'round';
      b.lineWidth = s * 0.12;
      b.strokeStyle = door ? '#5e1420' : '#3a4157';
      b.fillStyle = '#ffffff';
      b.strokeText(String(sim.hp[i]), x + w / 2, y + h / 2 + s * 0.03);
      b.fillText(String(sim.hp[i]), x + w / 2, y + h / 2 + s * 0.03);
    });
  }

  private flashes(now: number): void {
    const { g, sim, scale } = this;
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
    g.fillStyle = '#fff4cf';
    g.beginPath();
    for (const b of sim.balls) {
      const x = b.px + (b.x - b.px) * between;
      const y = b.py + (b.y - b.py) * between;
      g.moveTo(x + BALL_RADIUS, y);
      g.arc(x, y, BALL_RADIUS, 0, Math.PI * 2);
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
