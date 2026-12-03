'use client';

import { addDays, MEAL_LABELS, type EntryResponse, type Meal } from '@ember/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Menu } from '@/components/ui/menu';
import { Spinner } from '@/components/ui/spinner';
import { dayKey, entriesApi } from '@/lib/api/entries';
import { hidePendingDeletes, useDeferredDelete } from '@/lib/api/use-deferred-delete';
import { useMe } from '@/lib/api/queries';
import { useCopyEntries } from '@/lib/api/use-copy-entries';
import { errorMessage } from '@/lib/forms';
import { AddFoodDialog } from './add-food-dialog';
import { CopyDialog, type CopyTarget } from './copy-dialog';
import { DailySummary, MacroProgress } from './daily-summary';
import { DateNavigator } from './date-navigator';
import { EntryEditor } from './entry-editor';
import { GoalsPrompt } from './goals-prompt';
import { MealSection } from './meal-section';

/** The daily dashboard (spec §3.5): one column on phones, meals left and summary right from 768 px. */
export function DayView({ date }: { date: string }) {
  const { data: me } = useMe();
  const day = useQuery({
    queryKey: dayKey(date),
    // Entries waiting for their undo window stay hidden even if the day is refetched meanwhile.
    queryFn: async ({ signal }) => hidePendingDeletes(await entriesApi.day(date, signal)),
  });
  const deleteEntry = useDeferredDelete();
  const [addingTo, setAddingTo] = useState<Meal | null>(null);
  const [editing, setEditing] = useState<EntryResponse | null>(null);
  const [copyTarget, setCopyTarget] = useState<CopyTarget | null>(null);
  const copy = useCopyEntries();

  if (!me) return null;

  return (
    <main className="mx-auto max-w-5xl px-4 py-4 md:py-6">
      <DateNavigator
        date={date}
        timezone={me.timezone}
        actions={
          <Menu
            label="Day options"
            items={[
              { label: 'Copy a whole day here…', onSelect: () => setCopyTarget({ kind: 'day' }) },
            ]}
          />
        }
      />
      <div className="mt-4 empty:hidden">
        <GoalsPrompt />
      </div>
      {day.isPending ? (
        <div className="flex justify-center py-12 text-ink-muted">
          <Spinner />
        </div>
      ) : day.isError ? (
        <div className="mt-6">
          <Alert tone="error">{errorMessage(day.error)}</Alert>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-[1fr_20rem] md:items-start">
          {/* Sticks below the 80 px navigation bar. */}
          <div className="flex flex-col gap-4 md:col-start-2 md:row-start-1 md:sticky md:top-24">
            <DailySummary totals={day.data.totals} goal={day.data.goal} />
            <MacroProgress totals={day.data.totals} goal={day.data.goal} />
          </div>
          <div className="flex flex-col gap-4 md:col-start-1 md:row-start-1">
            {day.data.meals.map((meal) => (
              <MealSection
                key={meal.meal}
                meal={meal}
                onAdd={() => setAddingTo(meal.meal)}
                onEdit={setEditing}
                menu={
                  <Menu
                    label={`${MEAL_LABELS[meal.meal]} options`}
                    items={[
                      {
                        label: 'Copy from yesterday',
                        onSelect: () =>
                          copy.mutate({
                            fromDate: addDays(date, -1),
                            toDate: date,
                            fromMeal: meal.meal,
                            toMeal: meal.meal,
                          }),
                      },
                      {
                        label: 'Copy from date…',
                        onSelect: () => setCopyTarget({ kind: 'meal', meal: meal.meal }),
                      },
                    ]}
                  />
                }
              />
            ))}
          </div>
        </div>
      )}
      <AddFoodDialog date={date} meal={addingTo} onClose={() => setAddingTo(null)} />
      <CopyDialog target={copyTarget} date={date} onClose={() => setCopyTarget(null)} />
      <EntryEditor
        entry={editing}
        timezone={me.timezone}
        onClose={() => setEditing(null)}
        onDelete={deleteEntry}
      />
    </main>
  );
}
