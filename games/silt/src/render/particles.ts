import { css, shade, SHADES } from './palette';

const MAX = 700;
const GRAVITY = 34;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Disappears on falling past this height. */
  floor: number;
  life: number;
  gravity: number;
  style: string;
}

/** Decorative grains, in board cells. They read nothing from the sim and never write to it. */
export class Particles {
  private list: Particle[] = [];

  get active(): boolean {
    return this.list.length > 0;
  }

  clear(): void {
    this.list = [];
  }

  private add(
    x: number,
    y: number,
    vx: number,
    vy: number,
    floor: number,
    color: number,
    life = 0.8,
    gravity = GRAVITY,
  ): void {
    if (this.list.length >= MAX) return;
    const style = css(color, shade(Math.floor(Math.random() * SHADES)) * 1.05);
    this.list.push({ x, y, vx, vy, floor, life, gravity, style });
  }

  pour(x: number, y: number, floor: number, color: number): void {
    // Grains leave a whole row at a time; scatter them so the stream looks continuous.
    this.add(x, y + Math.random() * 0.12, (Math.random() - 0.5) * 0.9, 1.5 + Math.random() * 2, floor, color);
  }

  /** A swept grain, flying straight to its block. */
  fly(x: number, y: number, toX: number, toY: number, color: number): void {
    const seconds = 0.3;
    this.add(x, y, (toX - x) / seconds, (toY - y) / seconds, Infinity, color, seconds, 0);
  }

  burst(x: number, y: number, w: number, h: number, color: number): void {
    for (let i = 0; i < 26 + w * h * 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 5;
      this.add(
        x + Math.random() * w,
        y + Math.random() * h,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 3,
        Infinity,
        color,
      );
    }
  }

  update(dt: number): void {
    for (const p of this.list) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.list = this.list.filter((p) => p.life > 0 && p.y < p.floor);
  }

  draw(ctx: CanvasRenderingContext2D, cell: number, size: number): void {
    for (const p of this.list) {
      ctx.fillStyle = p.style;
      ctx.globalAlpha = Math.min(1, p.life * 4);
      ctx.fillRect(p.x * cell - size / 2, p.y * cell - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }
}
