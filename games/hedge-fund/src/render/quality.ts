/**
 * Steps effects and resolution down when frames run slow, and carefully back up.
 * Only the renderer reads this; the sim never does.
 */
export class Quality {
  /** 0 is best. */
  level = 0;
  private slow = 0;
  private good = 0;
  private upgrades = 0;

  static readonly STEPS = [
    { pixelRatio: 2, particles: 1 },
    { pixelRatio: 1.5, particles: 0.6 },
    { pixelRatio: 1.15, particles: 0.3 },
    { pixelRatio: 0.85, particles: 0 },
  ] as const;

  get settings(): (typeof Quality.STEPS)[number] {
    return Quality.STEPS[this.level];
  }

  /** Feed each frame's length in seconds. Returns true when the level changed. */
  frame(dt: number): boolean {
    if (dt > 0.09) return false; // a tab switch or one-off stall
    if (dt > 1 / 45) {
      this.slow += dt;
      this.good = 0;
    } else {
      this.slow = Math.max(0, this.slow - dt / 2);
      this.good += dt;
    }
    if (this.slow > 1 && this.level < Quality.STEPS.length - 1) {
      this.level++;
      this.slow = 0;
      return true;
    }
    // Try going back up at most twice, so it cannot flicker between levels.
    if (this.good > 20 && this.level > 0 && this.upgrades < 2) {
      this.level--;
      this.upgrades++;
      this.good = 0;
      return true;
    }
    return false;
  }
}
