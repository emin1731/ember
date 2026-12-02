'use client';

import { addDays, isIsoDate, MEAL_LABELS, MEALS, MIN_DATE, type Meal } from '@ember/shared';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { useCopyEntries } from '@/lib/api/use-copy-entries';

/** What to copy into the selected day: one meal (into `meal`) or the whole day. */
export type CopyTarget = { kind: 'meal'; meal: Meal } | { kind: 'day' };

export function CopyDialog({
  target,
  date,
  onClose,
}: {
  target: CopyTarget | null;
  date: string;
  onClose: () => void;
}) {
  const title = !target
    ? ''
    : target.kind === 'day'
      ? 'Copy a whole day here'
      : `Copy into ${MEAL_LABELS[target.meal]}`;
  return (
    <Dialog open={target !== null} onClose={onClose} title={title}>
      {target && (
        <CopyForm key={JSON.stringify(target)} target={target} date={date} onDone={onClose} />
      )}
    </Dialog>
  );
}

function CopyForm({
  target,
  date,
  onDone,
}: {
  target: CopyTarget;
  date: string;
  onDone: () => void;
}) {
  const [fromDate, setFromDate] = useState(addDays(date, -1));
  const [fromMeal, setFromMeal] = useState<Meal>(
    target.kind === 'meal' ? target.meal : 'BREAKFAST',
  );
  const [error, setError] = useState<string>();
  const copy = useCopyEntries();

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isIsoDate(fromDate)) return setError('Choose a date to copy from');
        if (fromDate === date && (target.kind === 'day' || fromMeal === target.meal)) {
          return setError('Choose a different day or meal to copy from');
        }
        copy.mutate(
          target.kind === 'day'
            ? { fromDate, toDate: date }
            : { fromDate, toDate: date, fromMeal, toMeal: target.meal },
        );
        onDone();
      }}
    >
      {error && <Alert tone="error">{error}</Alert>}
      <TextField
        label="Copy from"
        type="date"
        min={MIN_DATE}
        value={fromDate}
        onChange={(event) => setFromDate(event.target.value)}
      />
      {target.kind === 'meal' && (
        <SelectField
          label="Meal"
          value={fromMeal}
          onChange={(event) => setFromMeal(event.target.value as Meal)}
        >
          {MEALS.map((meal) => (
            <option key={meal} value={meal}>
              {MEAL_LABELS[meal]}
            </option>
          ))}
        </SelectField>
      )}
      <p className="text-sm text-ink-muted">
        Copies are added after the entries already there and keep their logged values.
      </p>
      <Button type="submit" className="w-full">
        Copy
      </Button>
    </form>
  );
}
