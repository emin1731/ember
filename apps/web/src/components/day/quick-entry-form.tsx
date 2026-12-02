'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { QuickEntryFields } from '@ember/shared';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { quickFormSchema, type QuickFormValues } from '@/lib/quick-form';

/** Label, calories and optional macros; used to add and to edit quick entries (spec §8.2). */
export function QuickEntryForm({
  defaultValues,
  submitLabel,
  onSubmit,
  error,
  children,
}: {
  defaultValues: QuickFormValues;
  submitLabel: string;
  onSubmit: (fields: QuickEntryFields) => void;
  error?: string;
  children?: ReactNode;
}) {
  const form = useForm({ resolver: zodResolver(quickFormSchema), defaultValues });
  const { errors } = form.formState;

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-col gap-4"
    >
      {error && <Alert tone="error">{error}</Alert>}
      <TextField
        label="Label"
        autoComplete="off"
        placeholder="Birthday cake"
        error={errors.name?.message}
        {...form.register('name')}
      />
      <TextField
        label="Calories (kcal)"
        inputMode="decimal"
        autoComplete="off"
        error={errors.calories?.message}
        {...form.register('calories')}
      />
      <div className="grid grid-cols-3 gap-3">
        <TextField
          label="Protein (g)"
          inputMode="decimal"
          autoComplete="off"
          error={errors.protein?.message}
          {...form.register('protein')}
        />
        <TextField
          label="Carbs (g)"
          inputMode="decimal"
          autoComplete="off"
          error={errors.carbs?.message}
          {...form.register('carbs')}
        />
        <TextField
          label="Fat (g)"
          inputMode="decimal"
          autoComplete="off"
          error={errors.fat?.message}
          {...form.register('fat')}
        />
      </div>
      <p className="-mt-2 text-sm text-ink-muted">Macros are optional.</p>
      {children ?? (
        <Button type="submit" className="w-full">
          {submitLabel}
        </Button>
      )}
    </form>
  );
}
