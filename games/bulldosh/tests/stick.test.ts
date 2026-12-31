import { describe, expect, it } from 'vitest';
import { stickInput } from '../src/input/stick';

describe('stick', () => {
  it('ignores a resting thumb, then rises to full in whole numbers', () => {
    expect(stickInput(3, -4)).toEqual({ x: 0, z: 0 });
    expect(stickInput(0, -54)).toEqual({ x: 0, z: -64 });
    expect(stickInput(500, 0)).toEqual({ x: 64, z: 0 });
    const half = stickInput(20, 20);
    expect(half.x).toBe(half.z);
    expect(Number.isInteger(half.x)).toBe(true);
    expect(half.x).toBeGreaterThan(10);
    expect(half.x).toBeLessThan(40);
  });
});
