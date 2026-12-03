'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type TooltipContentProps,
} from 'recharts';
import { formatKcal } from '@/lib/format';
import { niceTicks, pointLabel, pointTitle, type ChartPoint, type Period } from '@/lib/stats';

type Datum = ChartPoint & { label: string };

function status(point: ChartPoint): string {
  if (point.calories === null) return 'Not logged';
  return point.over ? 'Over goal' : '';
}

/** Bars take 80% of each day's slot (10% gap on either side); the goal mark spans all of it. */
const CATEGORY_GAP = '10%';

/**
 * The goal of one day (or week): a dashed line across the whole slot, so days with the same goal
 * join into one line, a changed goal shows as a step, and days without a goal leave a gap.
 */
function GoalMark({ x, y, width, payload }: BarShapeProps) {
  if ((payload as Datum | undefined)?.goal == null) return <g />;
  const pad = Number(width) / 8;
  return (
    <line
      x1={Number(x) - pad}
      x2={Number(x) + Number(width) + pad}
      y1={Number(y)}
      y2={Number(y)}
      stroke="var(--color-ink)"
      strokeWidth={2}
      strokeDasharray="6 4"
      pointerEvents="none"
      className="goal-mark"
    />
  );
}

function ChartTooltip({ active, payload }: Partial<TooltipContentProps<number, string>>) {
  const point = payload?.[0]?.payload as Datum | undefined;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-sm">
      <p className="font-medium">{pointTitle(point)}</p>
      <p>{point.calories === null ? 'Not logged' : `${formatKcal(point.calories)} kcal`}</p>
      {point.goal !== null && <p className="text-ink-muted">Goal {formatKcal(point.goal)} kcal</p>}
      {point.over && <p className="font-medium text-danger">Over goal</p>}
    </div>
  );
}

/**
 * Daily (or weekly) calories as bars with the goal as a stepped line (spec §3.7). Bars more than
 * 10% over the goal are red and labelled. Tapping a bar opens that day, or the Week view of that
 * week. The same data is available as a table for keyboard and screen reader users.
 */
export function CaloriesBarChart({ points, period }: { points: ChartPoint[]; period: Period }) {
  const router = useRouter();
  const data: Datum[] = points.map((point) => ({ ...point, label: pointLabel(point, period) }));
  const unit = period === '3m' ? 'Week' : 'Day';
  const ticks = niceTicks(Math.max(0, ...data.map((p) => Math.max(p.calories ?? 0, p.goal ?? 0))));

  return (
    <div>
      <div className="h-64" data-testid="calories-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            barCategoryGap={CATEGORY_GAP}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
              fontSize={12}
            />
            {/* A second, hidden axis puts the goal marks over the calorie bars, not beside them. */}
            <XAxis xAxisId="goal" dataKey="label" hide />
            <YAxis
              width={48}
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1]!]}
              tickFormatter={(value: number) => formatKcal(value)}
              tickLine={false}
              axisLine={false}
              fontSize={12}
            />
            <Tooltip content={<ChartTooltip />} cursor={{ fill: 'var(--color-surface-muted)' }} />
            <Bar
              dataKey="calories"
              name="Calories"
              className="calories-bar"
              radius={[4, 4, 0, 0]}
              cursor="pointer"
              isAnimationActive={false}
              onClick={(_, index) => {
                const point = data[index];
                if (point) router.push(point.href);
              }}
            >
              {data.map((point) => (
                <Cell
                  key={point.key}
                  fill={point.over ? 'var(--color-danger)' : 'var(--color-accent)'}
                />
              ))}
            </Bar>
            <Bar
              xAxisId="goal"
              dataKey="goal"
              name="Goal"
              shape={GoalMark}
              activeBar={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <details className="mt-2 text-sm">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-ink-muted hover:text-ink">
          Show as a table
        </summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-ink-muted">
            <tr>
              <th className="py-1 font-medium">{unit}</th>
              <th className="py-1 text-right font-medium">Calories</th>
              <th className="py-1 text-right font-medium">Goal</th>
              <th className="py-1 pl-3 font-medium">
                <span className="sr-only">Status</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.key} className="border-t border-line">
                <td className="py-1">
                  <Link
                    href={point.href}
                    className="text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
                  >
                    {pointTitle(point)}
                  </Link>
                </td>
                <td className="py-1 text-right">
                  {point.calories === null ? '–' : formatKcal(point.calories)}
                </td>
                <td className="py-1 text-right">
                  {point.goal === null ? '–' : formatKcal(point.goal)}
                </td>
                <td className={`py-1 pl-3 ${point.over ? 'text-danger' : 'text-ink-muted'}`}>
                  {status(point)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
