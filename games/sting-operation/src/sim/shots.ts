export const DART = 0;
export const LOB = 1;
export const ROLL = 2;
type How = typeof DART | typeof LOB | typeof ROLL;

/** An ordinary shot, to build others from. */
export const PLAIN: Shell = {
  damage: 1,
  push: 0,
  bounce: 0,
  over: 0,
  from: 0,
  how: DART,
  splash: 0,
  chips: 0,
  loose: false,
  burns: 0,
  back: false,
};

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
  /** Flies straight, drops on a place, or rolls over everything in a line. */
  readonly how: How;
  readonly splash: number;
  readonly chips: number;
  readonly loose: boolean;
  readonly burns: number;
  /** Turns round at the end. */
  readonly back: boolean;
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
  readonly how = new Int32Array(Shots.MOST);
  readonly splash = new Float64Array(Shots.MOST);
  readonly chips = new Int32Array(Shots.MOST);
  readonly loose = new Int32Array(Shots.MOST);
  readonly burns = new Int32Array(Shots.MOST);
  readonly back = new Int32Array(Shots.MOST);
  /** How long it flies for in all. */
  readonly full = new Int32Array(Shots.MOST);
  /** Counts up, so that a roll can tell which wasps it has flattened. */
  readonly serial = new Int32Array(Shots.MOST);
  fired = 0;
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
    this.how,
    this.splash,
    this.chips,
    this.loose,
    this.burns,
    this.back,
    this.full,
    this.serial,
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
    this.how[i] = shell.how;
    this.splash[i] = shell.splash;
    this.chips[i] = shell.chips;
    this.loose[i] = shell.loose ? 1 : 0;
    this.burns[i] = shell.burns;
    this.back[i] = shell.back ? 1 : 0;
    this.full[i] = life;
    this.serial[i] = ++this.fired;
    return true;
  }

  /** The last one takes its place, so go through them backwards. */
  remove(i: number): void {
    const last = --this.count;
    for (const a of this.parts) a[i] = a[last];
  }
}
