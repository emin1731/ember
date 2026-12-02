/** A labelled progress bar. Over the maximum it turns red; callers also say so in text. */
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  const over = max > 0 && value > max;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      className="h-2 w-full overflow-hidden rounded-full bg-surface-muted"
    >
      <div
        className={`h-full rounded-full transition-[width] ${over ? 'bg-danger' : 'bg-accent'}`}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}
