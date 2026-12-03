'use client';

import { MEAL_LABELS, type FoodResponse, type Loggable, type Meal, type Unit } from '@ember/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus } from 'lucide-react';
import { useState } from 'react';
import { FoodForm } from '@/components/foods/food-form';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Spinner } from '@/components/ui/spinner';
import { TextField } from '@/components/ui/text-field';
import { foodKeys, foodsApi } from '@/lib/api/foods';
import { useLogFood, useLogQuick } from '@/lib/api/use-log-entry';
import { emptyFoodForm, parseDecimal } from '@/lib/food-form';
import { formatKcal } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';
import { defaultQuantity, loggableFromFood, startUnit } from '@/lib/loggable';
import { emptyQuickForm } from '@/lib/quick-form';
import { QuantityInput, type QuantityValue } from './quantity-input';
import { QuickEntryForm } from './quick-entry-form';

type Step =
  | { kind: 'search' }
  | { kind: 'quantity'; food: FoodResponse; item: Loggable }
  | { kind: 'create'; name: string };

/**
 * Log a food in three steps (spec §8.3): "+" on a meal, pick a food (recent foods first), confirm
 * the quantity. Also offers creating a missing food and quick-adding raw calories.
 */
export function AddFoodDialog({
  date,
  meal,
  onClose,
}: {
  date: string;
  meal: Meal | null;
  onClose: () => void;
}) {
  return (
    <Sheet
      open={meal !== null}
      onClose={onClose}
      title={meal ? `Add to ${MEAL_LABELS[meal]}` : 'Add food'}
    >
      {/* Remount per opening so every visit starts at the search step. */}
      {meal && <AddFoodContent key={meal} date={date} meal={meal} onDone={onClose} />}
    </Sheet>
  );
}

function AddFoodContent({ date, meal, onDone }: { date: string; meal: Meal; onDone: () => void }) {
  const [tab, setTab] = useState<'food' | 'quick'>('food');
  const [step, setStep] = useState<Step>({ kind: 'search' });
  const logQuick = useLogQuick();

  const choose = (food: FoodResponse) => {
    const item = loggableFromFood(food);
    if (item) setStep({ kind: 'quantity', food, item });
  };

  return (
    <div className="flex flex-col gap-4">
      {step.kind === 'search' && (
        <SegmentedControl
          label="Add"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'food', label: 'Food' },
            { value: 'quick', label: 'Quick add' },
          ]}
        />
      )}
      {tab === 'quick' ? (
        <QuickEntryForm
          defaultValues={emptyQuickForm()}
          submitLabel="Add"
          onSubmit={(fields) => {
            logQuick.mutate({ request: { ...fields, date, meal } });
            onDone();
          }}
        />
      ) : step.kind === 'search' ? (
        <FoodSearch onChoose={choose} onCreate={(name) => setStep({ kind: 'create', name })} />
      ) : step.kind === 'quantity' ? (
        <QuantityStep
          food={step.food}
          item={step.item}
          date={date}
          meal={meal}
          onBack={() => setStep({ kind: 'search' })}
          onDone={onDone}
        />
      ) : (
        <CreateStep
          name={step.name}
          onBack={() => setStep({ kind: 'search' })}
          onCreated={choose}
        />
      )}
    </div>
  );
}

