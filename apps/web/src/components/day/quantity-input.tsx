'use client';

import { allowedUnits, type Loggable, type Unit } from '@ember/shared';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { formatKcal, formatMacro, formatQuantity, pluralize } from '@/lib/format';
import { preview } from '@/lib/loggable';

export interface QuantityValue {
  quantity: string;
  unit: Unit;
}

function unitLabel(item: Loggable, unit: Unit, pieceLabel: string | null): string {
  if (unit === 'piece' && item.kind === 'FOOD' && item.pieceSize != null) {
    return `${pluralize(pieceLabel ?? 'piece', 2)} (${formatQuantity(Number(item.pieceSize))} ${item.baseUnit} each)`;
  }
  if (unit === 'serving' && item.kind === 'RECIPE') {
    return `servings (${formatQuantity(Number(item.servingSize))} g each)`;
  }
  return unit;
}

/**
 * Quantity and unit for logging (spec §8.2): units are limited to what the item allows, and the
 * nutrition preview updates as you type, from the same calculator the API uses.
 */
export function QuantityInput({
  item,
  pieceLabel,
  value,
  onChange,
  error,
}: {
  item: Loggable;
  pieceLabel: string | null;
  value: QuantityValue;
  onChange: (value: QuantityValue) => void;
  error?: string;
}) {
  const nutrients = preview(item, value.quantity, value.unit);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[minmax(0,8rem)_1fr] gap-3">
        <TextField
          label="Quantity"
          inputMode="decimal"
          autoComplete="off"
          autoFocus
          data-autofocus
          value={value.quantity}
          error={error}
          onChange={(event) => onChange({ ...value, quantity: event.target.value })}
        />
        <SelectField
          label="Unit"
          value={value.unit}
          onChange={(event) => onChange({ ...value, unit: event.target.value as Unit })}
        >
          {allowedUnits(item).map((unit) => (
            <option key={unit} value={unit}>
              {unitLabel(item, unit, pieceLabel)}
            </option>
          ))}
        </SelectField>
      </div>
      <p
        aria-live="polite"
        className="rounded-2xl bg-surface-muted px-4 py-3 text-sm"
        data-testid="nutrition-preview"
      >
        {nutrients ? (
          <>
            <strong>{formatKcal(nutrients.calories)} kcal</strong>
            <span className="text-ink-muted">
              {' '}
              · protein {formatMacro(nutrients.protein)} g · carbs {formatMacro(nutrients.carbs)} g
              · fat {formatMacro(nutrients.fat)} g
            </span>
          </>
        ) : (
          <span className="text-ink-muted">Enter a quantity to see the nutrition.</span>
        )}
      </p>
    </div>
  );
}
