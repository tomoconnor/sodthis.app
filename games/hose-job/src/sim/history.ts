import type { Sim, Snapshot } from './sim';

/** Undo: the full state from before each volley. */
export class History {
  private readonly stack: Snapshot[] = [];

  constructor(private readonly sim: Sim) {}

  get canUndo(): boolean {
    return this.stack.length > 0;
  }

  fire(aim: number): boolean {
    const before = this.sim.snapshot();
    if (!this.sim.fire(aim)) return false;
    this.stack.push(before);
    return true;
  }

  /** Takes back the last volley, even while it is still in the air or after the game has ended. */
  undo(): boolean {
    const last = this.stack.pop();
    if (!last) return false;
    this.sim.restore(last);
    return true;
  }

  restart(): void {
    if (this.stack.length === 0) return;
    this.sim.restore(this.stack[0]);
    this.stack.length = 0;
  }
}
