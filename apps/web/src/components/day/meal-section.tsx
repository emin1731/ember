'use client';

import { MEAL_LABELS, type EntryResponse, type MealDay } from '@ember/shared';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { describeAmount, formatKcal } from '@/lib/format';

/** One meal: title, subtotal, its entries and an add button (spec §8.2). */
export function MealSection({
  meal,
  onAdd,
  onEdit,
  menu,
}: {
  meal: MealDay;
  onAdd: () => void;
  onEdit: (entry: EntryResponse) => void;
  menu?: ReactNode;
}) {
  const label = MEAL_LABELS[meal.meal];
  const headingId = `meal-${meal.meal.toLowerCase()}`;
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-[var(--radius-card)] bg-card shadow-card"
    >
      <div className="flex items-center gap-2 py-3 pl-5 pr-3">
        <h2 id={headingId} className="flex-1 text-base font-semibold tracking-tight">
          {label}
        </h2>
        <span className="rounded-full bg-surface-muted px-3 py-1 text-sm font-medium">
          {formatKcal(meal.totals.calories)} kcal
        </span>
        {menu}
        <button
          type="button"
          onClick={onAdd}
          aria-label={`Add to ${label}`}
          className="flex size-11 items-center justify-center rounded-full bg-ink text-white shadow-raised hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <Plus aria-hidden className="size-5" />
        </button>
      </div>
      {meal.entries.length > 0 && (
        <ul className="mx-2 mb-2 divide-y divide-line overflow-hidden rounded-[var(--radius-tile)] bg-surface">
          {meal.entries.map((entry) => (
            <li key={entry.id}>
              <EntryRow entry={entry} onEdit={() => onEdit(entry)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function EntryRow({ entry, onEdit }: { entry: EntryResponse; onEdit: () => void }) {
  const pending = entry.id.startsWith('temp-');
  return (
    <button
      type="button"
      onClick={onEdit}
      disabled={pending}
      className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:opacity-60"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{entry.name}</span>
        <span className="truncate text-sm text-ink-muted">{describeAmount(entry)}</span>
      </span>
      <span className="shrink-0 text-sm font-semibold">{formatKcal(entry.calories)} kcal</span>
    </button>
  );
}
