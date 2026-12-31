import { AIM_MAX } from '../sim';

/** Aim steps per CSS pixel of thumb travel: about 0.05 degrees when slow, 0.6 when quick. */
const FINE = 0.3;
const COARSE = 3;
/** Thumb speeds, in pixels per millisecond, between which one blends into the other. */
const SLOW = 0.08;
const QUICK = 0.9;
/** Movement in the last moments before letting go is mostly the thumb rolling off the glass. */
const LIFT_MS = 70;
const LIFT_AIM = 6;

/**
 * Aiming by thumb. Sliding sideways turns the line from wherever it was, so the
 * thumb can rest anywhere and never has to cover the target. Slow is precise.
 */
export class Steering {
  private aim: number;
  private x: number;
  private at: number;
  private moved = false;
  private readonly trail: { aim: number; at: number }[] = [];

  constructor(aim: number, clientX: number, now: number) {
    this.aim = aim;
    this.x = clientX;
    this.at = now;
    this.trail.push({ aim, at: now });
  }

  get value(): number {
    return Math.round(this.aim);
  }

  slide(clientX: number, now: number): number {
    const dx = clientX - this.x;
    if (dx !== 0) {
      const speed = Math.abs(dx) / Math.max(4, now - this.at);
      const blend = Math.max(0, Math.min(1, (speed - SLOW) / (QUICK - SLOW)));
      this.aim = Math.max(-AIM_MAX, Math.min(AIM_MAX, this.aim + dx * (FINE + (COARSE - FINE) * blend)));
      this.moved = true;
      this.x = clientX;
      this.trail.push({ aim: this.aim, at: now });
    }
    this.at = now;
    return this.value;
  }

  /** The aim to fire at, or null for a tap that never moved. */
  release(now: number): number | null {
    if (!this.moved) return null;
    let settled = this.trail[0].aim;
    for (const t of this.trail) if (t.at <= now - LIFT_MS) settled = t.aim;
    return Math.round(Math.abs(settled - this.aim) <= LIFT_AIM ? settled : this.aim);
  }
}
