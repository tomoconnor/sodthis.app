import { AIM_MAX, AIM_SCALE as K, BALL_SPEED } from './constants';

/** Velocities are multiples of this, so results do not depend on how an engine rounds a square root. */
const GRAIN = 1 / (1 << 24);

export const quantise = (v: number): number => Math.round(v / GRAIN) * GRAIN;

export const clampAim = (a: number): number => Math.max(-AIM_MAX, Math.min(AIM_MAX, Math.round(a)));

/** Velocity of a ball fired at `aim`: the unit vector (2aK, K² - a²) / (K² + a²), scaled. y points down. */
export function aimVelocity(aim: number): { vx: number; vy: number } {
  const len = K * K + aim * aim;
  return {
    vx: quantise((BALL_SPEED * 2 * aim * K) / len),
    vy: -quantise((BALL_SPEED * (K * K - aim * aim)) / len),
  };
}

/** Nearest aim to a direction, or null if it does not point upwards. */
export function aimTowards(dx: number, dy: number): number | null {
  const up = -dy;
  if (!(up > 0)) return null;
  return clampAim((K * dx) / (Math.sqrt(dx * dx + up * up) + up));
}
