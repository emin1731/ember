'use client';

import type { FoodResponse } from '@ember/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { TextField } from '@/components/ui/text-field';
import { foodKeys, foodsApi } from '@/lib/api/foods';
import { formatKcal } from '@/lib/format';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';

/** Search active foods (not recipes: no nesting, spec §3.3) and add one as an ingredient. */
export function IngredientPicker({ onPick }: { onPick: (food: FoodResponse) => void }) {
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 200);
  const results = useQuery({
    queryKey: foodKeys.list(q, 'FOOD'),
    queryFn: ({ signal }) => foodsApi.list({ q, filter: 'FOOD', page: 1, size: 8 }, signal),
    enabled: q !== '',
  });
  const items = results.data?.items ?? [];

  return (
    <div className="flex flex-col gap-2">
      <TextField
        label="Add ingredient"
        type="search"
        autoComplete="off"
        placeholder="Search your foods"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {q !== '' && results.isSuccess && (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-tile)] bg-surface ring-1 ring-line">
          {items.length === 0 ? (
            <li className="px-3 py-2 text-sm text-ink-muted">No food matches “{q}”.</li>
          ) : (
            items.map((food) => (
              <li key={food.id}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(food);
                    setSearch('');
                  }}
                  className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <Plus aria-hidden className="size-4 text-accent-strong" />
                  <span className="flex-1 font-medium">{food.name}</span>
                  <span className="text-ink-muted">
                    {formatKcal(food.calories100 ?? 0)} kcal / 100 {food.baseUnit}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
