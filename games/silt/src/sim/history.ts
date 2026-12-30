import type { Sim } from './sim';
import type { Snapshot } from './types';

/** Undo stack holding the full state from before each move. */
export class History {
  private readonly stack: Snapshot[] = [];
  private pending: Snapshot | null = null;

  constructor(private readonly sim: Sim) {}

  get canUndo(): boolean {
    return this.stack.length > 0;
  }

  grab(block: number): boolean {
    const before = this.sim.snapshot();
    if (!this.sim.grab(block)) return false;
    this.pending = before;
    return true;
  }

  /** Only a drag that changed the block's cell counts as a move. */
  release(): boolean {
    const moved = this.sim.release();
    if (moved && this.pending) this.stack.push(this.pending);
    this.pending = null;
    return moved;
  }

  /** Goes back to `start` as a step that can itself be undone. Drops any drag in progress. */
  restart(start: Snapshot): void {
    this.sim.release();
    if (this.pending || this.canUndo) this.stack.push(this.pending ?? this.sim.snapshot());
    this.pending = null;
    this.sim.restore(start);
  }

  /** Does nothing mid-drag. */
  undo(): boolean {
    if (this.sim.held !== -1) return false;
    const last = this.stack.pop();
    if (!last) return false;
    this.sim.restore(last);
    return true;
  }
}
