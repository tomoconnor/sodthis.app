const MAX = 260;

interface Particle {
  kind: 'shard' | 'steam';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  spin: number;
  age: number;
  life: number;
  color: string;
}

const spread = (n: number): number => (Math.random() - 0.5) * n;

/** Decoration only, in bricks and seconds. The sim never hears about it. */
export class Particles {
  private readonly list: Particle[] = [];

  private add(p: Particle): void {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push(p);
  }

  shatter(x: number, y: number, w: number, h: number, colors: readonly string[]): void {
    const count = Math.min(40, Math.round(12 * w * h));
    for (let i = 0; i < count; i++) {
      this.add({
        kind: 'shard',
        x: x + Math.random() * w,
        y: y + Math.random() * h,
        vx: spread(9),
        vy: spread(8) - 3,
        size: 0.1 + Math.random() * 0.2,
        spin: spread(14),
        age: 0,
        life: 0.5 + Math.random() * 0.5,
        color: colors[i % colors.length],
      });
    }
  }

  steam(x: number, y: number): void {
    this.add({
      kind: 'steam',
      x,
      y,
      vx: spread(0.8),
      vy: -1.6 - Math.random() * 1.6,
      size: 0.18 + Math.random() * 0.25,
      spin: 0,
      age: 0,
      life: 0.8 + Math.random() * 0.8,
      color: '#eef6f7',
    });
  }

  clear(): void {
    this.list.length = 0;
  }

  /** Expects the canvas to be scaled to bricks. */
  draw(g: CanvasRenderingContext2D, dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.list.splice(i, 1);
        continue;
      }
      const left = 1 - p.age / p.life;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.fillStyle = p.color;
      if (p.kind === 'steam') {
        g.globalAlpha = left * 0.45;
        g.beginPath();
        g.arc(p.x, p.y, p.size * (2 - left), 0, Math.PI * 2);
        g.fill();
        continue;
      }
      p.vy += 22 * dt;
      g.globalAlpha = Math.min(1, left * 2);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.spin * p.age);
      g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      g.restore();
    }
    g.globalAlpha = 1;
  }
}
