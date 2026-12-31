/** Everything about a shot that does not change as it flies. */
export interface Shell {
  readonly damage: number;
  readonly push: number;
  /** Extra wasps it can bounce to. */
  readonly bounce: number;
  /** The tallest thing it clears. */
  readonly over: number;
  /** The spot it came from. */
  readonly from: number;
}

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
  readonly push = new Float64Array(Shots.MOST);
  readonly bounce = new Int32Array(Shots.MOST);
  readonly over = new Int32Array(Shots.MOST);
  readonly from = new Int32Array(Shots.MOST);
  /** The last wasp it hit, which it cannot hit again. */
  readonly hit = new Int32Array(Shots.MOST);
  count = 0;

  /** Every array, for removing, hashing and copying. */
  readonly parts: readonly (Float64Array | Int32Array)[] = [
    this.x,
    this.y,
    this.vx,
    this.vy,
    this.life,
    this.damage,
    this.push,
    this.bounce,
    this.over,
    this.from,
    this.hit,
  ];

  /** Returns false when the pool is full. */
  fire(x: number, y: number, vx: number, vy: number, life: number, shell: Shell): boolean {
    if (this.count === Shots.MOST) return false;
    const i = this.count++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = life;
    this.damage[i] = shell.damage;
    this.push[i] = shell.push;
    this.bounce[i] = shell.bounce;
    this.over[i] = shell.over;
    this.from[i] = shell.from;
    this.hit[i] = -1;
    return true;
  }

  /** The last one takes its place, so go through them backwards. */
  remove(i: number): void {
    const last = --this.count;
    for (const a of this.parts) a[i] = a[last];
  }
}
