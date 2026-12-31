import { Mulberry32 } from '@sodthis/sim-core';

export class Rng extends Mulberry32 {
  /** -1 or 1. */
  sign(): number {
    return this.uint32() & 0x10000 ? 1 : -1;
  }
}
