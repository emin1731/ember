'use client';

import type { FoodRequest } from '@ember/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/components/ui/toast';
import { foodKeys, foodsApi } from '@/lib/api/foods';
import { emptyFoodForm, foodToForm } from '@/lib/food-form';
import { errorMessage } from '@/lib/forms';
import { FoodForm } from './food-form';

function PageHeader({ title }: { title: string }) {
  return (
    <div className="mb-6 flex items-center gap-2">
      <Link
        href="/foods"
        aria-label="Back to foods"
        className="flex size-11 items-center justify-center rounded-full bg-surface text-ink shadow-raised hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        <ArrowLeft aria-hidden className="size-5" />
      </Link>
      <h1 className="font-display text-5xl uppercase leading-[0.9] tracking-wide sm:text-6xl">
        {title}
      </h1>
    </div>
  );
}

export function NewFood({ initialName }: { initialName?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const create = useMutation({ mutationFn: foodsApi.create });

  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <PageHeader title="New food" />
      <div className="rounded-[var(--radius-card)] bg-card p-5 shadow-card sm:p-8">
        <FoodForm
          defaultValues={emptyFoodForm(initialName)}
          submitLabel="Create food"
          saving={create.isPending}
          onSubmit={async (food: FoodRequest) => {
            const created = await create.mutateAsync(food);
            await queryClient.invalidateQueries({ queryKey: foodKeys.all });
            toast.show({ message: `Created ${created.name}`, tone: 'success' });
            router.push('/foods');
          }}
        />
      </div>
    </main>
  );
}

export function EditFood({ id }: { id: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [confirmArchive, setConfirmArchive] = useState(false);
  const food = useQuery({
    queryKey: foodKeys.detail(id),
    queryFn: ({ signal }) => foodsApi.get(id, signal),
  });

  const done = async (message: string) => {
    await queryClient.invalidateQueries({ queryKey: foodKeys.all });
    toast.show({ message, tone: 'success' });
    router.push('/foods');
  };
  const update = useMutation({ mutationFn: (body: FoodRequest) => foodsApi.update(id, body) });
  const archive = useMutation({
    mutationFn: () => foodsApi.archive(id),
    onSuccess: () => done(`Archived ${food.data?.name ?? 'food'}`),
    onError: (error) => toast.show({ message: errorMessage(error), tone: 'error' }),
  });
  const restore = useMutation({
    mutationFn: () => foodsApi.restore(id),
    onSuccess: (restored) => {
      queryClient.setQueryData(foodKeys.detail(id), restored);
      void queryClient.invalidateQueries({ queryKey: foodKeys.all });
      toast.show({ message: `Restored ${restored.name}`, tone: 'success' });
    },
    onError: (error) => toast.show({ message: errorMessage(error), tone: 'error' }),
  });

  if (food.isPending) {
    return (
      <main className="flex justify-center py-12 text-ink-muted">
        <Spinner />
      </main>
    );
  }
  if (food.isError) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-6">
        <PageHeader title="Food" />
        <Alert tone="error">{food.error && errorMessage(food.error)}</Alert>
      </main>
    );
  }

  const item = food.data;
  return (
    <main className="mx-auto max-w-2xl px-4 py-6">
      <PageHeader title={item.name} />
      {item.archived && (
        <div className="mb-6 flex flex-col gap-3 rounded-[var(--radius-tile)] bg-surface p-4 shadow-raised sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            This food is archived. It is hidden from search but kept in your history.
          </p>
          <Button variant="secondary" loading={restore.isPending} onClick={() => restore.mutate()}>
            Restore
          </Button>
        </div>
      )}
      <div className="rounded-[var(--radius-card)] bg-card p-5 shadow-card sm:p-8">
        <FoodForm
          key={item.updatedAt}
          defaultValues={foodToForm(item)}
          submitLabel="Save changes"
          saving={update.isPending}
          onSubmit={async (body) => {
            const saved = await update.mutateAsync(body);
            await done(`Saved ${saved.name}`);
          }}
        >
          {!item.archived && (
            <Button variant="secondary" onClick={() => setConfirmArchive(true)}>
              Archive
            </Button>
          )}
        </FoodForm>
        <ConfirmDialog
          open={confirmArchive}
          title={`Archive ${item.name}?`}
          description="It disappears from search and lists. Your log and recipes keep it, and you can restore it from the Archived filter."
          confirmLabel="Archive"
          loading={archive.isPending}
          onConfirm={() => archive.mutate()}
          onCancel={() => setConfirmArchive(false)}
        />
      </div>
    </main>
  );
}
