import { describe, expect, it } from 'vitest';
import { roundHalfUp } from './rounding.js';

describe('roundHalfUp', () => {
  it('rounds halves up without floating-point drift', () => {
    expect(roundHalfUp(171.55, 1)).toBe(171.6);
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
    expect(roundHalfUp(2.5, 0)).toBe(3);
    expect(roundHalfUp('143.45', 1)).toBe(143.5);
  });

  it('keeps exact products exact', () => {
    // 143 kcal/100 g × 1.2 is 171.59999999999997 in floating point.
    expect(roundHalfUp(143 * 1.2, 2)).toBe(171.6);
  });

  it('rounds negative halves away from zero', () => {
    expect(roundHalfUp(-0.5, 0)).toBe(-1);
  });
});
