/** Shots in flight. A fixed pool, so that firing never allocates. */
export class Shots {
  static readonly MOST = 640;
  readonly x = new Float64Array(Shots.MOST);
  readonly y = new Float64Array(Shots.MOST);
  readonly vx = new Float64Array(Shots.MOST);
  readonly vy = new Float64Array(Shots.MOST);
  /** Ticks left. The live ones are the first `count`. */
  readonly life = new Int32Array(Shots.MOST);
  readonly damage = new Float64Array(Shots.MOST);
  /** The spot it came from. */
  readonly from = new Int32Array(Shots.MOST);
  count = 0;

  /** Returns false when the pool is full. */
  fire(x: number, y: number, vx: number, vy: number, life: number, damage: number, from: number): boolean {
    if (this.count === Shots.MOST) return false;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = life;
    this.damage[i] = damage;
    this.from[i] = from;
    return true;
  }

  /** The last one takes its place, so go through them backwards. */
  remove(i: number): void {
    const last = --this.count;
    for (const a of [this.x, this.y, this.vx, this.vy, this.life, this.damage, this.from]) a[i] = a[last];
  }
}
