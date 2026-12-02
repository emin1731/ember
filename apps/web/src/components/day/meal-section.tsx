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
      className="rounded-[var(--radius-card)] border border-line"
    >
      <div className="flex items-center gap-2 py-2 pl-4 pr-2">
        <h2 id={headingId} className="flex-1 font-semibold">
          {label}
        </h2>
        <span className="text-sm text-ink-muted">{formatKcal(meal.totals.calories)} kcal</span>
        {menu}
        <button
          type="button"
          onClick={onAdd}
          aria-label={`Add to ${label}`}
          className="flex size-11 items-center justify-center rounded-lg text-accent-strong hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Plus aria-hidden className="size-5" />
        </button>
      </div>
      {meal.entries.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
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
      className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{entry.name}</span>
        <span className="truncate text-sm text-ink-muted">{describeAmount(entry)}</span>
      </span>
      <span className="shrink-0 text-sm font-medium">{formatKcal(entry.calories)} kcal</span>
    </button>
  );
}
