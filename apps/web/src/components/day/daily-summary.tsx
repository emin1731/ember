import type { GoalSnapshot, NutrientTotals } from '@ember/shared';
import Link from 'next/link';
import { ProgressBar } from '@/components/ui/progress-bar';
import { formatKcal, formatMacro } from '@/lib/format';

/** Calories consumed, goal and remaining (spec §3.5). Without a goal, only what was eaten. */
export function DailySummary({
  totals,
  goal,
}: {
  totals: NutrientTotals;
  goal: GoalSnapshot | null;
}) {
  const remaining = goal ? goal.calories - totals.calories : null;
  const over = remaining !== null && remaining < 0;

  return (
    <section
      aria-labelledby="summary-title"
      className="rounded-[var(--radius-card)] border border-line p-4"
    >
      <h2 id="summary-title" className="sr-only">
        Daily summary
      </h2>
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <p className="text-3xl font-semibold" data-testid="calories-consumed">
            {formatKcal(totals.calories)}
          </p>
          <p className="text-sm text-ink-muted">
            kcal eaten{goal && ` of ${formatKcal(goal.calories)}`}
          </p>
        </div>
        {remaining !== null && (
          <div className="text-right">
            <p className={`text-xl font-semibold ${over ? 'text-danger' : ''}`}>
              {formatKcal(Math.abs(remaining))}
            </p>
            <p className={`text-sm ${over ? 'font-medium text-danger' : 'text-ink-muted'}`}>
              {over ? 'kcal over' : 'kcal left'}
            </p>
          </div>
        )}
      </div>
      {goal ? (
        <div className="mt-3">
          <ProgressBar label="Calories" value={totals.calories} max={goal.calories} />
        </div>
      ) : (
        <p className="mt-3 text-sm text-ink-muted">
          No daily goal yet.{' '}
          <Link
            href="/goals"
            className="font-medium text-accent-strong underline-offset-4 hover:underline"
          >
            Set goals
          </Link>
        </p>
      )}
    </section>
  );
}

const MACROS = [
  { key: 'protein', label: 'Protein' },
  { key: 'carbs', label: 'Carbs' },
  { key: 'fat', label: 'Fat' },
] as const;

/** Protein, carbs and fat in grams, with progress bars once there is a goal. */
export function MacroProgress({
  totals,
  goal,
}: {
  totals: NutrientTotals;
  goal: GoalSnapshot | null;
}) {
  return (
    <section
      aria-labelledby="macros-title"
      className="rounded-[var(--radius-card)] border border-line p-4"
    >
      <h2 id="macros-title" className="mb-3 text-sm font-semibold">
        Macros
      </h2>
      <ul className="flex flex-col gap-3">
        {MACROS.map(({ key, label }) => {
          const target = goal?.[key];
          const over = target !== undefined && totals[key] > target;
          return (
            <li key={key} className="flex flex-col gap-1.5">
              <div className="flex justify-between text-sm">
                <span>{label}</span>
                <span className={over ? 'font-medium text-danger' : 'text-ink-muted'}>
                  {formatMacro(totals[key])} g{target !== undefined && ` / ${target} g`}
                  {over && ' (over)'}
                </span>
              </div>
              {target !== undefined && (
                <ProgressBar label={label} value={totals[key]} max={target} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
