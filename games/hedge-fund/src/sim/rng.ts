import { Mulberry32 } from '@sodthis/sim-core';

export class Rng extends Mulberry32 {
  /** Uniform in [0, 1). */
  next(): number {
    return this.uint32() / 4294967296;
  }

  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.next();
  }
}
