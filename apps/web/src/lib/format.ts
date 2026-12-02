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
