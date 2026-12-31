import { Mulberry32 } from '@sodthis/sim-core';

export class Rng extends Mulberry32 {
  /** At least 0 and under 1. */
  next(): number {
    return this.uint32() / 0x100000000;
  }
}
