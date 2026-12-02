import { Decimal } from 'decimal.js';

/** Rounds half away from zero (spec §4: "half-up"), without floating-point surprises. */
export function roundHalfUp(value: Decimal.Value, decimals: number): number {
  return new Decimal(value).toDecimalPlaces(decimals, Decimal.ROUND_HALF_UP).toNumber();
}
