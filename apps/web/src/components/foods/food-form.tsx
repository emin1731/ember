'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LIMITS, PROBLEM_TYPES, type FoodRequest } from '@ember/shared';
import { useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch, type FieldError } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { TextLink } from '@/components/ui/text-link';
import { ApiError } from '@/lib/api/client';
import { checkCalories, foodFormSchema, type FoodFormValues } from '@/lib/food-form';
import { applyApiError } from '@/lib/forms';

const FIELDS = [
  'name',
  'note',
  'baseUnit',
  'calories100',
  'protein100',
  'carbs100',
  'fat100',
  'pieceSize',
  'pieceLabel',
  'defaultUnit',
] as const;

export interface FoodFormProps {
  defaultValues: FoodFormValues;
  submitLabel: string;
  saving: boolean;
  /** Resolve on success; throw the API error to show it on the form. */
  onSubmit: (food: FoodRequest) => Promise<unknown>;
  children?: ReactNode;
}

/** Create or edit a food (spec §3.2). Validated with the same schema as the API. */
export function FoodForm({
  defaultValues,
  submitLabel,
  saving,
  onSubmit,
  children,
}: FoodFormProps) {
  const form = useForm({ resolver: zodResolver(foodFormSchema), defaultValues });
  const { errors } = form.formState;
  // Cross-field macro errors live on a path that is not an input.
  const macrosError = (errors as Record<string, FieldError | undefined>).macros;

  const [baseUnit, calories, protein, carbs, fat, pieceSize] = useWatch({
    control: form.control,
    name: ['baseUnit', 'calories100', 'protein100', 'carbs100', 'fat100', 'pieceSize'],
  });
  const check = checkCalories(calories, protein, carbs, fat);
  const per = `per 100 ${baseUnit}`;

  const [inUse, setInUse] = useState<{ detail: string; recipes: { id: string; name: string }[] }>();

  async function submit(food: FoodRequest) {
    setInUse(undefined);
    try {
      await onSubmit(food);
    } catch (error) {
      if (error instanceof ApiError && error.type === PROBLEM_TYPES.foodInUse) {
        setInUse({
          detail: error.problem.detail ?? error.problem.title,
          recipes: (error.problem.recipes as { id: string; name: string }[] | undefined) ?? [],
        });
      } else {
        applyApiError(error, form.setError, FIELDS);
      }
    }
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={form.handleSubmit(submit)}
      className="flex flex-col gap-6"
    >
      {errors.root && <Alert tone="error">{errors.root.message}</Alert>}
      {inUse && (
        <Alert tone="error">
          <p>{inUse.detail}</p>
          <ul className="mt-1 list-disc pl-5">
            {inUse.recipes.map((recipe) => (
              <li key={recipe.id}>
                <TextLink href={`/recipes/${recipe.id}`}>{recipe.name}</TextLink>
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="flex flex-col gap-4">
        <TextField
          label="Name"
          autoComplete="off"
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label="Brand or note (optional)"
          autoComplete="off"
          error={errors.note?.message}
          {...form.register('note')}
        />
        <Controller
          control={form.control}
          name="baseUnit"
          render={({ field }) => (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Nutrition values are per</span>
              <SegmentedControl
                label="Nutrition values are per"
                value={field.value}
                onChange={field.onChange}
                options={[
                  { value: 'g', label: '100 g' },
                  { value: 'ml', label: '100 ml' },
                ]}
              />
            </div>
          )}
        />
      </div>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-base font-semibold">Nutrition {per}</legend>
        <TextField
          label="Calories (kcal)"
          inputMode="decimal"
          autoComplete="off"
          placeholder={check.fromMacros !== null ? String(check.fromMacros) : undefined}
          error={errors.calories100?.message}
          hint={
            check.fromMacros !== null
              ? `From macros: ${check.fromMacros} kcal. Leave empty to use it.`
              : 'As on the label. Leave empty to calculate it from the macros.'
          }
          {...form.register('calories100')}
        />
        {check.mismatch && (
          <Alert tone="info">
            The calories differ from the macros ({check.fromMacros} kcal) by more than{' '}
            {LIMITS.food.caloriesMismatchWarnRatio * 100}%. Check the label.
          </Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Protein (g)"
            inputMode="decimal"
            autoComplete="off"
            error={errors.protein100?.message}
            {...form.register('protein100')}
          />
          <TextField
            label="Carbs (g)"
            inputMode="decimal"
            autoComplete="off"
            error={errors.carbs100?.message}
            {...form.register('carbs100')}
          />
          <TextField
            label="Fat (g)"
            inputMode="decimal"
            autoComplete="off"
            error={errors.fat100?.message}
            {...form.register('fat100')}
          />
        </div>
        {macrosError && (
          <p role="alert" className="text-sm text-danger">
            {macrosError.message}
          </p>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-base font-semibold">Piece or portion (optional)</legend>
        <p className="-mt-2 text-sm text-ink-muted">
          For foods you count rather than weigh: &quot;1 egg = 60 g&quot;, &quot;1 can = 330
          ml&quot;.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Label"
            placeholder="egg, slice, can…"
            autoComplete="off"
            error={errors.pieceLabel?.message}
            {...form.register('pieceLabel')}
          />
          <TextField
            label={`Size (${baseUnit})`}
            inputMode="decimal"
            autoComplete="off"
            error={errors.pieceSize?.message}
            {...form.register('pieceSize')}
          />
        </div>
        <SelectField
          label="Log it by default in"
          error={errors.defaultUnit?.message}
          {...form.register('defaultUnit')}
        >
          <option value="base">{baseUnit === 'g' ? 'Grams' : 'Millilitres'}</option>
          <option value="piece" disabled={pieceSize.trim() === ''}>
            Pieces
          </option>
        </SelectField>
      </fieldset>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">{children}</div>
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
