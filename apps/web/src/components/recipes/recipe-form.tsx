'use client';

import { PROBLEM_TYPES, type NutrientTotals, type RecipeRequest } from '@ember/shared';
import { X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import { ApiError } from '@/lib/api/client';
import { errorMessage } from '@/lib/forms';
import { formatKcal, formatMacro, formatQuantity, pluralize } from '@/lib/format';
import {
  lineFor,
  previewRecipe,
  toRecipeRequest,
  unitsFor,
  type IngredientLine,
  type IngredientUnit,
  type RecipeFormState,
} from '@/lib/recipe-form';
import { IngredientPicker } from './ingredient-picker';

function unitLabel(line: IngredientLine, unit: IngredientUnit): string {
  if (unit !== 'piece') return unit;
  const label = pluralize(line.food.pieceLabel ?? 'piece', 2);
  return `${label} (${formatQuantity(line.food.pieceSize ?? 0)} ${line.food.baseUnit} each)`;
}

function Totals({ label, values }: { label: string; values: NutrientTotals }) {
  return (
    <div className="flex flex-col">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd>
        <strong>{formatKcal(values.calories)} kcal</strong>
        <span className="block text-xs text-ink-muted">
          P {formatMacro(values.protein)} · C {formatMacro(values.carbs)} · F{' '}
          {formatMacro(values.fat)} g
        </span>
      </dd>
    </div>
  );
}

/** Create or edit a recipe (spec §3.3) with live totals from the shared calculator. */
export function RecipeForm({
  initial,
  submitLabel,
  saving,
  onSubmit,
  children,
}: {
  initial: RecipeFormState;
  submitLabel: string;
  saving: boolean;
  /** Resolve on success; throw the API error to show it on the form. */
  onSubmit: (recipe: RecipeRequest) => Promise<unknown>;
  children?: ReactNode;
}) {
  const [state, setState] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const preview = previewRecipe(state);
  const autoWeight = previewRecipe({ ...state, weighed: false })?.cookedWeightG;

  const set = (patch: Partial<RecipeFormState>) => setState((s) => ({ ...s, ...patch }));
  const setLine = (key: string, patch: Partial<IngredientLine>) =>
    setState((s) => ({
      ...s,
      lines: s.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    }));

  async function submit() {
    setFormError(undefined);
    const result = toRecipeRequest(state);
    if (!result.ok) return setErrors(result.errors);
    setErrors({});
    try {
      await onSubmit(result.request);
    } catch (error) {
      const fieldErrors = error instanceof ApiError ? (error.problem.errors ?? []) : [];
      if (fieldErrors.length > 0)
        setErrors(Object.fromEntries(fieldErrors.map((e) => [e.field, e.message])));
      else if (error instanceof ApiError && error.type === PROBLEM_TYPES.notFound) {
        setFormError('One of the ingredients no longer exists. Remove it and try again.');
      } else setFormError(errorMessage(error));
    }
  }

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {formError && <Alert tone="error">{formError}</Alert>}
      <div className="flex flex-col gap-4">
        <TextField
          label="Name"
          autoComplete="off"
          value={state.name}
          error={errors.name}
          onChange={(e) => set({ name: e.target.value })}
        />
        <TextField
          label="Note (optional)"
          autoComplete="off"
          value={state.note}
          error={errors.note}
          onChange={(e) => set({ note: e.target.value })}
        />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-base font-semibold">Ingredients</legend>
        {state.lines.length > 0 && (
          <ul className="flex flex-col gap-3">
            {state.lines.map((line, index) => (
              <li
                key={line.key}
                className="rounded-[var(--radius-tile)] bg-surface p-3 ring-1 ring-line"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex-1 font-medium">
                    {line.food.name}
                    {line.food.archived && (
                      <span className="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-medium text-ink">
                        archived
                      </span>
                    )}
                  </span>
                  {preview?.lineCalories[line.key] !== undefined && (
                    <span className="text-sm text-ink-muted">
                      {formatKcal(preview.lineCalories[line.key]!)} kcal
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${line.food.name}`}
                    onClick={() => set({ lines: state.lines.filter((l) => l.key !== line.key) })}
                    className="flex size-11 items-center justify-center rounded-full text-ink-muted hover:bg-surface-muted hover:text-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                </div>
                <div className="grid grid-cols-[minmax(0,7rem)_1fr] gap-3">
                  <TextField
                    label={`Quantity of ${line.food.name}`}
                    inputMode="decimal"
                    autoComplete="off"
                    value={line.quantity}
                    error={errors[`ingredients.${index}.quantity`]}
                    onChange={(e) => setLine(line.key, { quantity: e.target.value })}
                  />
                  <SelectField
                    label={`Unit of ${line.food.name}`}
                    value={line.unit}
                    error={
                      errors[`ingredients.${index}.unit`] ?? errors[`ingredients.${index}.foodId`]
                    }
                    onChange={(e) => setLine(line.key, { unit: e.target.value as IngredientUnit })}
                  >
                    {unitsFor(line.food).map((unit) => (
                      <option key={unit} value={unit}>
                        {unitLabel(line, unit)}
                      </option>
                    ))}
                  </SelectField>
                </div>
              </li>
            ))}
          </ul>
        )}
        {errors.ingredients && <p className="text-sm text-danger">{errors.ingredients}</p>}
        <IngredientPicker onPick={(food) => set({ lines: [...state.lines, lineFor(food)] })} />
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-base font-semibold">Servings and weight</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Servings"
            inputMode="decimal"
            autoComplete="off"
            value={state.servings}
            error={errors.servings}
            onChange={(e) => set({ servings: e.target.value })}
          />
          <SelectField
            label="Log it by default in"
            value={state.defaultUnit}
            onChange={(e) => set({ defaultUnit: e.target.value as RecipeFormState['defaultUnit'] })}
          >
            <option value="serving">Servings</option>
            <option value="g">Grams</option>
          </SelectField>
        </div>
        <div role="radiogroup" aria-label="Cooked weight" className="flex flex-col gap-2">
          <span className="text-sm font-medium">Cooked weight</span>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              className="size-4 accent-ink"
              name="cooked-weight"
              checked={!state.weighed}
              onChange={() => set({ weighed: false })}
            />
            Automatic
            {autoWeight !== undefined && ` (sum of ingredients: ${formatQuantity(autoWeight)} g)`}
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="radio"
              className="size-4 accent-ink"
              name="cooked-weight"
              checked={state.weighed}
              onChange={() => set({ weighed: true })}
            />
            Weighed after cooking
          </label>
          {state.weighed && (
            <TextField
              label="Cooked weight (g)"
              inputMode="decimal"
              autoComplete="off"
              hint="Weigh the finished dish when cooking adds or removes water."
              value={state.cookedWeight}
              error={errors.cookedWeightG}
              onChange={(e) => set({ cookedWeight: e.target.value })}
            />
          )}
        </div>
      </fieldset>

      <section
        aria-label="Recipe totals"
        className="rounded-[var(--radius-tile)] bg-surface p-4 ring-1 ring-line"
        data-testid="recipe-totals"
      >
        {preview ? (
          <dl className="grid grid-cols-3 gap-3">
            <Totals label="Per 100 g" values={preview.per100} />
            <Totals
              label={`Per serving (${formatQuantity(preview.servingSize)} g)`}
              values={preview.perServing}
            />
            <Totals
              label={`Total (${formatQuantity(preview.cookedWeightG)} g)`}
              values={preview.total}
            />
          </dl>
        ) : (
          <p className="text-sm text-ink-muted">Add ingredients and servings to see the totals.</p>
        )}
      </section>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-3">{children}</div>
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
