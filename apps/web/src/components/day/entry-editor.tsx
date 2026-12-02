'use client';

import {
  maxDate,
  MEAL_LABELS,
  MEALS,
  MIN_DATE,
  type EntryResponse,
  type Meal,
  type UpdateEntryRequest,
} from '@ember/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useUpdateEntry } from '@/lib/api/use-update-entry';
import { parseDecimal } from '@/lib/food-form';
import { loggableFromSnapshot } from '@/lib/loggable';
import { QuantityInput, type QuantityValue } from './quantity-input';
import { QuickEntryForm } from './quick-entry-form';

/** Edit or delete a logged entry (spec §3.4). Food entries recalculate from their own snapshot. */
export function EntryEditor({
  entry,
  timezone,
  onClose,
  onDelete,
}: {
  entry: EntryResponse | null;
  timezone: string;
  onClose: () => void;
  onDelete: (entry: EntryResponse) => void;
}) {
  return (
    <Sheet open={entry !== null} onClose={onClose} title={entry?.name ?? 'Edit entry'}>
      {entry && (
        <EditorContent
          key={entry.id}
          entry={entry}
          timezone={timezone}
          onClose={onClose}
          onDelete={onDelete}
        />
      )}
    </Sheet>
  );
}

function EditorContent({
  entry,
  timezone,
  onClose,
  onDelete,
}: {
  entry: EntryResponse;
  timezone: string;
  onClose: () => void;
  onDelete: (entry: EntryResponse) => void;
}) {
  const [meal, setMeal] = useState<Meal>(entry.meal);
  const [date, setDate] = useState(entry.date);
  const update = useUpdateEntry();

  const save = (patch: UpdateEntryRequest) => {
    const changes: UpdateEntryRequest = { ...patch };
    if (meal !== entry.meal) changes.meal = meal;
    if (date !== entry.date) changes.date = date;
    if (Object.keys(changes).length > 0) update.mutate({ entry, patch: changes });
    onClose();
  };

  const placement = (
    <div className="grid grid-cols-2 gap-3">
      <SelectField
        label="Meal"
        value={meal}
        onChange={(event) => setMeal(event.target.value as Meal)}
      >
        {MEALS.map((m) => (
          <option key={m} value={m}>
            {MEAL_LABELS[m]}
          </option>
        ))}
      </SelectField>
      <TextField
        label="Date"
        type="date"
        value={date}
        min={MIN_DATE}
        max={maxDate(timezone)}
        onChange={(event) => event.target.value && setDate(event.target.value)}
      />
    </div>
  );

  const remove = (
    <Button
      variant="secondary"
      className="w-full text-danger"
      onClick={() => {
        onClose();
        onDelete(entry);
      }}
    >
      Delete entry
    </Button>
  );

  if (
    entry.entryType === 'QUICK' ||
    !entry.snapshot ||
    entry.quantity === null ||
    entry.unit === null
  ) {
    return (
      <div className="flex flex-col gap-4">
        {placement}
        <QuickEntryForm
          defaultValues={{
            name: entry.name,
            calories: String(entry.calories),
            protein: String(entry.protein),
            carbs: String(entry.carbs),
            fat: String(entry.fat),
          }}
          submitLabel="Save changes"
          onSubmit={(fields) => save(fields)}
        />
        {remove}
      </div>
    );
  }

  return (
    <FoodEntryForm
      entry={entry}
      placement={placement}
      remove={remove}
      onSave={(quantity, unit) => {
        const patch: UpdateEntryRequest = {};
        if (quantity !== entry.quantity) patch.quantity = quantity;
        if (unit !== entry.unit) patch.unit = unit;
        save(patch);
      }}
    />
  );
}

function FoodEntryForm({
  entry,
  placement,
  remove,
  onSave,
}: {
  entry: EntryResponse;
  placement: React.ReactNode;
  remove: React.ReactNode;
  onSave: (quantity: number, unit: QuantityValue['unit']) => void;
}) {
  const item = loggableFromSnapshot(entry.snapshot!, entry.entryType);
  const [value, setValue] = useState<QuantityValue>({
    quantity: String(entry.quantity),
    unit: entry.unit!,
  });
  const [error, setError] = useState<string>();

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const quantity = parseDecimal(value.quantity);
        if (quantity === null || Number.isNaN(quantity) || quantity <= 0) {
          setError('Enter a quantity greater than 0');
          return;
        }
        onSave(quantity, value.unit);
      }}
    >
      <p className="-mt-2 text-sm text-ink-muted">
        Uses the values the food had when you logged it.
      </p>
      <QuantityInput
        item={item}
        pieceLabel={entry.pieceLabel}
        value={value}
        onChange={setValue}
        error={error}
      />
      {placement}
      <Button type="submit" className="w-full">
        Save changes
      </Button>
      {remove}
    </form>
  );
}
