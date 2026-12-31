import { Mulberry32 } from '@sodthis/sim-core';

export class Rng extends Mulberry32 {
  /** An integer from 0 to n - 1. */
  below(n: number): number {
    return this.uint32() % n;
  }
}
