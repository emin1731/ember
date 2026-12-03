/**
 * A labelled progress bar in a data colour. Over the maximum it turns black (the accent is
 * already orange-red); callers also say so in text.
 */
export function ProgressBar({
  value,
  max,
  label,
  color = 'bg-accent',
  overColor = 'bg-ink',
  track = 'bg-surface-muted',
}: {
  value: number;
  max: number;
  label: string;
  color?: string;
  overColor?: string;
  track?: string;
}) {
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  const over = max > 0 && value > max;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className={`h-2.5 w-full overflow-hidden rounded-full ${track}`}
    >
      <div
        className={`h-full rounded-full transition-[width] ${over ? overColor : color}`}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}
