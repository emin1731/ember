import type { GoalSnapshot, NutrientTotals } from '@ember/shared';
import Link from 'next/link';
import { ProgressBar } from '@/components/ui/progress-bar';
import { formatKcal, formatMacro } from '@/lib/format';

/**
 * Calories consumed, goal and remaining (spec §3.5), as the page's dark highlight tile. Without a
 * goal, only what was eaten. Over the goal is said in words, on a red badge.
 */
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
      className="rounded-[var(--radius-card)] bg-night p-6 text-white shadow-card"
    >
      <h2 id="summary-title" className="text-sm font-medium text-night-muted">
        Daily summary
      </h2>
      <p className="mt-4 font-display text-7xl leading-none" data-testid="calories-consumed">
        {formatKcal(totals.calories)}
      </p>
      <p className="mt-1 text-sm text-night-muted">
        kcal eaten{goal && ` of ${formatKcal(goal.calories)}`}
      </p>
      {goal ? (
        <>
          <div className="mt-5">
            <ProgressBar
              label="Calories"
              value={totals.calories}
              max={goal.calories}
              overColor="bg-danger"
              track="bg-white/15"
            />
          </div>
          {remaining !== null && (
            <p className="mt-4 flex items-baseline gap-2">
              <span className="font-display text-4xl leading-none">
                {formatKcal(Math.abs(remaining))}
              </span>
              <span
                className={
                  over
                    ? 'rounded-full bg-danger px-2.5 py-0.5 text-sm font-medium text-white'
                    : 'text-sm text-night-muted'
                }
              >
                {over ? 'kcal over' : 'kcal left'}
              </span>
            </p>
          )}
        </>
      ) : (
        <p className="mt-5 text-sm text-night-muted">
          No daily goal yet.{' '}
          <Link
            href="/goals"
            className="font-medium text-white underline decoration-white/40 underline-offset-4 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Set goals
          </Link>
        </p>
      )}
    </section>
  );
}

const MACROS = [
  { key: 'protein', label: 'Protein', color: 'bg-protein' },
  { key: 'carbs', label: 'Carbs', color: 'bg-carbs' },
  { key: 'fat', label: 'Fat', color: 'bg-fat' },
] as const;

/** Protein, carbs and fat in grams, each in its own colour, with progress once there is a goal. */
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
      className="rounded-[var(--radius-card)] bg-card p-6 shadow-card"
    >
      <h2 id="macros-title" className="mb-4 text-base font-semibold tracking-tight">
        Macros
      </h2>
      <ul className="flex flex-col gap-4">
        {MACROS.map(({ key, label, color }) => {
          const target = goal?.[key];
          const over = target !== undefined && totals[key] > target;
          return (
            <li key={key} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2">
                  <span aria-hidden className={`size-2.5 rounded-full ${color}`} />
                  {label}
                </span>
                <span className={over ? 'font-medium text-danger' : 'text-ink-muted'}>
                  {formatMacro(totals[key])} g{target !== undefined && ` / ${target} g`}
                  {over && ' (over)'}
                </span>
              </div>
              {target !== undefined && (
                <ProgressBar label={label} value={totals[key]} max={target} color={color} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
