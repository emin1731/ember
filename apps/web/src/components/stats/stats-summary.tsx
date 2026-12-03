import type { StatsResponse } from '@ember/shared';
import { formatKcal, formatMacro } from '@/lib/format';
import { daysText } from '@/lib/stats';

function Item({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-[var(--radius-card)] bg-card shadow-card p-3">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
      {detail && <dd className="text-sm text-ink-muted">{detail}</dd>}
    </div>
  );
}

/** Averages over logged days, the average goal, days logged and days within goal (spec §3.7). */
export function StatsSummary({ stats }: { stats: StatsResponse }) {
  const { averages, averageGoal } = stats;
  if (!averages) return null;
  const macro = (key: 'protein' | 'carbs' | 'fat') => ({
    value: `${formatMacro(averages[key])} g`,
    detail: averageGoal ? `Goal ${formatMacro(averageGoal[key])} g` : undefined,
  });

  return (
    <section aria-label="Summary">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Item
          label="Average calories"
          value={`${formatKcal(averages.calories)} kcal`}
          detail={averageGoal ? `Goal ${formatKcal(averageGoal.calories)} kcal` : undefined}
        />
        <Item label="Days logged" value={daysText(stats.daysLogged, stats.days.length)} />
        <Item
          label="Within goal"
          value={
            stats.daysWithGoal > 0
              ? daysText(stats.daysWithinGoal, stats.daysWithGoal)
              : 'No goal set'
          }
          detail={stats.daysWithGoal > 0 ? 'Within ±10% of the calorie goal' : undefined}
        />
        <Item label="Average protein" {...macro('protein')} />
        <Item label="Average carbs" {...macro('carbs')} />
        <Item label="Average fat" {...macro('fat')} />
      </dl>
    </section>
  );
}
