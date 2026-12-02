'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { maxDate, MIN_DATE, type GoalRequest } from '@ember/shared';
import { useForm, useWatch } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { applyApiError } from '@/lib/forms';
import { goalFormSchema, macroHint, type GoalFormValues } from '@/lib/goal-form';

const FIELDS = ['effectiveFrom', 'calories', 'protein', 'carbs', 'fat'] as const;

/** Daily calorie and macro goals, effective from a date (spec §3.6). */
export function GoalForm({
  defaultValues,
  timezone,
  saving,
  onSubmit,
}: {
  defaultValues: GoalFormValues;
  timezone: string;
  saving: boolean;
  /** Resolve on success; throw the API error to show it on the form. */
  onSubmit: (goal: GoalRequest) => Promise<unknown>;
}) {
  const form = useForm({ resolver: zodResolver(goalFormSchema), defaultValues });
  const { errors } = form.formState;
  const [calories, protein, carbs, fat] = useWatch({
    control: form.control,
    name: ['calories', 'protein', 'carbs', 'fat'],
  });
  const hint = macroHint(calories, protein, carbs, fat);

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={form.handleSubmit(async (goal) => {
        try {
          await onSubmit(goal);
        } catch (error) {
          applyApiError(error, form.setError, FIELDS);
        }
      })}
    >
      {errors.root && <Alert tone="error">{errors.root.message}</Alert>}
      <TextField
        label="Calories (kcal per day)"
        inputMode="numeric"
        autoComplete="off"
        error={errors.calories?.message}
        hint={
          hint.macroCalories !== null
            ? `Your macro goals add up to ${hint.macroCalories.toLocaleString('en-US')} kcal (4/4/9).`
            : undefined
        }
        {...form.register('calories')}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField
          label="Protein (g)"
          inputMode="numeric"
          autoComplete="off"
          error={errors.protein?.message}
          {...form.register('protein')}
        />
        <TextField
          label="Carbs (g)"
          inputMode="numeric"
          autoComplete="off"
          error={errors.carbs?.message}
          {...form.register('carbs')}
        />
        <TextField
          label="Fat (g)"
          inputMode="numeric"
          autoComplete="off"
          error={errors.fat?.message}
          {...form.register('fat')}
        />
      </div>
      {hint.mismatch && (
        <Alert tone="info">
          Your macro goals add up to {hint.macroCalories!.toLocaleString('en-US')} kcal, more than
          10% away from your calorie goal. That is fine if intended.
        </Alert>
      )}
      <TextField
        label="Effective from"
        type="date"
        min={MIN_DATE}
        max={maxDate(timezone)}
        hint="Earlier days keep the goals they had."
        error={errors.effectiveFrom?.message}
        {...form.register('effectiveFrom')}
      />
      <div>
        <Button type="submit" loading={saving}>
          Save goals
        </Button>
      </div>
    </form>
  );
}
