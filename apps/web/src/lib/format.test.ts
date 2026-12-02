import { describe, expect, it } from 'vitest';
import { describeAmount, formatKcal, formatMacro, formatQuantity, pluralize } from './format';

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

describe('amounts', () => {
  const base = { pieceLabel: null, baseAmount: null, snapshot: { baseUnit: 'g' } };

  it('formats quantities without trailing zeros', () => {
    expect(formatQuantity(2)).toBe('2');
    expect(formatQuantity(0.333)).toBe('0.333');
    expect(pluralize('egg', 2)).toBe('eggs');
    expect(pluralize('egg', 1)).toBe('egg');
    expect(pluralize('chips', 3)).toBe('chips');
  });

  it('describes what was logged', () => {
    expect(
      describeAmount({
        ...base,
        entryType: 'FOOD',
        quantity: 2,
        unit: 'piece',
        pieceLabel: 'egg',
        baseAmount: 120,
      }),
    ).toBe('2 eggs · 120 g');
    expect(describeAmount({ ...base, entryType: 'FOOD', quantity: 150, unit: 'g' })).toBe('150 g');
    expect(
      describeAmount({
        ...base,
        entryType: 'FOOD',
        quantity: 250,
        unit: 'ml',
        snapshot: { baseUnit: 'ml' },
      }),
    ).toBe('250 ml');
    expect(
      describeAmount({
        ...base,
        entryType: 'RECIPE',
        quantity: 1,
        unit: 'serving',
        baseAmount: 210,
      }),
    ).toBe('1 serving · 210 g');
    expect(
      describeAmount({ ...base, entryType: 'QUICK', quantity: null, unit: null, snapshot: null }),
    ).toBe('Quick add');
  });
});
