import { roundHalfUp } from '@ember/shared';

const kcalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const macroFormat = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Calories for display: whole numbers, rounded half-up (spec §4). */
export function formatKcal(value: number | string): string {
  return kcalFormat.format(roundHalfUp(value, 0) || 0);
}

/** Macros in grams for display: one decimal, rounded half-up (spec §4). */
export function formatMacro(value: number | string): string {
  return macroFormat.format(roundHalfUp(value, 1) || 0);
}

const quantityFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });

/** A logged quantity, up to 3 decimals, without trailing zeros. */
export function formatQuantity(value: number): string {
  return quantityFormat.format(value);
}

/** "egg" → "eggs" for any count other than 1 (labels already in plural are left alone). */
export function pluralize(label: string, count: number): string {
  return count === 1 || label.endsWith('s') ? label : `${label}s`;
}

/** How much was logged: "2 eggs · 120 g", "150 g", "1 serving", or "Quick add". */
export function describeAmount(entry: {
  entryType: string;
  quantity: number | null;
  unit: string | null;
  pieceLabel: string | null;
  baseAmount: number | null;
  snapshot: { baseUnit: string } | null;
}): string {
  if (entry.entryType === 'QUICK' || entry.quantity === null || entry.unit === null)
    return 'Quick add';
  const q = formatQuantity(entry.quantity);
  const base = entry.snapshot?.baseUnit ?? 'g';
  const amount = entry.baseAmount === null ? '' : ` · ${formatQuantity(entry.baseAmount)} ${base}`;
  if (entry.unit === 'piece')
    return `${q} ${pluralize(entry.pieceLabel ?? 'piece', entry.quantity)}${amount}`;
  if (entry.unit === 'serving') return `${q} ${pluralize('serving', entry.quantity)}${amount}`;
  return `${q} ${entry.unit}`;
}
