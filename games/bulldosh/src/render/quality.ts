/**
 * Steps effects and resolution down when frames run slow, and carefully back up.
 * Only the renderer reads this; the sim never does.
 */
export class Quality {
  /** `layers` is how deep into a pile gems are drawn; `loose` is how many can tumble at once. */
  static readonly STEPS = [
    { pixelRatio: 2, layers: 4, loose: 260, shadows: true },
    { pixelRatio: 1.5, layers: 3, loose: 160, shadows: true },
    { pixelRatio: 1.15, layers: 2, loose: 80, shadows: true },
    { pixelRatio: 1, layers: 2, loose: 0, shadows: false },
  ] as const;

  /** 0 is best. */
  level = 0;
  private slow = 0;
  private good = 0;
  private rises = 0;

  get settings(): (typeof Quality.STEPS)[number] {
    return Quality.STEPS[this.level];
  }

  /** Feed each frame's length in seconds. Returns true when the level changed. */
  frame(dt: number): boolean {
    if (dt > 0.09) return false; // Another tab, or a one-off stall.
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
    // Only twice, so that it cannot flicker between levels.
    if (this.good > 20 && this.level > 0 && this.rises < 2) {
      this.level--;
      this.rises++;
      this.good = 0;
      return true;
    }
    return false;
  }
}
