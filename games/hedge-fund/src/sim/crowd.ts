/** Launched blue soldiers keep to their lane; once past the lanes they hunt. */
export const LAUNCHED = 0;
export const HUNTING = 1;

/**
 * One side's agents: a fixed pool of typed arrays, dense in [0, count).
 * An agent with strength 0 is dead and disappears at the next compact().
 */
export class Crowd {
  count = 0;
  private nextId = 0;
  readonly x: Float64Array;
  readonly y: Float64Array;
  /** Position at the start of the tick, for render interpolation. */
  readonly px: Float64Array;
  readonly py: Float64Array;
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  /** How many soldiers this agent stands for. Always an integer. */
  readonly strength: Float64Array;
  /** Bit g is set once this lineage has used gate g. */
  readonly gates: Uint32Array;
  readonly phase: Uint8Array;
  readonly id: Uint32Array;

  constructor(readonly cap: number) {
    this.x = new Float64Array(cap);
    this.y = new Float64Array(cap);
    this.px = new Float64Array(cap);
    this.py = new Float64Array(cap);
    this.vx = new Float64Array(cap);
    this.vy = new Float64Array(cap);
    this.strength = new Float64Array(cap);
    this.gates = new Uint32Array(cap);
    this.phase = new Uint8Array(cap);
    this.id = new Uint32Array(cap);
  }

  /** Returns the new index, or -1 if the pool is full. */
  spawn(x: number, y: number, strength: number, gates = 0, phase = LAUNCHED): number {
    if (this.count >= this.cap) return -1;
    const i = this.count++;
    this.x[i] = this.px[i] = x;
    this.y[i] = this.py[i] = y;
    this.vx[i] = 0;
    this.vy[i] = 0;
    this.strength[i] = strength;
    this.gates[i] = gates;
    this.phase[i] = phase;
    this.id[i] = this.nextId++;
    return i;
  }

  /** Drop dead agents, keeping order. */
  compact(): void {
    let w = 0;
    for (let r = 0; r < this.count; r++) {
      if (this.strength[r] <= 0) continue;
      if (w !== r) {
        this.x[w] = this.x[r];
        this.y[w] = this.y[r];
        this.px[w] = this.px[r];
        this.py[w] = this.py[r];
        this.vx[w] = this.vx[r];
        this.vy[w] = this.vy[r];
        this.strength[w] = this.strength[r];
        this.gates[w] = this.gates[r];
        this.phase[w] = this.phase[r];
        this.id[w] = this.id[r];
      }
      w++;
    }
    this.count = w;
  }

  total(): number {
    let t = 0;
    for (let i = 0; i < this.count; i++) t += this.strength[i];
    return t;
  }
}