function FoodSearch({
  onChoose,
  onCreate,
}: {
  onChoose: (food: FoodResponse) => void;
  onCreate: (name: string) => void;
}) {
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 200);
  const recent = useQuery({
    queryKey: foodKeys.recent,
    queryFn: ({ signal }) => foodsApi.recent(10, signal),
    enabled: q === '',
  });
  const results = useQuery({
    queryKey: foodKeys.list(q, 'ALL'),
    queryFn: ({ signal }) => foodsApi.list({ q, filter: 'ALL', page: 1, size: 20 }, signal),
    enabled: q !== '',
  });
  const active = q === '' ? recent : results;
  const items = active.data?.items ?? [];

  return (
    <div className="flex flex-col gap-3">
      <TextField
        label="Search foods"
        type="search"
        autoComplete="off"
        autoFocus
        data-autofocus
        placeholder="Egg, oats, coffee…"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <h3 className="text-sm font-semibold text-ink-muted">{q === '' ? 'Recent' : 'Results'}</h3>
      {active.isPending ? (
        <div className="flex justify-center py-6 text-ink-muted">
          <Spinner />
        </div>
      ) : items.length === 0 ? (
        q === '' ? (
          <p className="text-sm text-ink-muted">Foods you log appear here. Search to find one.</p>
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-ink-muted">Nothing matches “{q}”.</p>
            <Button variant="secondary" onClick={() => onCreate(q)}>
              <Plus aria-hidden className="size-4" />
              Create “{q}”
            </Button>
          </div>
        )
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-tile)] bg-surface ring-1 ring-line">
          {items.map((food) => {
            const loggable = loggableFromFood(food) !== null;
            return (
              <li key={food.id}>
                <button
                  type="button"
                  disabled={!loggable}
                  onClick={() => onChoose(food)}
                  className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span
                    aria-hidden
                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl font-display text-xl ${food.kind === 'RECIPE' ? 'bg-ink text-white' : 'bg-surface-muted text-ink'}`}
                  >
                    {food.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium">
                      {food.name}
                      {food.kind === 'RECIPE' && (
                        <span className="ml-2 rounded-full bg-success px-2 py-0.5 text-xs font-medium text-success-ink">
                          Recipe
                        </span>
                      )}
                    </span>
                    <span className="truncate text-sm text-ink-muted">
                      {foodSummary(food, loggable)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function foodSummary(food: FoodResponse, loggable: boolean): string {
  if (!loggable) return 'No nutrition values yet';
  if (food.kind === 'RECIPE' && food.recipe?.servingSize != null) {
    const perServing = (food.calories100! * food.recipe.servingSize) / 100;
    return `${formatKcal(perServing)} kcal per serving · ${formatKcal(food.calories100!)} kcal / 100 g`;
  }
  return `${formatKcal(food.calories100!)} kcal / 100 ${food.baseUnit}${food.note ? ` · ${food.note}` : ''}`;
}

function QuantityStep({
  food,
  item,
  date,
  meal,
  onBack,
  onDone,
}: {
  food: FoodResponse;
  item: Loggable;
  date: string;
  meal: Meal;
  onBack: () => void;
  onDone: () => void;
}) {
  const unit = startUnit(item, food.defaultUnit as Unit);
  const [value, setValue] = useState<QuantityValue>({ unit, quantity: defaultQuantity(unit) });
  const [error, setError] = useState<string>();
  const logFood = useLogFood();

  function submit() {
    const quantity = parseDecimal(value.quantity);
    if (quantity === null || Number.isNaN(quantity) || quantity <= 0) {
      setError('Enter a quantity greater than 0');
      return;
    }
    logFood.mutate({
      request: { date, meal, foodId: food.id, quantity, unit: value.unit },
      food,
      item,
    });
    onDone();
  }

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <BackHeader title={food.name} onBack={onBack} />
      <QuantityInput
        item={item}
        pieceLabel={food.pieceLabel}
        value={value}
        onChange={setValue}
        error={error}
      />
      <Button type="submit" className="w-full">
        Add to {MEAL_LABELS[meal]}
      </Button>
    </form>
  );
}

function CreateStep({
  name,
  onBack,
  onCreated,
}: {
  name: string;
  onBack: () => void;
  onCreated: (food: FoodResponse) => void;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="New food" onBack={onBack} />
      <FoodForm
        defaultValues={emptyFoodForm(name)}
        submitLabel="Create and continue"
        saving={saving}
        onSubmit={async (request) => {
          setSaving(true);
          try {
            const food = await foodsApi.create(request);
            void queryClient.invalidateQueries({ queryKey: foodKeys.all });
            onCreated(food);
          } finally {
            setSaving(false);
          }
        }}
      />
    </div>
  );
}

function BackHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to search"
        className="flex size-11 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-line hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <ArrowLeft aria-hidden className="size-5" />
      </button>
      <h3 className="font-semibold">{title}</h3>
    </div>
  );
}
