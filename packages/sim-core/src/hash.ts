/** Incremental 32-bit FNV-1a style hash over raw number bits. */
export class StateHash {
  private h = 0x811c9dc5;
  private readonly f = new Float64Array(1);
  private readonly u = new Uint32Array(this.f.buffer);

  word(v: number): void {
    this.h = Math.imul(this.h ^ (v >>> 0), 0x01000193);
    this.h ^= this.h >>> 15;
  }

  number(v: number): void {
    this.f[0] = v;
    this.word(this.u[0]);
    this.word(this.u[1]);
  }

  /** Whole numbers, 32 bits each. */
  words(a: ArrayLike<number>): void {
    for (let i = 0; i < a.length; i++) this.word(a[i]);
  }

  /** Any numbers, in full. */
  numbers(a: ArrayLike<number>, count = a.length): void {
    for (let i = 0; i < count; i++) this.number(a[i]);
  }

  digest(): string {
    return (this.h >>> 0).toString(16).padStart(8, '0');
  }
}
