import { describe, expect, it } from 'vitest';
import { formatKcal, formatMacro } from './format';

describe('display formatting', () => {
  it('shows calories as whole numbers, rounded half-up', () => {
    expect(formatKcal(171.6)).toBe('172');
    expect(formatKcal(171.5)).toBe('172');
    expect(formatKcal('2140.49')).toBe('2,140');
  });

  it('shows macros with one decimal', () => {
    expect(formatMacro(15.12)).toBe('15.1');
    expect(formatMacro(0.85)).toBe('0.9');
    expect(formatMacro(11)).toBe('11.0');
  });

  it('never shows negative zero', () => {
    expect(formatKcal(-0.4)).toBe('0');
  });
});
