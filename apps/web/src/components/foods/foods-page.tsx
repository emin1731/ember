'use client';

import { LIMITS, roundHalfUp, type FoodResponse } from '@ember/shared';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Upload } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { DownloadButton } from '@/components/ui/download-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Spinner } from '@/components/ui/spinner';
import { TextField } from '@/components/ui/text-field';
import { useToast } from '@/components/ui/toast';
import { foodKeys, foodsApi, type FoodFilter } from '@/lib/api/foods';
import { formatKcal, formatQuantity } from '@/lib/format';
import { errorMessage } from '@/lib/forms';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value';

const FILTERS = [
  { value: 'FOOD', label: 'Foods' },
  { value: 'RECIPE', label: 'Recipes' },
  { value: 'ARCHIVED', label: 'Archived' },
] as const;

const linkClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white shadow-raised hover:bg-ink/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
const secondaryLinkClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-surface px-5 text-sm font-medium shadow-raised hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

export function FoodsPage() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FoodFilter>('FOOD');
  const q = useDebouncedValue(search.trim(), 200);

  const foods = useInfiniteQuery({
    queryKey: foodKeys.list(q, filter),
    queryFn: ({ pageParam, signal }) =>
      foodsApi.list({ q, filter, page: pageParam, size: LIMITS.pagination.defaultSize }, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.size < last.total ? last.page + 1 : undefined),
  });
  const items = foods.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <PageHeader
        title="Foods"
        subtitle="Your foods and recipes, ready to log."
        actions={
          <>
            <Link href="/foods/import" className={secondaryLinkClass}>
              <Upload aria-hidden className="size-4" />
              Import
            </Link>
            <DownloadButton path="/foods/export">Export</DownloadButton>
            <Link href="/recipes/new" className={secondaryLinkClass}>
              <Plus aria-hidden className="size-4" />
              New recipe
            </Link>
            <Link href="/foods/new" className={linkClass}>
              <Plus aria-hidden className="size-4" />
              New food
            </Link>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <TextField
          label="Search"
          type="search"
          placeholder="Search by name"
          autoComplete="off"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="flex-1"
        />
        <SegmentedControl label="Show" options={FILTERS} value={filter} onChange={setFilter} />
      </div>

      {foods.isPending ? (
        <div className="flex justify-center py-12 text-ink-muted">
          <Spinner />
        </div>
      ) : foods.isError ? (
        <Alert tone="error">{errorMessage(foods.error)}</Alert>
      ) : items.length === 0 ? (
        <EmptyState q={q} filter={filter} />
      ) : (
        <>
          <p className="sr-only" role="status">
            {foods.data.pages[0]?.total} results
          </p>
          <div className="rounded-[var(--radius-card)] bg-card p-2 shadow-card">
            <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-tile)] bg-surface">
              {items.map((food) => (
                <FoodRow key={food.id} food={food} />
              ))}
            </ul>
          </div>
          {foods.hasNextPage && (
            <div className="mt-4 flex justify-center">
              <Button
                variant="secondary"
                loading={foods.isFetchingNextPage}
                onClick={() => foods.fetchNextPage()}
              >
                Load more
              </Button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

function describe(food: FoodResponse): string {
  const parts: string[] = [];
  if (food.calories100 !== null)
    parts.push(`${formatKcal(food.calories100)} kcal / 100 ${food.baseUnit}`);
  if (food.pieceSize !== null) {
    parts.push(`1 ${food.pieceLabel ?? 'piece'} = ${food.pieceSize} ${food.baseUnit}`);
  }
  if (food.recipe?.servingSize != null) {
    parts.push(`1 serving = ${formatQuantity(roundHalfUp(food.recipe.servingSize, 1))} g`);
  }
  return parts.join(' · ');
}

function FoodRow({ food }: { food: FoodResponse }) {
  const href = food.kind === 'RECIPE' ? `/recipes/${food.id}` : `/foods/${food.id}`;
  return (
    <li className="flex items-center gap-2">
      <Link
        href={href}
        className="flex min-h-16 flex-1 items-center gap-3 px-4 py-2.5 hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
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
          {food.note && <span className="truncate text-sm text-ink-muted">{food.note}</span>}
        </span>
        <span className="shrink-0 text-right text-sm text-ink-muted">{describe(food)}</span>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-muted" />
      </Link>
      {food.archived && <RestoreButton food={food} />}
    </li>
  );
}

function RestoreButton({ food }: { food: FoodResponse }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const restore = useMutation({
    mutationFn: () => foodsApi.restore(food.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: foodKeys.all });
      toast.show({ message: `Restored ${food.name}`, tone: 'success' });
    },
    onError: (error) => toast.show({ message: errorMessage(error), tone: 'error' }),
  });
  return (
    <div className="pr-2">
      <Button variant="secondary" loading={restore.isPending} onClick={() => restore.mutate()}>
        Restore
      </Button>
    </div>
  );
}

function EmptyState({ q, filter }: { q: string; filter: FoodFilter }) {
  let message: string;
  if (q) message = `Nothing matches “${q}”.`;
  else if (filter === 'RECIPE')
    message = 'No recipes yet. Combine foods you cook often into a recipe.';
  else if (filter === 'ARCHIVED') message = 'Nothing is archived.';
  else message = 'Your food library is empty. Add the foods you eat often.';

  return (
    <div className="flex flex-col items-center gap-4 rounded-[var(--radius-card)] bg-card p-10 text-center text-ink-muted shadow-card">
      <p>{message}</p>
      {filter === 'FOOD' && (
        <Link
          href={q ? `/foods/new?name=${encodeURIComponent(q)}` : '/foods/new'}
          className={linkClass}
        >
          <Plus aria-hidden className="size-4" />
          {q ? `Create “${q}”` : 'New food'}
        </Link>
      )}
    </div>
  );
}
