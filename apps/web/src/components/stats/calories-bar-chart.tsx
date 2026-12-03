'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bar,
  Cell,
  ComposedChart,
  ResponsiveContainer,
  LabelList,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
  type TooltipContentProps,
} from 'recharts';
import { formatKcal } from '@/lib/format';
import { niceTicks, pointLabel, pointTitle, type ChartPoint, type Period } from '@/lib/stats';

/** A chart point with its axis label and the height of its white background track. */
type Datum = ChartPoint & { label: string; track: number };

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
    <div className="rounded-2xl bg-night px-3.5 py-2.5 text-sm text-white shadow-raised">
      <p className="font-medium">{pointTitle(point)}</p>
      <p>{point.calories === null ? 'Not logged' : `${formatKcal(point.calories)} kcal`}</p>
      {point.goal !== null && (
        <p className="text-night-muted">Goal {formatKcal(point.goal)} kcal</p>
      )}
      {point.over && <p className="font-medium">Over goal</p>}
    </div>
  );
}

/**
 * Daily (or weekly) calories as orange bars in white capsule tracks, with the goal as a stepped
 * dashed line (spec §3.7). Bars more than 10% over the goal are black and labelled. Tapping a bar opens that day, or the Week view of that
 * week. The same data is available as a table for keyboard and screen reader users.
 */
export function CaloriesBarChart({ points, period }: { points: ChartPoint[]; period: Period }) {
  const router = useRouter();
  const unit = period === '3m' ? 'Week' : 'Day';
  const ticks = niceTicks(
    Math.max(0, ...points.map((p) => Math.max(p.calories ?? 0, p.goal ?? 0))),
  );
  const top = ticks[ticks.length - 1]!;
  const data: Datum[] = points.map((point) => ({
    ...point,
    label: pointLabel(point, period),
    track: top,
  }));

  return (
    <section
      aria-labelledby="calories-chart-title"
      className="rounded-[var(--radius-card)] bg-card p-5 shadow-card sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id="calories-chart-title" className="text-base font-semibold tracking-tight">
          Calories
        </h2>
        <ul className="flex items-center gap-4 text-xs text-ink-muted">
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full bg-accent" />
            Calories
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full bg-ink" />
            Over goal
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="w-4 border-t-2 border-dashed border-ink" />
            Goal
          </li>
        </ul>
      </div>
      <div className="h-72" data-testid="calories-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            barCategoryGap={CATEGORY_GAP}
            margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
          >
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={12}
              fontSize={12}
            />
            {/* Hidden axes put the tracks behind, and the goal marks over, the calorie bars. */}
            <XAxis xAxisId="track" dataKey="label" hide />
            <XAxis xAxisId="goal" dataKey="label" hide />
            <YAxis
              width={48}
              ticks={ticks}
              domain={[0, top]}
              tickFormatter={(value: number) => formatKcal(value)}
              tickLine={false}
              axisLine={false}
              fontSize={12}
            />
            <Tooltip content={<ChartTooltip />} cursor={false} />
            {/* A white capsule behind every bar, also on days with nothing logged. */}
            <Bar
              xAxisId="track"
              dataKey="track"
              name="Track"
              fill="var(--color-surface)"
              radius={14}
              activeBar={false}
              isAnimationActive={false}
              className="pointer-events-none"
            />
            <Bar
              dataKey="calories"
              name="Calories"
              className="calories-bar"
              radius={12}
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
                  fill={point.over ? 'var(--color-ink)' : 'var(--color-accent)'}
                />
              ))}
              {/* Values over the bars when there are few enough to read. */}
              {data.length <= 7 && (
                <LabelList
                  dataKey="calories"
                  position="top"
                  offset={8}
                  fontSize={12}
                  fontWeight={600}
                  fill="var(--color-ink)"
                  formatter={(value) => (typeof value === 'number' ? formatKcal(value) : '')}
                />
              )}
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
    </section>
  );
}
